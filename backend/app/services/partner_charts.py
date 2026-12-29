"""Owned, quarantined partner chart creation with fenced recovery.

The initial resource/idempotency transaction commits before provider or chart
work. Retries resume the stored chart reference and every terminal update is
conditional on the reservation attempt. Stored outcomes contain references
and safe statuses only, never birth details or question text.
"""
from __future__ import annotations

import copy
import json
import secrets
import uuid
from datetime import datetime, time, timezone
from typing import Any, Callable, Literal

from sqlalchemy import delete, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.agent_auth import AgentContext
from app.models.kundli import Kundli
from app.models.partner import PartnerChart, PartnerQuestion, PartnerSubmission
from app.schemas.partner import PartnerChartCreateRequest, PartnerChartResponse
from app.services.chart_service import generate_chart
from app.services.chart_visibility import allow_partner_chart_processing
from app.services.partner_birth_time import (
    CivilBirthTimeValidationError,
    validate_civil_birth_time,
)
from app.services.partner_canonical import canonical_request_fingerprint
from app.services.partner_geocoding import (
    BirthPlaceNotFound,
    BirthPlaceProviderUnavailable,
    geocode_birth_place,
)
from app.services.partner_submissions import (
    Reservation,
    mark_submission_failed,
    mark_submission_succeeded,
    reserve_submission,
    PartnerSubmissionError,
)
from app.services.partner_usage import PartnerUsageLimitError, reserve_partner_usage

_OPERATION = "chart_create"
_PUBLIC_PREFIX = {"chart": "cwr", "question": "qwr"}


def _utc(moment: datetime) -> datetime:
    if moment.tzinfo is None:
        return moment.replace(tzinfo=timezone.utc)
    return moment.astimezone(timezone.utc)


def new_public_ref(kind: Literal["chart", "question"]) -> str:
    """Return a reference with 192 bits of CSPRNG base64url randomness."""
    return f"{_PUBLIC_PREFIX[kind]}_{secrets.token_urlsafe(24)}"


def _safe_error(
    code: str, message: str, *, status: int, field: str | None = None
) -> PartnerSubmissionError:
    error = PartnerSubmissionError(code, message, status=status)
    if field is not None:
        error.field = field
    return error


def _error_payload(error: PartnerSubmissionError) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "error": error.code,
        "message": error.message,
        "status": error.status,
    }
    field = getattr(error, "field", None)
    if isinstance(field, str):
        payload["field"] = field
    return payload


def _raise_recorded_error(error: dict[str, Any]) -> None:
    status = error.get("status")
    safe_status = status if isinstance(status, int) and 400 <= status <= 599 else 503
    raise _safe_error(
        str(error.get("error", "ingestion_retryable")),
        str(error.get("message", "Partner chart ingestion is temporarily unavailable")),
        status=safe_status,
        field=error.get("field") if isinstance(error.get("field"), str) else None,
    )


def _response_payload(chart: PartnerChart, question_refs: list[str]) -> dict[str, Any]:
    created_at = _utc(chart.created_at).isoformat().replace("+00:00", "Z")
    return {
        "chart_ref": chart.chart_ref,
        "status": "READY",
        "created_at": created_at,
        "question_refs": list(question_refs),
        "idempotent_replay": False,
    }


def _replay_response(response: dict[str, Any]) -> PartnerChartResponse:
    replay = copy.deepcopy(response)
    replay["idempotent_replay"] = True
    return PartnerChartResponse.model_validate_json(json.dumps(replay))


async def _question_refs(db: AsyncSession, chart_id: str) -> list[str]:
    refs = await db.scalars(
        select(PartnerQuestion.question_ref)
        .where(PartnerQuestion.chart_id == chart_id)
        .order_by(PartnerQuestion.created_at, PartnerQuestion.question_ref)
    )
    return list(refs)


def _chart_attempt_update(reservation: Reservation, **values: Any):
    current_attempt = select(PartnerSubmission.chart_id).where(
        PartnerSubmission.id == reservation.submission_id,
        PartnerSubmission.attempt == reservation.attempt,
        PartnerSubmission.state == "PROCESSING",
    )
    return (
        update(PartnerChart)
        .where(PartnerChart.id == reservation.chart_id)
        .where(PartnerChart.id.in_(current_attempt))
        .values(**values)
        .returning(PartnerChart.id)
        .execution_options(synchronize_session=False)
    )


