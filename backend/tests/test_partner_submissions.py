"""Atomic submission/idempotency behavior on the disposable partner database."""
from __future__ import annotations

import asyncio
import os
import uuid
from datetime import datetime, timedelta, timezone

import asyncpg
import pytest
import pytest_asyncio
from sqlalchemy import func, select, text
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.models.partner import PartnerChart, PartnerQuestion, PartnerSubmission
import app.services.partner_submissions as submission_service
from app.services.partner_submissions import (
    PartnerSubmissionError,
    mark_submission_failed,
    mark_submission_succeeded,
    reserve_submission,
)

NOW = datetime(2026, 12, 29, 12, 0, tzinfo=timezone.utc)
FINGERPRINT = "a" * 64
OTHER_FINGERPRINT = "b" * 64


@pytest_asyncio.fixture
async def pg_sessions():
    url = os.getenv("TEST_PARTNER_DATABASE_URL")
    if not url:
        pytest.skip("TEST_PARTNER_DATABASE_URL is not set")
    parsed = make_url(url)
    if parsed.host not in {"127.0.0.1", "localhost", "::1"}:
        raise RuntimeError("Partner tests require a loopback database")
    expected_database = os.getenv("TEST_PARTNER_DATABASE_NAME", "cwa_partner_test")
    if (
        parsed.database != expected_database
        or not expected_database.startswith("cwa_partner_")
    ):
        raise RuntimeError(
            f"Partner tests require matching cwa_partner_* database: {expected_database}"
        )

    prefix = f"task7_sub_{uuid.uuid4().hex}"
    connections: list[asyncpg.Connection] = []

    async def connect_test_db():
        connection = await asyncpg.connect(
            host=parsed.host,
            port=parsed.port or 5432,
            user=parsed.username,
            password=parsed.password,
            database=parsed.database,
            ssl="disable",
            timeout=10,
            command_timeout=10,
        )
        connections.append(connection)
        return connection

    engine = create_async_engine(
        url,
        async_creator=connect_test_db,
        pool_size=16,
        max_overflow=0,
        pool_pre_ping=True,
    )
    factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    try:
        yield factory, prefix
    finally:
        async with factory() as db:
            await db.execute(text('DELETE FROM users WHERE id LIKE :prefix'), {"prefix": f"{prefix}%"})
            await db.commit()
        for connection in connections:
            connection.terminate()
        await engine.dispose()


async def create_owner(factory, owner_id: str) -> None:
    async with factory() as db:
        await db.execute(
            text('INSERT INTO users (id, email, "accountKind") VALUES (:id, :email, \'INTEGRATION\')'),
            {"id": owner_id, "email": f"{owner_id}@example.invalid"},
        )
        await db.commit()


async def add_chart(db: AsyncSession, owner_id: str, chart_id: str, chart_ref: str) -> None:
    kundli_id = f"kundli_{chart_id}"
    await db.execute(
        text(
            'INSERT INTO kundlis '
            '(id, "userId", name, "dateOfBirth", "timeOfBirth", "placeOfBirth", "updatedAt") '
            "VALUES (:id, :owner, 'Synthetic Task 7', :dob, '12:00', 'Synthetic place', :updated_at)"
        ),
        {
            "id": kundli_id,
            "owner": owner_id,
            "dob": NOW.replace(tzinfo=None),
            "updated_at": NOW.replace(tzinfo=None),
        },
    )
    db.add(
        PartnerChart(
            id=chart_id,
            chart_ref=chart_ref,
            kundli_id=kundli_id,
            integration_user_id=owner_id,
            consent_policy_version="2026-12-29",
            consent_purposes=["chart_creation"],
            consent_attested_at=NOW,
        )
    )
    await db.flush()


async def reserve(
    db: AsyncSession,
    *,
    owner_id: str,
    key: str,
    resource_ref: str,
    operation: str = "chart_create",
    fingerprint: str = FINGERPRINT,
    resource_kind: str = "chart",
    now: datetime = NOW,
):
    return await reserve_submission(
        db,
        owner_id=owner_id,
        operation=operation,
        key=key,
        request_hmac=fingerprint,
        resource_kind=resource_kind,
        resource_ref=resource_ref,
        now=now,
    )


