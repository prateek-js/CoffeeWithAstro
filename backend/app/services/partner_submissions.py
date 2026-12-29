"""PostgreSQL-atomic idempotency for partner chart/question submissions.

Callers create or resume their initial resource in the same transaction as
``reserve_submission`` and commit only after a ``create``/``retry`` action.
Expensive provider/chart work happens after that commit. Completion helpers
also leave transaction ownership with the caller so chart readiness and
submission success can commit together.

Only canonical request fingerprints and safe outcome/reference dictionaries
are accepted here; no raw birth, request, or question body is persisted.
"""
from __future__ import annotations

import math
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Literal

from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.partner import PartnerChart, PartnerQuestion, PartnerSubmission

LEASE_DURATION = timedelta(minutes=10)
ReservationAction = Literal["create", "retry", "replay", "in_progress"]


@dataclass(frozen=True)
class Reservation:
    action: ReservationAction
    submission_id: str
    attempt: int
    response: dict[str, Any] | None
    error: dict[str, Any] | None
    chart_id: str
    chart_ref: str
    resource_kind: str
    resource_ref: str

    @property
    def fence(self) -> int:
        """Current fencing version; identical to the persisted attempt."""
        return self.attempt


class PartnerSubmissionError(Exception):
    """Safe, stable submission failure suitable for REST/MCP translation."""

    def __init__(self, code: str, message: str, *, status: int = 409):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status

    def payload(self) -> dict[str, Any]:
        return {"error": self.code, "message": self.message}


def _utc(now: datetime) -> datetime:
    if now.tzinfo is None:
        return now.replace(tzinfo=timezone.utc)
    return now.astimezone(timezone.utc)


def _retry_after(expires_at: datetime, now: datetime) -> int:
    return max(1, math.ceil((_utc(expires_at) - now).total_seconds()))


def _reservation(
    action: ReservationAction,
    submission: PartnerSubmission,
    chart_ref: str,
    *,
    error: dict[str, Any] | None = None,
) -> Reservation:
    return Reservation(
        action=action,
        submission_id=submission.id,
        attempt=submission.attempt,
        response=submission.response if action == "replay" else None,
        error=error if error is not None else (submission.error if action == "replay" else None),
        chart_id=submission.chart_id,
        chart_ref=chart_ref,
        resource_kind=submission.resource_kind,
        resource_ref=submission.resource_ref,
    )


async def _initial_chart_relation(
    db: AsyncSession, *, owner_id: str, resource_kind: str, resource_ref: str
) -> tuple[str, str]:
    if resource_kind == "chart":
        result = await db.execute(
            select(PartnerChart.id, PartnerChart.chart_ref).where(
                PartnerChart.integration_user_id == owner_id,
                PartnerChart.chart_ref == resource_ref,
            )
        )
    elif resource_kind == "question":
        result = await db.execute(
            select(PartnerQuestion.chart_id, PartnerChart.chart_ref)
            .join(PartnerChart, PartnerChart.id == PartnerQuestion.chart_id)
            .where(
                PartnerChart.integration_user_id == owner_id,
                PartnerQuestion.question_ref == resource_ref,
            )
        )
    else:
        raise ValueError("Unsupported partner resource kind")
    relation = result.one_or_none()
    if relation is None:
        raise ValueError("Partner resource must exist and belong to the owner")
    return relation


async def _existing_submission(
    db: AsyncSession, *, owner_id: str, operation: str, key: str
) -> tuple[PartnerSubmission, str] | None:
    result = await db.execute(
        select(PartnerSubmission, PartnerChart.chart_ref)
        .join(PartnerChart, PartnerChart.id == PartnerSubmission.chart_id)
        .where(
            PartnerSubmission.integration_user_id == owner_id,
            PartnerSubmission.operation == operation,
            PartnerSubmission.client_submission_key == key,
        )
        .execution_options(populate_existing=True)
    )
    row = result.one_or_none()
    if row is None:
        return None
    submission, chart_ref = row
    return submission, chart_ref


def _in_progress(
    submission: PartnerSubmission, chart_ref: str, now: datetime
) -> Reservation:
    if submission.lease_expires_at is None:
        retry_after = 1
    else:
        retry_after = _retry_after(submission.lease_expires_at, now)
    return _reservation(
        "in_progress",
        submission,
        chart_ref,
        error={
            "error": "submission_in_progress",
            "message": "An identical submission is still being processed",
            "retry_after_seconds": retry_after,
        },
    )