async def _persist_geocoded_coordinates(
    db: AsyncSession,
    reservation: Reservation,
    *,
    kundli_id: str,
    latitude: float,
    longitude: float,
    now: datetime,
) -> bool:
    """Commit resolved coordinates only while this reservation still owns the attempt."""
    current_kundli = select(PartnerChart.kundli_id).where(
        PartnerChart.id.in_(
            select(PartnerSubmission.chart_id).where(
                PartnerSubmission.id == reservation.submission_id,
                PartnerSubmission.attempt == reservation.attempt,
                PartnerSubmission.state == "PROCESSING",
            )
        )
    )
    persisted = (
        await db.execute(
            update(Kundli)
            .where(Kundli.id == kundli_id)
            .where(Kundli.id.in_(current_kundli))
            .values(latitude=latitude, longitude=longitude, updated_at=now)
            .returning(Kundli.id)
            .execution_options(synchronize_session=False)
        )
    ).scalar_one_or_none()
    if persisted is None:
        await db.rollback()
        return False
    await db.commit()
    return True


async def _finalize_success(
    db: AsyncSession,
    reservation: Reservation,
    response: dict[str, Any],
    now: datetime,
) -> bool:
    chart_ready = (
        await db.execute(
            _chart_attempt_update(
                reservation, status="READY", failure_code=None, updated_at=now
            )
        )
    ).scalar_one_or_none()
    submission_ready = await mark_submission_succeeded(
        db,
        submission_id=reservation.submission_id,
        expected_attempt=reservation.attempt,
        response=copy.deepcopy(response),
        now=now,
    )
    if chart_ready is not None and submission_ready:
        await db.commit()
        return True
    await db.rollback()
    return False


async def _finalize_failure(
    db: AsyncSession,
    reservation: Reservation,
    error: PartnerSubmissionError,
    *,
    permanent: bool,
    now: datetime,
) -> bool:
    failed_chart = (
        await db.execute(
            _chart_attempt_update(
                reservation,
                status="FAILED_PERMANENT" if permanent else "FAILED_RETRYABLE",
                failure_code=error.code,
                updated_at=now,
            )
        )
    ).scalar_one_or_none()
    failed_submission = await mark_submission_failed(
        db,
        submission_id=reservation.submission_id,
        expected_attempt=reservation.attempt,
        error=_error_payload(error),
        permanent=permanent,
        now=now,
    )
    if failed_chart is not None and failed_submission:
        await db.commit()
        return True
    await db.rollback()
    return False


async def _reconcile_current(
    db: AsyncSession, agent: AgentContext, reservation: Reservation
) -> PartnerChartResponse:
    """After failed fencing/committing, return only current owned safe state."""
    await db.rollback()
    row = (
        await db.execute(
            select(PartnerSubmission, PartnerChart)
            .join(PartnerChart, PartnerChart.id == PartnerSubmission.chart_id)
            .where(
                PartnerSubmission.id == reservation.submission_id,
                PartnerSubmission.integration_user_id == agent.user_id,
            )
            .execution_options(populate_existing=True)
        )
    ).one_or_none()
    if row is None:
        raise _safe_error(
            "chart_not_found", "Partner chart was not found", status=404
        )
    submission, chart = row
    if (
        submission.state == "SUCCEEDED"
        and chart.status == "READY"
        and isinstance(submission.response, dict)
    ):
        return _replay_response(submission.response)
    if submission.state == "FAILED_PERMANENT" and isinstance(submission.error, dict):
        _raise_recorded_error(submission.error)
    if submission.state == "PROCESSING":
        if submission.attempt != reservation.attempt:
            raise _safe_error(
                "submission_in_progress",
                "An identical submission is still being processed",
                status=409,
            )
        raise _safe_error(
            "ingestion_interrupted",
            "Partner chart ingestion was interrupted; "
            "retry with the same client_submission_key",
            status=503,
        )
    # Recorded retryable outcomes retain their original classification.
    raise _safe_error(
        "ingestion_retryable",
        "Partner chart ingestion is temporarily unavailable",
        status=503,
    )


async def _finish_failure(
    db: AsyncSession,
    agent: AgentContext,
    reservation: Reservation,
    error: PartnerSubmissionError,
    *,
    permanent: bool,
    now: datetime,
) -> PartnerChartResponse:
    try:
        if await _finalize_failure(
            db, reservation, error, permanent=permanent, now=now
        ):
            raise error
    except PartnerSubmissionError:
        raise
    except Exception:
        await db.rollback()
    return await _reconcile_current(db, agent, reservation)


async def _load_reserved_chart(
    db: AsyncSession, agent: AgentContext, reservation: Reservation
) -> tuple[PartnerChart, Kundli]:
    chart = await db.scalar(
        select(PartnerChart)
        .where(
            PartnerChart.id == reservation.chart_id,
            PartnerChart.integration_user_id == agent.user_id,
            PartnerChart.chart_ref == reservation.chart_ref,
        )
        .execution_options(populate_existing=True)
    )
    if chart is None:
        raise _safe_error("chart_not_found", "Partner chart was not found", status=404)
    kundli = await db.get(Kundli, chart.kundli_id, populate_existing=True)
    if kundli is None:
        raise _safe_error("chart_not_found", "Partner chart was not found", status=404)
    return chart, kundli