async def create_submission(factory, owner_id: str, key: str, chart_id: str, chart_ref: str):
    async with factory() as db:
        await add_chart(db, owner_id, chart_id, chart_ref)
        reservation = await reserve(db, owner_id=owner_id, key=key, resource_ref=chart_ref)
        await db.commit()
        return reservation


@pytest.mark.asyncio
async def test_ready_replay_returns_safe_response_and_original_chart(pg_sessions):
    factory, prefix = pg_sessions
    owner = f"{prefix}_owner"
    await create_owner(factory, owner)
    created = await create_submission(factory, owner, "ready", f"{prefix}_chart", "cwr_ready")
    async with factory() as db:
        assert await mark_submission_succeeded(
            db,
            submission_id=created.submission_id,
            expected_attempt=created.attempt,
            response={"chart_ref": "cwr_ready", "status": "READY"},
            now=NOW + timedelta(seconds=2),
        )
        await db.commit()

    async with factory() as db:
        replay = await reserve(db, owner_id=owner, key="ready", resource_ref="cwr_ready")
        assert replay.action == "replay"
        assert replay.submission_id == created.submission_id
        assert replay.attempt == replay.fence == 1
        assert replay.response == {"chart_ref": "cwr_ready", "status": "READY"}
        assert replay.error is None
        assert replay.chart_id == created.chart_id
        assert replay.chart_ref == "cwr_ready"


@pytest.mark.asyncio
async def test_permanent_failure_replays_safe_error(pg_sessions):
    factory, prefix = pg_sessions
    owner = f"{prefix}_owner"
    await create_owner(factory, owner)
    created = await create_submission(factory, owner, "permanent", f"{prefix}_chart", "cwr_permanent")
    safe_error = {"error": "birth_time_invalid", "message": "Birth time is not supported"}
    async with factory() as db:
        assert await mark_submission_failed(
            db,
            submission_id=created.submission_id,
            expected_attempt=1,
            error=safe_error,
            permanent=True,
            now=NOW + timedelta(seconds=1),
        )
        await db.commit()

    async with factory() as db:
        replay = await reserve(db, owner_id=owner, key="permanent", resource_ref="cwr_permanent")
        assert replay.action == "replay"
        assert replay.error == safe_error
        assert replay.response is None
        assert replay.attempt == 1


@pytest.mark.asyncio
async def test_retryable_failure_retries_original_resource_with_new_fence(pg_sessions):
    factory, prefix = pg_sessions
    owner = f"{prefix}_owner"
    await create_owner(factory, owner)
    created = await create_submission(factory, owner, "retry", f"{prefix}_chart", "cwr_original")
    async with factory() as db:
        await mark_submission_failed(
            db,
            submission_id=created.submission_id,
            expected_attempt=1,
            error={"error": "ingestion_retryable"},
            permanent=False,
        )
        await db.commit()

    async with factory() as db:
        retry = await reserve(db, owner_id=owner, key="retry", resource_ref="cwr_original")
        assert retry.action == "retry"
        assert retry.submission_id == created.submission_id
        assert retry.attempt == retry.fence == 2
        assert retry.chart_id == created.chart_id
        assert retry.chart_ref == retry.resource_ref == "cwr_original"
        assert retry.response is retry.error is None
        await db.commit()
        count = await db.scalar(select(func.count()).select_from(PartnerChart))
        assert count == 1


@pytest.mark.asyncio
async def test_processing_before_ten_minutes_is_in_progress(pg_sessions):
    factory, prefix = pg_sessions
    owner = f"{prefix}_owner"
    await create_owner(factory, owner)
    created = await create_submission(factory, owner, "active", f"{prefix}_chart", "cwr_active")

    async with factory() as db:
        active = await reserve(
            db,
            owner_id=owner,
            key="active",
            resource_ref="cwr_active",
            now=NOW + timedelta(minutes=9, seconds=59),
        )
        assert active.action == "in_progress"
        assert active.submission_id == created.submission_id
        assert active.attempt == active.fence == 1
        assert active.error["error"] == "submission_in_progress"
        assert active.error["retry_after_seconds"] == 1