async def reserve_submission(
    db: AsyncSession,
    *,
    owner_id: str,
    operation: str,
    key: str,
    request_hmac: str,
    resource_kind: str,
    resource_ref: str,
    now: datetime,
) -> Reservation:
    """Reserve or resolve one owner/operation/key without committing.

    The initial owned chart/question row must already exist in this session.
    ``INSERT ... ON CONFLICT DO NOTHING`` is the sole creation arbiter, so a
    key race never relies on check-then-insert or exception recovery. For a
    duplicate, only the stored resource relation and safe outcome are used.
    """
    moment = _utc(now)
    chart_id, _ = await _initial_chart_relation(
        db, owner_id=owner_id, resource_kind=resource_kind, resource_ref=resource_ref
    )
    inserted = (
        await db.execute(
            pg_insert(PartnerSubmission)
            .values(
                id=str(uuid.uuid4()),
                integration_user_id=owner_id,
                chart_id=chart_id,
                operation=operation,
                client_submission_key=key,
                request_fingerprint=request_hmac,
                resource_kind=resource_kind,
                resource_ref=resource_ref,
                state="PROCESSING",
                attempt=1,
                lease_expires_at=moment + LEASE_DURATION,
                response=None,
                error=None,
                created_at=moment,
                updated_at=moment,
            )
            .on_conflict_do_nothing(
                index_elements=[
                    PartnerSubmission.integration_user_id,
                    PartnerSubmission.operation,
                    PartnerSubmission.client_submission_key,
                ]
            )
            .returning(PartnerSubmission.id)
        )
    ).scalar_one_or_none()
    if inserted is not None:
        submission, chart_ref = await _existing_submission(
            db, owner_id=owner_id, operation=operation, key=key
        )
        return _reservation("create", submission, chart_ref)

    existing = await _existing_submission(
        db, owner_id=owner_id, operation=operation, key=key
    )
    # A terminal completion or another acquisition may win between our read
    # and conditional UPDATE. Re-read and classify that state, allowing one
    # bounded second acquisition when the winner left a retryable failure.
    for acquisition_round in range(3):
        if existing is None:  # A conflicting transaction rolled back; caller may retry.
            raise PartnerSubmissionError(
                "submission_in_progress", "The identical submission is not yet available"
            )
        submission, chart_ref = existing
        if submission.request_fingerprint != request_hmac:
            raise PartnerSubmissionError(
                "idempotency_conflict",
                "The submission key was already used for a different request",
            )
        if submission.state in {"SUCCEEDED", "FAILED_PERMANENT"}:
            return _reservation("replay", submission, chart_ref)
        if submission.state == "PROCESSING" and (
            submission.lease_expires_at is None or submission.lease_expires_at > moment
        ):
            return _in_progress(submission, chart_ref, moment)
        if submission.state not in {"FAILED_RETRYABLE", "PROCESSING"}:
            raise RuntimeError("Invalid persisted partner submission state")
        if acquisition_round == 2:
            break

        acquire = update(PartnerSubmission).where(
            PartnerSubmission.id == submission.id,
            PartnerSubmission.attempt == submission.attempt,
            PartnerSubmission.state == submission.state,
        )
        if submission.state == "PROCESSING":
            acquire = acquire.where(
                PartnerSubmission.lease_expires_at.is_not(None),
                PartnerSubmission.lease_expires_at <= moment,
            )
        acquired = (
            await db.execute(
                acquire.values(
                    state="PROCESSING",
                    attempt=PartnerSubmission.attempt + 1,
                    lease_expires_at=moment + LEASE_DURATION,
                    response=None,
                    error=None,
                    updated_at=moment,
                )
                .returning(PartnerSubmission.id)
                .execution_options(synchronize_session=False)
            )
        ).scalar_one_or_none()
        existing = await _existing_submission(
            db, owner_id=owner_id, operation=operation, key=key
        )
        if acquired is not None:
            submission, chart_ref = existing
            return _reservation("retry", submission, chart_ref)
    raise PartnerSubmissionError(
        "submission_in_progress", "Submission reservation remained contended"
    )


async def mark_submission_succeeded(
    db: AsyncSession,
    *,
    submission_id: str,
    expected_attempt: int,
    response: dict[str, Any],
    now: datetime | None = None,
) -> bool:
    """Finalize only the current processing attempt; commit with its chart."""
    moment = _utc(now or datetime.now(timezone.utc))
    result = await db.execute(
        update(PartnerSubmission)
        .where(
            PartnerSubmission.id == submission_id,
            PartnerSubmission.attempt == expected_attempt,
            PartnerSubmission.state == "PROCESSING",
        )
        .values(
            state="SUCCEEDED",
            response=response,
            error=None,
            lease_expires_at=None,
            updated_at=moment,
        )
        .returning(PartnerSubmission.id)
    )
    return result.scalar_one_or_none() is not None


async def mark_submission_failed(
    db: AsyncSession,
    *,
    submission_id: str,
    expected_attempt: int,
    error: dict[str, Any],
    permanent: bool,
    now: datetime | None = None,
) -> bool:
    """Record a safe failure only for the current processing attempt."""
    moment = _utc(now or datetime.now(timezone.utc))
    result = await db.execute(
        update(PartnerSubmission)
        .where(
            PartnerSubmission.id == submission_id,
            PartnerSubmission.attempt == expected_attempt,
            PartnerSubmission.state == "PROCESSING",
        )
        .values(
            state="FAILED_PERMANENT" if permanent else "FAILED_RETRYABLE",
            response=None,
            error=error,
            lease_expires_at=None,
            updated_at=moment,
        )
        .returning(PartnerSubmission.id)
    )
    return result.scalar_one_or_none() is not None