async def resolve_owned_partner_chart(
    db: AsyncSession,
    agent: AgentContext,
    chart_ref: str,
    *,
    include_non_ready: bool = False,
) -> PartnerChart:
    """Resolve an owned public reference; ordinary reads are READY-only."""
    statement = select(PartnerChart).where(
        PartnerChart.integration_user_id == agent.user_id,
        PartnerChart.chart_ref == chart_ref,
    )
    if not include_non_ready:
        statement = statement.where(PartnerChart.status == "READY")
    chart = (await db.execute(statement)).scalar_one_or_none()
    if chart is None:
        raise _safe_error("chart_not_found", "Partner chart was not found", status=404)
    return chart


async def create_partner_chart(
    db: AsyncSession,
    agent: AgentContext,
    request: PartnerChartCreateRequest,
    *,
    chart_fn=generate_chart,
    geocode_fn=geocode_birth_place,
    now_fn: Callable[[], datetime] = lambda: datetime.now(timezone.utc),
) -> PartnerChartResponse:
    """Create or resume one genuine chart using its original fenced resource."""
    try:
        fingerprint = canonical_request_fingerprint(_OPERATION, request)
    except Exception:
        raise _safe_error(
            "ingestion_retryable",
            "Partner chart ingestion is temporarily unavailable",
            status=503,
        ) from None

    now = _utc(now_fn())
    birth = request.birth_details
    candidate_kundli = Kundli(
        id=str(uuid.uuid4()),
        user_id=agent.user_id,
        name=birth.name,
        date_of_birth=datetime.combine(birth.date_of_birth, time.min, tzinfo=timezone.utc),
        time_of_birth=birth.time_of_birth,
        place_of_birth=birth.place_of_birth,
        latitude=birth.latitude,
        longitude=birth.longitude,
        created_at=now,
        updated_at=now,
    )
    candidate_chart = PartnerChart(
        id=str(uuid.uuid4()),
        chart_ref=new_public_ref("chart"),
        kundli_id=candidate_kundli.id,
        integration_user_id=agent.user_id,
        actor_grant_id=agent.grant_id,
        actor_client_id=agent.client_id,
        consent_policy_version=request.consent.policy_version,
        consent_purposes=list(request.consent.purposes),
        consent_attested_at=now,
        status="PROCESSING",
        created_at=now,
        updated_at=now,
    )
    candidate_questions = [
        PartnerQuestion(
            id=str(uuid.uuid4()),
            question_ref=new_public_ref("question"),
            chart_id=candidate_chart.id,
            question_text=question,
            status="RECEIVED",
            created_at=now,
            updated_at=now,
        )
        for question in request.questions
    ]
    try:
        db.add(candidate_kundli)
        db.add(candidate_chart)
        db.add_all(candidate_questions)
        await db.flush()
        reservation = await reserve_submission(
            db,
            owner_id=agent.user_id,
            operation=_OPERATION,
            key=request.client_submission_key,
            request_hmac=fingerprint,
            resource_kind="chart",
            resource_ref=candidate_chart.chart_ref,
            now=now,
        )
        if reservation.action == "replay":
            await db.rollback()
            if isinstance(reservation.response, dict):
                return _replay_response(reservation.response)
            if isinstance(reservation.error, dict):
                _raise_recorded_error(reservation.error)
            raise _safe_error(
                "ingestion_retryable",
                "Partner chart ingestion is temporarily unavailable",
                status=503,
            )
        if reservation.action == "in_progress":
            await db.rollback()
            error = reservation.error or {}
            active = _safe_error(
                "submission_in_progress",
                "An identical submission is still being processed",
                status=409,
            )
            retry_after = error.get("retry_after_seconds")
            if isinstance(retry_after, int):
                active.retry_after_seconds = retry_after
            raise active

        await reserve_partner_usage(db, agent.user_id, "write_minute", now)
        if reservation.action == "create":
            await reserve_partner_usage(db, agent.user_id, "chart_day", now)
            for _ in request.questions:
                await reserve_partner_usage(db, agent.user_id, "question_day", now)
        else:
            # Flush each child/parent layer explicitly so database cascades
            # cannot run ahead of ORM deletes and produce zero-row warnings.
            for candidate in candidate_questions:
                await db.delete(candidate)
            await db.flush()
            await db.delete(candidate_chart)
            await db.flush()
            await db.delete(candidate_kundli)
            await db.flush()
        processing = (
            await db.execute(
                _chart_attempt_update(
                    reservation,
                    status="PROCESSING",
                    failure_code=None,
                    updated_at=now,
                )
            )
        ).scalar_one_or_none()
        if processing is None:
            raise _safe_error(
                "submission_in_progress",
                "An identical submission is still being processed",
                status=409,
            )
        await _load_reserved_chart(db, agent, reservation)
        await db.commit()
    except (PartnerSubmissionError, PartnerUsageLimitError):
        await db.rollback()
        raise
    except Exception:
        await db.rollback()
        raise _safe_error(
            "ingestion_retryable",
            "Partner chart ingestion is temporarily unavailable",
            status=503,
        ) from None

    try:
        chart, kundli = await _load_reserved_chart(db, agent, reservation)
        if kundli.latitude is None or kundli.longitude is None:
            latitude, longitude = await geocode_fn(db, kundli.place_of_birth)
            if not await _persist_geocoded_coordinates(
                db,
                reservation,
                kundli_id=kundli.id,
                latitude=latitude,
                longitude=longitude,
                now=now,
            ):
                return await _reconcile_current(db, agent, reservation)
            chart, kundli = await _load_reserved_chart(db, agent, reservation)
        validate_civil_birth_time(
            kundli.date_of_birth.date(),
            kundli.time_of_birth,
            kundli.latitude,
            kundli.longitude,
        )
        async with allow_partner_chart_processing(
            db, kundli.id, agent_user_id=agent.user_id
        ):
            await chart_fn(
                kundli.id,
                house_system="P",
                transit_date=None,
                db=db,
            )
    except BirthPlaceNotFound:
        error = _safe_error(
            "birth_place_not_found",
            "No coordinates could be resolved for the birth place",
            status=422,
            field="birth_details.place_of_birth",
        )
        return await _finish_failure(
            db, agent, reservation, error, permanent=True, now=now
        )
    except BirthPlaceProviderUnavailable:
        error = _safe_error(
            "ingestion_retryable",
            "Partner chart ingestion is temporarily unavailable",
            status=503,
        )
        return await _finish_failure(
            db, agent, reservation, error, permanent=False, now=now
        )
    except CivilBirthTimeValidationError as invalid_instant:
        error = _safe_error(
            "birth_time_invalid",
            "The supplied birth time is not a supported local civil time",
            status=422,
            field=f"birth_details.{invalid_instant.field}",
        )
        return await _finish_failure(
            db, agent, reservation, error, permanent=True, now=now
        )
    except Exception:
        await db.rollback()
        error = _safe_error(
            "ingestion_retryable",
            "Partner chart ingestion is temporarily unavailable",
            status=503,
        )
        return await _finish_failure(
            db, agent, reservation, error, permanent=False, now=now
        )

    try:
        chart, _ = await _load_reserved_chart(db, agent, reservation)
        question_refs = await _question_refs(db, chart.id)
        response = _response_payload(chart, question_refs)
        finalized = await _finalize_success(db, reservation, response, now)
        if finalized:
            return PartnerChartResponse.model_validate_json(json.dumps(response))
    except Exception:
        await db.rollback()
    return await _reconcile_current(db, agent, reservation)