@pytest.mark.asyncio
async def test_processing_at_ten_minutes_retries_with_new_fence(pg_sessions):
    factory, prefix = pg_sessions
    owner = f"{prefix}_owner"
    await create_owner(factory, owner)
    await create_submission(factory, owner, "expired", f"{prefix}_chart", "cwr_expired")

    async with factory() as db:
        retry = await reserve(
            db,
            owner_id=owner,
            key="expired",
            resource_ref="cwr_expired",
            now=NOW + timedelta(minutes=10),
        )
        assert retry.action == "retry"
        assert retry.attempt == retry.fence == 2
        row = await db.get(PartnerSubmission, retry.submission_id)
        assert row.state == "PROCESSING"
        assert row.lease_expires_at == NOW + timedelta(minutes=20)


@pytest.mark.asyncio
async def test_changed_fingerprint_raises_stable_conflict(pg_sessions):
    factory, prefix = pg_sessions
    owner = f"{prefix}_owner"
    await create_owner(factory, owner)
    await create_submission(factory, owner, "conflict", f"{prefix}_chart", "cwr_conflict")

    async with factory() as db:
        with pytest.raises(PartnerSubmissionError) as caught:
            await reserve(
                db,
                owner_id=owner,
                key="conflict",
                resource_ref="cwr_conflict",
                fingerprint=OTHER_FINGERPRINT,
            )
        assert caught.value.code == "idempotency_conflict"
        row = await db.scalar(select(PartnerSubmission))
        assert row.request_fingerprint == FINGERPRINT
        assert row.attempt == 1


@pytest.mark.asyncio
async def test_operation_scopes_same_owner_key(pg_sessions):
    factory, prefix = pg_sessions
    owner = f"{prefix}_owner"
    await create_owner(factory, owner)
    await create_submission(factory, owner, "shared", f"{prefix}_chart1", "cwr_operation1")
    async with factory() as db:
        await add_chart(db, owner, f"{prefix}_chart2", "cwr_operation2")
        second = await reserve(
            db,
            owner_id=owner,
            key="shared",
            operation="chart_regenerate",
            resource_ref="cwr_operation2",
        )
        await db.commit()
        assert second.action == "create"
        assert (await db.scalars(select(PartnerSubmission))).all().__len__() == 2


@pytest.mark.asyncio
async def test_same_key_is_allowed_for_two_integrations(pg_sessions):
    factory, prefix = pg_sessions
    owners = [f"{prefix}_owner1", f"{prefix}_owner2"]
    for owner in owners:
        await create_owner(factory, owner)
    first = await create_submission(factory, owners[0], "shared", f"{prefix}_chart1", "cwr_owner1")
    second = await create_submission(factory, owners[1], "shared", f"{prefix}_chart2", "cwr_owner2")
    assert first.action == second.action == "create"
    assert first.submission_id != second.submission_id
    async with factory() as db:
        assert await db.scalar(select(func.count()).select_from(PartnerSubmission)) == 2


@pytest.mark.asyncio
async def test_replay_persists_no_sensitive_request_or_question_body(pg_sessions):
    factory, prefix = pg_sessions
    owner = f"{prefix}_owner"
    await create_owner(factory, owner)
    created = await create_submission(factory, owner, "privacy", f"{prefix}_chart", "cwr_privacy")
    async with factory() as db:
        await mark_submission_succeeded(
            db,
            submission_id=created.submission_id,
            expected_attempt=1,
            response={"chart_ref": "cwr_privacy", "status": "READY"},
        )
        await db.commit()
    async with factory() as db:
        replay = await reserve(db, owner_id=owner, key="privacy", resource_ref="cwr_privacy")
        stored = await db.get(PartnerSubmission, created.submission_id)
        serialized = f"{replay.response!r}{replay.error!r}{stored.response!r}{stored.error!r}"
        for marker in ("Sensitive Subject", "1990-01-02", "Secret Place", "private question"):
            assert marker not in serialized
        assert set(stored.response) == {"chart_ref", "status"}


