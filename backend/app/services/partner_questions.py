"""Atomic, idempotent question ingestion for owned READY partner charts.

Only canonical fingerprints and safe response/reference dictionaries enter the
submission ledger. Question text is persisted solely on PartnerQuestion and is
never echoed in receipts, errors, or replay records.
"""
from __future__ import annotations

import copy
import json
import uuid
from datetime import datetime, timezone
from typing import Any, Callable

from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.agent_auth import AgentContext
from app.models.partner import PartnerChart, PartnerQuestion, PartnerSubmission
from app.schemas.partner import PartnerQuestionCreateRequest, PartnerQuestionResponse
from app.services.partner_canonical import canonical_request_fingerprint
from app.services.partner_charts import new_public_ref, resolve_owned_partner_chart
from app.services.partner_submissions import (
    PartnerSubmissionError,
    Reservation,
    mark_submission_succeeded,
    reserve_submission,
)
from app.services.partner_usage import PartnerUsageLimitError, reserve_partner_usage

_OPERATION = "question_create"


class _ScopedQuestionRequest(BaseModel):
    """Bind a body/key fingerprint to the chart addressed by the route/tool."""

    chart_ref: str
    request: PartnerQuestionCreateRequest


def _utc(moment: datetime) -> datetime:
    if moment.tzinfo is None:
        return moment.replace(tzinfo=timezone.utc)
    return moment.astimezone(timezone.utc)


def _safe_error(
    code: str, message: str, *, status: int
) -> PartnerSubmissionError:
    return PartnerSubmissionError(code, message, status=status)


def _retryable_error() -> PartnerSubmissionError:
    return _safe_error(
        "ingestion_retryable",
        "Partner question ingestion is temporarily unavailable",
        status=503,
    )


def _active_error(reservation: Reservation) -> PartnerSubmissionError:
    active = _safe_error(
        "submission_in_progress",
        "An identical submission is still being processed",
        status=409,
    )
    error = reservation.error or {}
    retry_after = error.get("retry_after_seconds")
    if isinstance(retry_after, int):
        active.retry_after_seconds = retry_after
    return active


def _raise_recorded_error(error: dict[str, Any]) -> None:
    status = error.get("status")
    safe_status = status if isinstance(status, int) and 400 <= status <= 599 else 503
    raise _safe_error(
        str(error.get("error", "ingestion_retryable")),
        str(error.get("message", "Partner question ingestion is temporarily unavailable")),
        status=safe_status,
    )


def _response_payload(
    chart_ref: str, question: PartnerQuestion
) -> dict[str, Any]:
    created_at = _utc(question.created_at).isoformat().replace("+00:00", "Z")
    return {
        "chart_ref": chart_ref,
        "question_ref": question.question_ref,
        "status": "RECEIVED",
        "created_at": created_at,
        "idempotent_replay": False,
    }


def _replay_response(response: dict[str, Any]) -> PartnerQuestionResponse:
    replay = copy.deepcopy(response)
    replay["idempotent_replay"] = True
    return PartnerQuestionResponse.model_validate_json(json.dumps(replay))


async def _current_original_question(
    db: AsyncSession, agent: AgentContext, reservation: Reservation
) -> PartnerQuestion:
    question = await db.scalar(
        select(PartnerQuestion)
        .join(PartnerChart, PartnerChart.id == PartnerQuestion.chart_id)
        .where(
            PartnerQuestion.question_ref == reservation.resource_ref,
            PartnerQuestion.chart_id == reservation.chart_id,
            PartnerChart.integration_user_id == agent.user_id,
            PartnerChart.chart_ref == reservation.chart_ref,
            PartnerChart.status == "READY",
        )
        .execution_options(populate_existing=True)
    )
    if question is None:
        raise _safe_error("chart_not_found", "Partner chart was not found", status=404)
    return question


async def _reconcile_current(
    db: AsyncSession,
    agent: AgentContext,
    chart_ref: str,
    reservation: Reservation,
) -> PartnerQuestionResponse:
    """Return only the currently owned READY state after a fencing race."""
    await db.rollback()
    await resolve_owned_partner_chart(db, agent, chart_ref)
    submission = await db.scalar(
        select(PartnerSubmission)
        .where(
            PartnerSubmission.id == reservation.submission_id,
            PartnerSubmission.integration_user_id == agent.user_id,
            PartnerSubmission.chart_id == reservation.chart_id,
        )
        .execution_options(populate_existing=True)
    )
    if submission is None:
        raise _safe_error("chart_not_found", "Partner chart was not found", status=404)
    if submission.state == "SUCCEEDED" and isinstance(submission.response, dict):
        return _replay_response(submission.response)
    if submission.state == "FAILED_PERMANENT" and isinstance(submission.error, dict):
        _raise_recorded_error(submission.error)
    if submission.state == "PROCESSING":
        raise _active_error(
            Reservation(
                action="in_progress",
                submission_id=submission.id,
                attempt=submission.attempt,
                response=None,
                error={
                    "retry_after_seconds": 1,
                },
                chart_id=submission.chart_id,
                chart_ref=chart_ref,
                resource_kind=submission.resource_kind,
                resource_ref=submission.resource_ref,
            )
        )
    raise _retryable_error()


async def add_partner_question(
    db: AsyncSession,
    agent: AgentContext,
    chart_ref: str,
    request: PartnerQuestionCreateRequest,
    *,
    now_fn: Callable[[], datetime] = lambda: datetime.now(timezone.utc),
) -> PartnerQuestionResponse:
    """Create one RECEIVED question and its safe receipt in one transaction."""
    try:
        fingerprint = canonical_request_fingerprint(
            _OPERATION,
            _ScopedQuestionRequest(chart_ref=chart_ref, request=request),
        )
        now = _utc(now_fn())
        chart = await resolve_owned_partner_chart(db, agent, chart_ref)
        candidate = PartnerQuestion(
            id=str(uuid.uuid4()),
            question_ref=new_public_ref("question"),
            chart_id=chart.id,
            question_text=request.question,
            status="RECEIVED",
            created_at=now,
            updated_at=now,
        )
        db.add(candidate)
        await db.flush()
        reservation = await reserve_submission(
            db,
            owner_id=agent.user_id,
            operation=_OPERATION,
            key=request.client_submission_key,
            request_hmac=fingerprint,
            resource_kind="question",
            resource_ref=candidate.question_ref,
            now=now,
        )
        if reservation.action == "replay":
            await db.rollback()
            if isinstance(reservation.response, dict):
                return _replay_response(reservation.response)
            if isinstance(reservation.error, dict):
                _raise_recorded_error(reservation.error)
            raise _retryable_error()
        if reservation.action == "in_progress":
            await db.rollback()
            raise _active_error(reservation)

        question = candidate
        if reservation.action == "retry":
            question = await _current_original_question(db, agent, reservation)
            await db.delete(candidate)
            await db.flush()

        await reserve_partner_usage(db, agent.user_id, "write_minute", now)
        if reservation.action == "create":
            await reserve_partner_usage(db, agent.user_id, "question_day", now)
        response = _response_payload(chart.chart_ref, question)
        finalized = await mark_submission_succeeded(
            db,
            submission_id=reservation.submission_id,
            expected_attempt=reservation.attempt,
            response=copy.deepcopy(response),
            now=now,
        )
        if not finalized:
            return await _reconcile_current(db, agent, chart_ref, reservation)
        await db.commit()
        return PartnerQuestionResponse.model_validate_json(json.dumps(response))
    except (PartnerSubmissionError, PartnerUsageLimitError):
        await db.rollback()
        raise
    except Exception:
        await db.rollback()
        raise _retryable_error() from None