async def delete_partner_chart(
    db: AsyncSession, agent: AgentContext, chart_ref: str
) -> None:
    """Hard-delete one owned chart through the base Kundli's real DB cascades."""
    try:
        chart = await resolve_owned_partner_chart(
            db, agent, chart_ref, include_non_ready=True
        )
        current_owned_kundli = select(PartnerChart.kundli_id).where(
            PartnerChart.id == chart.id,
            PartnerChart.integration_user_id == agent.user_id,
            PartnerChart.chart_ref == chart_ref,
        )
        deleted = (
            await db.execute(
                delete(Kundli)
                .where(Kundli.id == chart.kundli_id)
                .where(Kundli.id.in_(current_owned_kundli))
                .returning(Kundli.id)
                .execution_options(synchronize_session=False)
            )
        ).scalar_one_or_none()
        if deleted is None:
            await db.rollback()
            raise _safe_error(
                "chart_not_found", "Partner chart was not found", status=404
            )
        await db.commit()
        # Callers often reuse the request session for verification; no deleted
        # PartnerChart/Kundli may remain retrievable from the identity map.
        db.expunge_all()
    except PartnerSubmissionError:
        await db.rollback()
        raise
    except Exception:
        await db.rollback()
        raise _safe_error(
            "ingestion_retryable",
            "Partner chart deletion is temporarily unavailable",
            status=503,
        ) from None