@pytest.mark.asyncio
async def test_stale_success_and_failure_cannot_finish_newer_attempt(pg_sessions):
    factory, prefix = pg_sessions
    owner = f"{prefix}_owner"
    await create_owner(factory, owner)
    await create_submission(factory, owner, "fence", f"{prefix}_chart", "cwr_fence")
    async with factory() as db:
        retry = await reserve(
            db,
            owner_id=owner,
            key="fence",
            resource_ref="cwr_fence",
            now=NOW + timedelta(minutes=11),
        )
        await db.commit()
        assert not await mark_submission_succeeded(
            db,
            submission_id=retry.submission_id,
            expected_attempt=1,
            response={"chart_ref": "cwr_fence", "status": "READY"},
        )
        assert not await mark_submission_failed(
            db,
            submission_id=retry.submission_id,
            expected_attempt=1,
            error={"error": "ingestion_retryable"},
            permanent=False,
        )
        await db.commit()
        row = await db.get(PartnerSubmission, retry.submission_id)
        assert row.state == "PROCESSING"
        assert row.attempt == 2
        assert row.response is row.error is None


@pytest.mark.asyncio
async def test_question_reservation_exposes_its_owned_chart_relation(pg_sessions):
    factory, prefix = pg_sessions
    owner = f"{prefix}_owner"
    await create_owner(factory, owner)
    chart_id = f"{prefix}_chart"
    async with factory() as db:
        await add_chart(db, owner, chart_id, "cwr_question")
        db.add(
            PartnerQuestion(
                id=f"{prefix}_question",
                question_ref="qwr_question",
                chart_id=chart_id,
                question_text="Synthetic fixture question",
            )
        )
        await db.flush()
        created = await reserve(
            db,
            owner_id=owner,
            key="question",
            operation="question_create",
            resource_kind="question",
            resource_ref="qwr_question",
        )
        await db.commit()
        assert created.action == "create"
        assert created.chart_id == chart_id
        assert created.chart_ref == "cwr_question"
        assert created.resource_ref == "qwr_question"


@pytest.mark.asyncio
async def test_real_pg_concurrent_create_has_one_winner_and_one_resource(pg_sessions):
    factory, prefix = pg_sessions
    owner = f"{prefix}_owner"
    await create_owner(factory, owner)
    start = asyncio.Barrier(2)

    async def compete(index: int):
        async with factory() as db:
            await add_chart(db, owner, f"{prefix}_chart{index}", f"cwr_race_{prefix}_{index}")
            await start.wait()
            result = await reserve(db, owner_id=owner, key="race", resource_ref=f"cwr_race_{prefix}_{index}")
            if result.action == "create":
                await db.commit()
            else:
                await db.rollback()
            return result

    outcomes = await asyncio.gather(compete(1), compete(2))
    print(f"REAL_PG_SUBMISSION_CREATE actions={[outcome.action for outcome in outcomes]} attempts={[outcome.attempt for outcome in outcomes]}")
    assert sorted(outcome.action for outcome in outcomes) == ["create", "in_progress"]
    assert {outcome.submission_id for outcome in outcomes}.__len__() == 1
    async with factory() as db:
        assert await db.scalar(select(func.count()).select_from(PartnerSubmission)) == 1
        assert await db.scalar(select(func.count()).select_from(PartnerChart)) == 1
        row = await db.scalar(select(PartnerSubmission))
        assert row.attempt == 1
        assert row.state == "PROCESSING"


@pytest.mark.asyncio
async def test_real_pg_concurrent_retry_has_one_fence_increment(pg_sessions):
    factory, prefix = pg_sessions
    owner = f"{prefix}_owner"
    await create_owner(factory, owner)
    created = await create_submission(factory, owner, "retry_race", f"{prefix}_chart", "cwr_retry_race")
    async with factory() as db:
        await mark_submission_failed(
            db,
            submission_id=created.submission_id,
            expected_attempt=1,
            error={"error": "ingestion_retryable"},
            permanent=False,
        )
        await db.commit()
    start = asyncio.Barrier(2)

    async def compete():
        async with factory() as db:
            await start.wait()
            result = await reserve(db, owner_id=owner, key="retry_race", resource_ref="cwr_retry_race")
            if result.action == "retry":
                await db.commit()
            else:
                await db.rollback()
            return result

    outcomes = await asyncio.gather(compete(), compete())
    print(f"REAL_PG_SUBMISSION_RETRY actions={[outcome.action for outcome in outcomes]} attempts={[outcome.attempt for outcome in outcomes]}")
    assert sorted(outcome.action for outcome in outcomes) == ["in_progress", "retry"]
    assert {outcome.attempt for outcome in outcomes} == {2}
    async with factory() as db:
        row = await db.get(PartnerSubmission, created.submission_id)
        assert row.attempt == 2
        assert row.state == "PROCESSING"
        assert await db.scalar(select(func.count()).select_from(PartnerChart)) == 1


def pause_first_submission_read(monkeypatch, submission_id: str):
    """Pause a real expired read until a separate session completes attempt 1."""
    original = submission_service._existing_submission
    observed = asyncio.Event()
    resume = asyncio.Event()
    paused = False

    async def pause_after_read(db, **kwargs):
        nonlocal paused
        result = await original(db, **kwargs)
        if not paused and result is not None and result[0].id == submission_id:
            paused = True
            observed.set()
            await resume.wait()
        return result

    monkeypatch.setattr(submission_service, "_existing_submission", pause_after_read)
    return observed, resume


@pytest.mark.asyncio
@pytest.mark.parametrize("terminal_state", ["SUCCEEDED", "FAILED_PERMANENT"])
async def test_real_pg_lost_acquisition_replays_terminal_completion(
    pg_sessions, monkeypatch, terminal_state
):
    factory, prefix = pg_sessions
    owner = f"{prefix}_owner"
    await create_owner(factory, owner)
    created = await create_submission(factory, owner, "terminal_race", f"{prefix}_chart", "cwr_terminal_race")
    observed, resume = pause_first_submission_read(monkeypatch, created.submission_id)
    safe_response = {"chart_ref": "cwr_terminal_race", "status": "READY"}
    safe_error = {"error": "birth_time_invalid", "message": "Birth time is not supported"}

    async def acquire_after_expiry():
        async with factory() as db:
            return await reserve(
                db,
                owner_id=owner,
                key="terminal_race",
                resource_ref="cwr_terminal_race",
                now=NOW + timedelta(minutes=11),
            )

    acquisition = asyncio.create_task(acquire_after_expiry())
    await asyncio.wait_for(observed.wait(), timeout=2)
    async with factory() as completion_db:
        if terminal_state == "SUCCEEDED":
            completed = await mark_submission_succeeded(
                completion_db,
                submission_id=created.submission_id,
                expected_attempt=1,
                response=safe_response,
            )
        else:
            completed = await mark_submission_failed(
                completion_db,
                submission_id=created.submission_id,
                expected_attempt=1,
                error=safe_error,
                permanent=True,
            )
        assert completed
        await completion_db.commit()
    resume.set()
    outcome = await asyncio.wait_for(acquisition, timeout=5)
    print(f"REAL_PG_{terminal_state}_ACQUISITION_RACE action={outcome.action} attempt={outcome.attempt}")
    assert outcome.action == "replay"
    assert outcome.attempt == outcome.fence == 1
    assert outcome.response == (safe_response if terminal_state == "SUCCEEDED" else None)
    assert outcome.error == (safe_error if terminal_state == "FAILED_PERMANENT" else None)
    assert outcome.chart_ref == outcome.resource_ref == "cwr_terminal_race"


@pytest.mark.asyncio
async def test_real_pg_lost_acquisition_retries_retryable_completion_once(
    pg_sessions, monkeypatch
):
    factory, prefix = pg_sessions
    owner = f"{prefix}_owner"
    await create_owner(factory, owner)
    created = await create_submission(factory, owner, "retryable_race", f"{prefix}_chart", "cwr_retryable_race")
    observed, resume = pause_first_submission_read(monkeypatch, created.submission_id)

    async def acquire_after_expiry():
        async with factory() as db:
            return await reserve(
                db,
                owner_id=owner,
                key="retryable_race",
                resource_ref="cwr_retryable_race",
                now=NOW + timedelta(minutes=11),
            )

    acquisition = asyncio.create_task(acquire_after_expiry())
    await asyncio.wait_for(observed.wait(), timeout=2)
    async with factory() as completion_db:
        assert await mark_submission_failed(
            completion_db,
            submission_id=created.submission_id,
            expected_attempt=1,
            error={"error": "ingestion_retryable"},
            permanent=False,
        )
        await completion_db.commit()
    resume.set()
    outcome = await asyncio.wait_for(acquisition, timeout=5)
    assert outcome.action == "retry"
    assert outcome.attempt == outcome.fence == 2
    assert outcome.chart_ref == outcome.resource_ref == "cwr_retryable_race"
    assert outcome.response is outcome.error is None
