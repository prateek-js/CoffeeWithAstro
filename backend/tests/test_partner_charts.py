"""Genuine partner chart lifecycle, idempotency, fencing, and quarantine tests."""
from __future__ import annotations

import asyncio
import base64
import copy
import hashlib
import os
import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock

import asyncpg
import pytest
import pytest_asyncio
from sqlalchemy import func, select, text
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.agent_auth import AgentContext
from app.config import settings
from app.models.ai_precomputed_result import AiPrecomputedResult
from app.models.chart_cache import ChartCache
from app.models.three_d_chart_access import ThreeDChartAccess
from app.models.transit_timeline_access import TransitTimelineAccess
from app.models.kundli import Kundli
from app.models.partner import PartnerChart, PartnerQuestion, PartnerSubmission, PartnerUsage
from app.services.chart_service import generate_chart
from app.services.partner_birth_time import validate_civil_birth_time
from app.services.partner_geocoding import BirthPlaceNotFound, BirthPlaceProviderUnavailable
from app.services.partner_submissions import PartnerSubmissionError

NOW = datetime(2026, 12, 29, 12, 0, tzinfo=timezone.utc)


@pytest.fixture(autouse=True)
def partner_hmac_secret(monkeypatch):
    monkeypatch.setattr(
        settings,
        "PARTNER_IDEMPOTENCY_HMAC_SECRET",
        "task-9-distinct-local-hmac-secret-not-for-production",
    )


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

    prefix = f"task9_{uuid.uuid4().hex}"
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
            owner_ids = list(
                await db.scalars(
                    text('SELECT id FROM users WHERE id LIKE :prefix'),
                    {"prefix": f"{prefix}%"},
                )
            )
            usage_keys = [
                hashlib.sha256(f"partner-usage:{owner}".encode()).hexdigest()
                for owner in owner_ids
            ]
            if usage_keys:
                await db.execute(
                    text("DELETE FROM partner_usage WHERE key = ANY(:keys)"),
                    {"keys": usage_keys},
                )
            await db.execute(
                text('DELETE FROM users WHERE id LIKE :prefix'), {"prefix": f"{prefix}%"}
            )
            await db.commit()
        for connection in connections:
            connection.terminate()
        await engine.dispose()


async def create_owner(factory, owner_id: str) -> AgentContext:
    async with factory() as db:
        await db.execute(
            text(
                'INSERT INTO users (id, email, "accountKind") '
                "VALUES (:id, :email, 'INTEGRATION')"
            ),
            {"id": owner_id, "email": f"{owner_id}@example.invalid"},
        )
        await db.commit()
    return AgentContext(
        user_id=owner_id,
        client_id="task-9-client",
        grant_id="task-9-grant",
        scopes=frozenset({"charts:write"}),
        account_kind="INTEGRATION",
    )


def chart_request(key: str = "task-9-submission-key", **changes):
    from app.schemas.partner import PartnerChartCreateRequest

    payload = {
        "client_submission_key": key,
        "birth_details": {
            "name": "Task Nine Subject",
            "date_of_birth": "1990-05-17",
            "time_of_birth": "12:34",
            "place_of_birth": "Ahmedabad, Gujarat, India",
            "latitude": 23.0225,
            "longitude": 72.5714,
        },
        "questions": ["First partner question", "Second partner question"],
        "consent": {
            "subject_consent_attested": True,
            "purposes": [
                "chart_generation",
                "gemini_question_interpretation",
                "explicitly_approved_export",
            ],
            "policy_version": "2026-12-29",
        },
    }
    payload.update(changes)
    return PartnerChartCreateRequest.model_validate(payload)


async def call_create(factory, agent, request, chart_fn, **kwargs):
    from app.services.partner_charts import create_partner_chart

    async with factory() as db:
        return await create_partner_chart(
            db, agent, request, chart_fn=chart_fn, now_fn=lambda: NOW, **kwargs
        )


async def owned_chart(db, agent, chart_ref):
    return await db.scalar(
        select(PartnerChart).where(
            PartnerChart.integration_user_id == agent.user_id,
            PartnerChart.chart_ref == chart_ref,
        )
    )


def assert_safe_error(caught, code: str, status: int):
    assert caught.value.code == code
    assert caught.value.status == status
    assert "Task Nine Subject" not in str(caught.value)
    assert "Ahmedabad" not in str(caught.value)
    assert "First partner question" not in str(caught.value)


@pytest.mark.asyncio
async def test_create_commits_owned_resources_before_real_engine_invocation(pg_sessions, monkeypatch):
    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    observed = {}
    engine_commit_seen = asyncio.Event()

    async def chart_fn(kundli_id, *, house_system, transit_date, db):
        async with factory() as check_db:
            kundli = await check_db.get(Kundli, kundli_id)
            chart = await check_db.scalar(
                select(PartnerChart).where(PartnerChart.kundli_id == kundli_id)
            )
            submission = await check_db.scalar(
                select(PartnerSubmission).where(PartnerSubmission.chart_id == chart.id)
            )
            questions = (
                await check_db.scalars(
                    select(PartnerQuestion).where(PartnerQuestion.chart_id == chart.id)
                )
            ).all()
        assert kundli.user_id == agent.user_id
        assert kundli.name == "Task Nine Subject"
        assert chart.status == "PROCESSING"
        assert submission.state == "PROCESSING"
        assert len(questions) == 2
        observed.update(
            kundli_id=kundli_id,
            house_system=house_system,
            transit_date=transit_date,
            chart_id=chart.id,
        )
        engine_commit_seen.set()
        return {"kundli_id": kundli_id, "planets": [{"name": "Sun"}]}

    prediction = AsyncMock(side_effect=AssertionError("prediction must not run"))
    credit = AsyncMock(side_effect=AssertionError("credit debit must not run"))
    monkeypatch.setattr("app.services.prediction_service.get_prediction", prediction)
    monkeypatch.setattr("app.services.agent_usage.consume_daily_cap", credit)

    response = await call_create(factory, agent, chart_request(), chart_fn)
    assert engine_commit_seen.is_set()
    assert observed["house_system"] == "P"
    assert observed["transit_date"] is None
    assert response.status == "READY"
    assert response.idempotent_replay is False
    assert response.chart_ref.startswith("cwr_")
    assert len(response.question_refs) == 2
    assert all(ref.startswith("qwr_") for ref in response.question_refs)
    prediction.assert_not_called()
    credit.assert_not_called()

    async with factory() as db:
        chart = await owned_chart(db, agent, response.chart_ref)
        assert chart.status == "READY"
        assert chart.kundli_id == observed["kundli_id"]
        assert chart.consent_policy_version == "2026-12-29"
        assert chart.actor_grant_id == "task-9-grant"
        assert chart.actor_client_id == "task-9-client"
        assert chart.consent_purposes == [
            "chart_generation",
            "gemini_question_interpretation",
            "explicitly_approved_export",
        ]
        submission = await db.scalar(
            select(PartnerSubmission).where(PartnerSubmission.chart_id == chart.id)
        )
        assert submission.state == "SUCCEEDED"
        assert submission.response["idempotent_replay"] is False
        assert submission.response["question_refs"] == response.question_refs


@pytest.mark.asyncio
async def test_actor_attribution_survives_grant_rotation_and_revocation(pg_sessions):
    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    first_client = f"{prefix}_oauth_client_one"
    second_client = f"{prefix}_oauth_client_two"
    first_grant = f"{prefix}_grant_one"
    second_grant = f"{prefix}_grant_two"
    async with factory() as db:
        for client_id in (first_client, second_client):
            await db.execute(
                text('INSERT INTO oauth_clients (id, name, "redirectUris") VALUES (:id, :name, CAST(:uris AS jsonb))'),
                {"id": client_id, "name": "Attribution fixture", "uris": "[]"},
            )
        for grant_id, client_id in ((first_grant, first_client), (second_grant, second_client)):
            await db.execute(
                text('INSERT INTO agent_grants (id, "userId", "clientId", scopes) VALUES (:id, :owner, :client, :scopes)'),
                {"id": grant_id, "owner": agent.user_id, "client": client_id, "scopes": "charts:write"},
            )
        await db.commit()
    try:
        first_agent = agent.model_copy(update={"grant_id": first_grant, "client_id": first_client})
        first = await call_create(factory, first_agent, chart_request(), AsyncMock(return_value={}))
        second_agent = agent.model_copy(update={"grant_id": second_grant, "client_id": second_client})
        second = await call_create(
            factory, second_agent, chart_request("task9-second-submission"), AsyncMock(return_value={}),
        )
        async with factory() as db:
            await db.execute(
                text('UPDATE agent_grants SET "revokedAt" = CURRENT_TIMESTAMP WHERE id = :id'),
                {"id": first_grant},
            )
            await db.commit()
            original = await owned_chart(db, agent, first.chart_ref)
            rotated = await owned_chart(db, agent, second.chart_ref)
            assert (original.actor_grant_id, original.actor_client_id) == (first_grant, first_client)
            assert (rotated.actor_grant_id, rotated.actor_client_id) == (second_grant, second_client)
            assert original.integration_user_id == rotated.integration_user_id == agent.user_id
    finally:
        async with factory() as db:
            usage_key = hashlib.sha256(f"partner-usage:{agent.user_id}".encode()).hexdigest()
            await db.execute(text('DELETE FROM partner_usage WHERE key = :key'), {"key": usage_key})
            await db.execute(text('DELETE FROM users WHERE id = :owner'), {"owner": agent.user_id})
            await db.execute(text('DELETE FROM oauth_clients WHERE id = :first OR id = :second'), {"first": first_client, "second": second_client})
            await db.commit()


@pytest.mark.asyncio
async def test_ready_replay_computes_once_and_copies_stored_response(pg_sessions):
    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    compute = AsyncMock(return_value={"planets": []})
    first = await call_create(factory, agent, chart_request(), compute)
    second = await call_create(factory, agent, chart_request(), compute)

    assert compute.await_count == 1
    assert second.chart_ref == first.chart_ref
    assert second.question_refs == first.question_refs
    assert second.idempotent_replay is True
    second.question_refs.append("qwr_client_mutation")
    async with factory() as db:
        submission = await db.scalar(
            select(PartnerSubmission)
            .join(PartnerChart, PartnerChart.id == PartnerSubmission.chart_id)
            .where(PartnerChart.chart_ref == first.chart_ref)
        )
        assert submission.response["idempotent_replay"] is False
        assert submission.response["question_refs"] == first.question_refs
        assert await db.scalar(
            select(func.count()).select_from(PartnerChart).where(
                PartnerChart.integration_user_id == agent.user_id
            )
        ) == 1


@pytest.mark.asyncio
async def test_permanent_no_result_replays_without_geocoding_or_compute(pg_sessions):
    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    request = chart_request()
    request = request.model_copy(update={"birth_details": request.birth_details.model_copy(
        update={"latitude": None, "longitude": None}
    )})
    geocode = AsyncMock(side_effect=BirthPlaceNotFound)
    compute = AsyncMock(return_value={"planets": []})

    with pytest.raises(PartnerSubmissionError) as first:
        await call_create(factory, agent, request, compute, geocode_fn=geocode)
    assert_safe_error(first, "birth_place_not_found", 422)
    with pytest.raises(PartnerSubmissionError) as replay:
        await call_create(factory, agent, request, compute, geocode_fn=geocode)
    assert_safe_error(replay, "birth_place_not_found", 422)
    assert geocode.await_count == 1
    compute.assert_not_called()
    async with factory() as db:
        chart = await db.scalar(
            select(PartnerChart).where(PartnerChart.integration_user_id == agent.user_id)
        )
        assert chart.status == "FAILED_PERMANENT"
        assert chart.failure_code == "birth_place_not_found"
        assert chart.chart_ref.startswith("cwr_")
        from app.services.partner_charts import resolve_owned_partner_chart
        with pytest.raises(PartnerSubmissionError) as hidden:
            await resolve_owned_partner_chart(db, agent, chart.chart_ref)
        assert hidden.value.status == 404
        failed = await resolve_owned_partner_chart(
            db, agent, chart.chart_ref, include_non_ready=True
        )
        assert failed.id == chart.id


@pytest.mark.asyncio
async def test_retryable_provider_failure_reuses_original_resources_and_usage(pg_sessions):
    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    request = chart_request()
    request = request.model_copy(update={"birth_details": request.birth_details.model_copy(
        update={"latitude": None, "longitude": None}
    )})
    geocode = AsyncMock(
        side_effect=[BirthPlaceProviderUnavailable(), (23.0225, 72.5714)]
    )
    compute = AsyncMock(return_value={"planets": []})

    with pytest.raises(PartnerSubmissionError) as failure:
        await call_create(factory, agent, request, compute, geocode_fn=geocode)
    assert_safe_error(failure, "ingestion_retryable", 503)
    async with factory() as db:
        original = await db.scalar(
            select(PartnerChart).where(PartnerChart.integration_user_id == agent.user_id)
        )
        original_kundli_id = original.kundli_id
        original_submission = await db.scalar(
            select(PartnerSubmission).where(PartnerSubmission.chart_id == original.id)
        )
        original_id = original_submission.id

    succeeded = await call_create(factory, agent, request, compute, geocode_fn=geocode)
    assert succeeded.chart_ref == original.chart_ref
    assert succeeded.idempotent_replay is False
    assert geocode.await_count == 2
    assert compute.await_count == 1
    async with factory() as db:
        charts = (
            await db.scalars(
                select(PartnerChart).where(PartnerChart.integration_user_id == agent.user_id)
            )
        ).all()
        assert len(charts) == 1
        assert charts[0].kundli_id == original_kundli_id
        submission = await db.scalar(
            select(PartnerSubmission).where(PartnerSubmission.chart_id == original.id)
        )
        assert submission.id == original_id
        assert submission.attempt == 2
        kundli = await db.get(Kundli, original_kundli_id)
        assert (kundli.latitude, kundli.longitude) == (23.0225, 72.5714)
        usage = {
            row.kind: row.request_count
            for row in (await db.scalars(select(PartnerUsage))).all()
        }
        assert usage["chart_day"] == 1
        assert usage["question_day"] == 2


@pytest.mark.asyncio
async def test_changed_payload_conflicts_without_touching_original(pg_sessions):
    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    compute = AsyncMock(return_value={"planets": []})
    original = await call_create(factory, agent, chart_request(), compute)
    changed = chart_request(questions=["Changed question"])
    with pytest.raises(PartnerSubmissionError) as caught:
        await call_create(factory, agent, changed, compute)
    assert_safe_error(caught, "idempotency_conflict", 409)
    assert compute.await_count == 1
    async with factory() as db:
        charts = (
            await db.scalars(
                select(PartnerChart).where(PartnerChart.integration_user_id == agent.user_id)
            )
        ).all()
        assert [chart.chart_ref for chart in charts] == [original.chart_ref]


@pytest.mark.asyncio
async def test_daily_cap_rolls_back_candidate_but_ready_replay_is_free(pg_sessions, monkeypatch):
    from app.services.partner_usage import PartnerUsageLimitError

    monkeypatch.setenv("PARTNER_CHART_LIMIT_PER_DAY", "1")
    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    first = await call_create(
        factory, agent, chart_request("task-9-cap-original"), AsyncMock(return_value={"planets": []})
    )
    rejected_compute = AsyncMock(return_value={"planets": []})
    with pytest.raises(PartnerUsageLimitError) as capped:
        await call_create(
            factory,
            agent,
            chart_request("task-9-cap-rejected"),
            rejected_compute,
        )
    assert capped.value.code == "cap_reached"
    rejected_compute.assert_not_called()
    replay = await call_create(
        factory, agent, chart_request("task-9-cap-original"), rejected_compute
    )
    assert replay.chart_ref == first.chart_ref
    assert replay.idempotent_replay is True
    async with factory() as db:
        assert await db.scalar(
            select(func.count()).select_from(PartnerChart).where(
                PartnerChart.integration_user_id == agent.user_id
            )
        ) == 1
        assert await db.scalar(
            select(func.count()).select_from(PartnerSubmission).where(
                PartnerSubmission.integration_user_id == agent.user_id
            )
        ) == 1
        usage = await db.scalar(
            select(PartnerUsage).where(PartnerUsage.kind == "chart_day")
        )
        assert usage.request_count == 1


@pytest.mark.asyncio
async def test_concurrent_active_callers_cannot_compute_twice(pg_sessions):
    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    entered = asyncio.Event()
    release = asyncio.Event()
    calls = 0

    async def first_chart(*args, **kwargs):
        nonlocal calls
        calls += 1
        entered.set()
        await release.wait()
        return {"planets": []}

    async def forbidden_second_chart(*args, **kwargs):
        nonlocal calls
        calls += 1
        return {"planets": []}

    first_task = asyncio.create_task(
        call_create(factory, agent, chart_request(), first_chart)
    )
    await asyncio.wait_for(entered.wait(), timeout=5)
    with pytest.raises(PartnerSubmissionError) as active:
        await call_create(factory, agent, chart_request(), forbidden_second_chart)
    assert_safe_error(active, "submission_in_progress", 409)
    release.set()
    response = await asyncio.wait_for(first_task, timeout=5)
    assert calls == 1
    assert response.status == "READY"


@pytest.mark.asyncio
async def test_non_ready_refs_are_quarantined_and_ready_refs_are_owned(pg_sessions):
    from app.services.partner_charts import resolve_owned_partner_chart

    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    other = await create_owner(factory, f"{prefix}_other")
    entered = asyncio.Event()
    release = asyncio.Event()

    async def paused(*args, **kwargs):
        entered.set()
        await release.wait()
        return {"planets": []}

    task = asyncio.create_task(call_create(factory, agent, chart_request(), paused))
    await asyncio.wait_for(entered.wait(), timeout=5)
    async with factory() as db:
        submission = await db.scalar(
            select(PartnerSubmission).where(
                PartnerSubmission.integration_user_id == agent.user_id
            )
        )
        chart_ref = submission.resource_ref
        with pytest.raises(PartnerSubmissionError) as hidden:
            await resolve_owned_partner_chart(db, agent, chart_ref)
        assert hidden.value.status == 404
        visible = await resolve_owned_partner_chart(
            db, agent, chart_ref, include_non_ready=True
        )
        assert visible.status == "PROCESSING"
        with pytest.raises(PartnerSubmissionError):
            await resolve_owned_partner_chart(
                db, other, chart_ref, include_non_ready=True
            )
    release.set()
    response = await task
    async with factory() as db:
        ready = await resolve_owned_partner_chart(db, agent, chart_ref)
        assert ready.status == "READY"
        assert ready.chart_ref == response.chart_ref


@pytest.mark.asyncio
async def test_expired_processing_can_retry_after_crash_before_engine_commit(pg_sessions):
    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    from app.services.partner_charts import create_partner_chart

    started = asyncio.Event()
    release = asyncio.Event()

    async def crashed_worker(*args, **kwargs):
        started.set()
        await release.wait()
        raise asyncio.CancelledError()

    async with factory() as old_db:
        old_task = asyncio.create_task(
            create_partner_chart(
                old_db,
                agent,
                chart_request(),
                chart_fn=crashed_worker,
                now_fn=lambda: NOW,
            )
        )
        await asyncio.wait_for(started.wait(), timeout=5)
        original_ref = (
            await old_db.scalar(select(PartnerChart.chart_ref))
        )
        async with factory() as retry_db:
            with pytest.raises(PartnerSubmissionError) as active:
                await create_partner_chart(
                    retry_db,
                    agent,
                    chart_request(),
                    chart_fn=AsyncMock(return_value={"planets": []}),
                    now_fn=lambda: NOW + timedelta(minutes=9),
                )
            assert active.value.code == "submission_in_progress"
        release.set()
        with pytest.raises(asyncio.CancelledError):
            await old_task
        await old_db.rollback()

    async def recovered(*args, **kwargs):
        return {"planets": []}

    async with factory() as retry_db:
        response = await create_partner_chart(
            retry_db,
            agent,
            chart_request(),
            chart_fn=recovered,
            now_fn=lambda: NOW + timedelta(minutes=10),
        )
    assert response.chart_ref == original_ref
    async with factory() as db:
        assert await db.scalar(
            select(func.count()).select_from(PartnerChart).where(
                PartnerChart.integration_user_id == agent.user_id
            )
        ) == 1


def _reconciliation_reservation(submission, chart, *, attempt=None):
    from app.services.partner_submissions import Reservation

    return Reservation(
        action="retry",
        submission_id=submission.id,
        attempt=submission.attempt if attempt is None else attempt,
        response=None,
        error=None,
        chart_id=chart.id,
        chart_ref=chart.chart_ref,
        resource_kind=submission.resource_kind,
        resource_ref=submission.resource_ref,
    )


@pytest.mark.asyncio
async def test_interrupted_processing_reconciliation_is_safe_and_same_key_recovers(
    pg_sessions, monkeypatch
):
    import app.services.partner_charts as charts

    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    compute = AsyncMock(return_value={"planets": []})
    original_finalize = charts._finalize_success
    monkeypatch.setattr(
        charts,
        "_finalize_success",
        AsyncMock(side_effect=RuntimeError("controlled-finalization-interruption")),
    )

    with pytest.raises(PartnerSubmissionError) as interrupted:
        await call_create(factory, agent, chart_request(), compute)

    assert interrupted.value.code == "ingestion_interrupted"
    assert interrupted.value.status == 503
    assert interrupted.value.message == (
        "Partner chart ingestion was interrupted; "
        "retry with the same client_submission_key"
    )
    assert "controlled-finalization-interruption" not in str(interrupted.value)
    async with factory() as db:
        chart = await db.scalar(
            select(PartnerChart).where(PartnerChart.integration_user_id == agent.user_id)
        )
        submission = await db.scalar(
            select(PartnerSubmission).where(PartnerSubmission.chart_id == chart.id)
        )
        assert chart.status == "PROCESSING"
        assert submission.state == "PROCESSING"
        assert submission.attempt == 1

    monkeypatch.setattr(charts, "_finalize_success", original_finalize)
    async with factory() as retry_db:
        resumed = await charts.create_partner_chart(
            retry_db,
            agent,
            chart_request(),
            chart_fn=compute,
            now_fn=lambda: NOW + timedelta(minutes=10),
        )
    assert resumed.status == "READY"
    assert resumed.chart_ref == chart.chart_ref
    assert resumed.idempotent_replay is False
    assert compute.await_count == 2
    async with factory() as db:
        submission = await db.scalar(
            select(PartnerSubmission).where(PartnerSubmission.chart_id == chart.id)
        )
        assert submission.state == "SUCCEEDED"
        assert submission.attempt == 2


@pytest.mark.asyncio
async def test_recorded_retryable_reconciliation_is_not_relabeled_interrupted(pg_sessions):
    import app.services.partner_charts as charts

    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    request = chart_request()
    request = request.model_copy(
        update={
            "birth_details": request.birth_details.model_copy(
                update={"latitude": None, "longitude": None}
            )
        }
    )
    with pytest.raises(PartnerSubmissionError) as failure:
        await call_create(
            factory,
            agent,
            request,
            AsyncMock(return_value={"planets": []}),
            geocode_fn=AsyncMock(side_effect=BirthPlaceProviderUnavailable),
        )
    assert failure.value.code == "ingestion_retryable"

    async with factory() as db:
        chart = await db.scalar(
            select(PartnerChart).where(PartnerChart.integration_user_id == agent.user_id)
        )
        submission = await db.scalar(
            select(PartnerSubmission).where(PartnerSubmission.chart_id == chart.id)
        )
        assert submission.state == "FAILED_RETRYABLE"
        with pytest.raises(PartnerSubmissionError) as reconciled:
            await charts._reconcile_current(
                db, agent, _reconciliation_reservation(submission, chart)
            )
        assert reconciled.value.code == "ingestion_retryable"
        assert reconciled.value.status == 503


@pytest.mark.asyncio
async def test_other_attempt_processing_reconciliation_remains_active(pg_sessions):
    import app.services.partner_charts as charts

    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    request = chart_request()
    request = request.model_copy(
        update={
            "birth_details": request.birth_details.model_copy(
                update={"latitude": None, "longitude": None}
            )
        }
    )
    with pytest.raises(PartnerSubmissionError):
        await call_create(
            factory,
            agent,
            request,
            AsyncMock(return_value={"planets": []}),
            geocode_fn=AsyncMock(side_effect=BirthPlaceProviderUnavailable),
        )

    async with factory() as db:
        chart = await db.scalar(
            select(PartnerChart).where(PartnerChart.integration_user_id == agent.user_id)
        )
        submission = await db.scalar(
            select(PartnerSubmission).where(PartnerSubmission.chart_id == chart.id)
        )
        original_attempt = submission.attempt
        chart.status = "PROCESSING"
        chart.failure_code = None
        submission.state = "PROCESSING"
        submission.attempt += 1
        await db.commit()
        with pytest.raises(PartnerSubmissionError) as active:
            await charts._reconcile_current(
                db,
                agent,
                _reconciliation_reservation(
                    submission, chart, attempt=original_attempt
                ),
            )
        assert active.value.code == "submission_in_progress"
        assert active.value.status == 409


@pytest.mark.asyncio
async def test_stale_worker_cannot_finalize_a_newer_attempt(pg_sessions, monkeypatch):
    import app.services.partner_charts as charts
    from app.services import partner_submissions

    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    cache_committed = asyncio.Event()
    release_old = asyncio.Event()
    original_finalize = partner_submissions.mark_submission_succeeded
    finalize_results = []

    async def recording_finalize(*args, **kwargs):
        result = await original_finalize(*args, **kwargs)
        finalize_results.append(result)
        return result

    monkeypatch.setattr(charts, "mark_submission_succeeded", recording_finalize)

    async def old_chart(kundli_id, *, db, **kwargs):
        db.add(
            ChartCache(
                id=f"{prefix}_old_cache",
                kundli_id=kundli_id,
                house_system="P",
                cache_date=datetime(1970, 1, 1),
                chart_data={"kundli_id": kundli_id, "source": "old"},
            )
        )
        await db.commit()
        cache_committed.set()
        await release_old.wait()
        return {"kundli_id": kundli_id, "source": "old"}

    async with factory() as old_db:
        old_task = asyncio.create_task(
            charts.create_partner_chart(
                old_db,
                agent,
                chart_request(),
                chart_fn=old_chart,
                now_fn=lambda: NOW,
            )
        )
        await asyncio.wait_for(cache_committed.wait(), timeout=5)
        chart_ref = await old_db.scalar(select(PartnerChart.chart_ref))

        async with factory() as new_db:
            new_response = await charts.create_partner_chart(
                new_db,
                agent,
                chart_request(),
                chart_fn=AsyncMock(return_value={"source": "new"}),
                now_fn=lambda: NOW + timedelta(minutes=10),
            )
        assert new_response.idempotent_replay is False
        release_old.set()
        old_response = await asyncio.wait_for(old_task, timeout=5)

    assert False in finalize_results
    assert old_response.idempotent_replay is True
    assert old_response.chart_ref == new_response.chart_ref == chart_ref
    async with factory() as db:
        charts_for_owner = (
            await db.scalars(
                select(PartnerChart).where(PartnerChart.integration_user_id == agent.user_id)
            )
        ).all()
        assert len(charts_for_owner) == 1
        assert charts_for_owner[0].status == "READY"
        submission = await db.scalar(
            select(PartnerSubmission).where(PartnerSubmission.chart_id == charts_for_owner[0].id)
        )
        assert submission.attempt == 2
        assert submission.state == "SUCCEEDED"
        assert submission.response["chart_ref"] == new_response.chart_ref


@pytest.mark.asyncio
async def test_deletion_before_late_completion_returns_not_found(pg_sessions):
    import app.services.partner_charts as charts

    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    entered = asyncio.Event()
    release = asyncio.Event()

    async def paused(*args, **kwargs):
        entered.set()
        await release.wait()
        return {"planets": []}

    async with factory() as old_db:
        task = asyncio.create_task(
            charts.create_partner_chart(
                old_db, agent, chart_request(), chart_fn=paused, now_fn=lambda: NOW
            )
        )
        await asyncio.wait_for(entered.wait(), timeout=5)
        kundli_id = await old_db.scalar(select(PartnerChart.kundli_id))
        chart_ref = await old_db.scalar(select(PartnerChart.chart_ref))
        async with factory() as delete_db:
            await charts.delete_partner_chart(delete_db, agent, chart_ref)
        release.set()
        with pytest.raises(PartnerSubmissionError) as deleted:
            await task
        assert deleted.value.status == 404
    async with factory() as db:
        assert await db.get(Kundli, kundli_id) is None
        assert await db.scalar(
            select(PartnerSubmission).where(
                PartnerSubmission.integration_user_id == agent.user_id
            )
        ) is None


@pytest.mark.asyncio
async def test_failure_immediately_before_engine_commit_is_retryable(pg_sessions):
    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    sensitive = "raw-secret-provider-and-sql-marker"
    calls = 0

    async def fails_before_commit(kundli_id, *, db, **kwargs):
        nonlocal calls
        calls += 1
        if calls == 1:
            db.add(
                ChartCache(
                    id=f"{prefix}_before_commit_cache",
                    kundli_id=kundli_id,
                    house_system="P",
                    cache_date=datetime(1970, 1, 1),
                    chart_data={"kundli_id": kundli_id, "planets": []},
                )
            )
            raise RuntimeError(sensitive)
        return {"planets": []}

    with pytest.raises(PartnerSubmissionError) as failed:
        await call_create(factory, agent, chart_request(), fails_before_commit)
    assert_safe_error(failed, "ingestion_retryable", 503)
    assert sensitive not in str(failed.value)
    async with factory() as db:
        original = await db.scalar(
            select(PartnerChart).where(PartnerChart.integration_user_id == agent.user_id)
        )
        assert await db.scalar(
            select(func.count()).select_from(ChartCache).where(
                ChartCache.kundli_id == original.kundli_id
            )
        ) == 0
    response = await call_create(factory, agent, chart_request(), fails_before_commit)
    assert response.status == "READY"
    assert calls == 2


@pytest.mark.asyncio
async def test_failure_immediately_after_engine_commit_reuses_cache_and_reference(pg_sessions):
    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    calls = 0

    async def fails_after_commit(kundli_id, *, db, **kwargs):
        nonlocal calls
        calls += 1
        cached = await db.scalar(
            select(ChartCache).where(ChartCache.kundli_id == kundli_id)
        )
        if cached is not None:
            assert calls == 2
            return cached.chart_data
        db.add(
            ChartCache(
                id=f"{prefix}_cache",
                kundli_id=kundli_id,
                house_system="P",
                cache_date=datetime(1970, 1, 1),
                chart_data={"kundli_id": kundli_id, "planets": []},
            )
        )
        await db.commit()
        raise RuntimeError("simulated crash immediately after cache commit")

    with pytest.raises(PartnerSubmissionError) as failed:
        await call_create(factory, agent, chart_request(), fails_after_commit)
    assert failed.value.code == "ingestion_retryable"
    async with factory() as db:
        original = await db.scalar(
            select(PartnerChart).where(PartnerChart.integration_user_id == agent.user_id)
        )
        assert await db.scalar(
            select(func.count()).select_from(ChartCache).where(
                ChartCache.kundli_id == original.kundli_id
            )
        ) == 1

    response = await call_create(factory, agent, chart_request(), fails_after_commit)
    assert response.chart_ref == original.chart_ref
    assert calls == 2
    async with factory() as db:
        assert await db.scalar(
            select(func.count()).select_from(PartnerChart).where(
                PartnerChart.integration_user_id == agent.user_id
            )
        ) == 1
        assert await db.scalar(
            select(func.count()).select_from(ChartCache).where(
                ChartCache.kundli_id == original.kundli_id
            )
        ) == 1
        submission = await db.scalar(
            select(PartnerSubmission).where(PartnerSubmission.chart_id == original.id)
        )
        serialized = repr(submission.response)
        assert "Task Nine Subject" not in serialized
        assert "Ahmedabad" not in serialized
        assert "First partner question" not in serialized


@pytest.mark.asyncio
async def test_stale_precompute_load_cannot_regress_ready_when_engine_commits(
    pg_sessions, monkeypatch
):
    """Attempt 1 loads, attempt 2 wins, then attempt 1's engine commits."""
    import app.services.partner_charts as charts
    from app.services.partner_charts import create_partner_chart, resolve_owned_partner_chart

    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    original_load = charts._load_reserved_chart
    old_db = None
    old_loads = 0
    old_loaded = asyncio.Event()
    release_old = asyncio.Event()
    old_engine_calls = 0

    async def observing_load(db, *args, **kwargs):
        nonlocal old_loads
        if db is old_db:
            old_loads += 1
            if old_loads == 2:
                old_loaded.set()
                await release_old.wait()
        return await original_load(db, *args, **kwargs)

    monkeypatch.setattr(charts, "_load_reserved_chart", observing_load)

    async def old_engine_commits(_kundli_id, *, db, **kwargs):
        nonlocal old_engine_calls
        old_engine_calls += 1
        # The existing engine owns cache commits. Any stale ORM write pending
        # here would therefore become durable even though finalization is fenced.
        await db.commit()
        return {"planets": [{"source": "old"}]}

    async with factory() as session:
        old_db = session
        old_task = asyncio.create_task(
            create_partner_chart(
                session,
                agent,
                chart_request(),
                chart_fn=old_engine_commits,
                now_fn=lambda: NOW,
            )
        )
        await asyncio.wait_for(old_loaded.wait(), timeout=5)
        async with factory() as new_db:
            new_response = await charts.create_partner_chart(
                new_db,
                agent,
                chart_request(),
                chart_fn=AsyncMock(return_value={"planets": [{"source": "new"}]}),
                now_fn=lambda: NOW + timedelta(minutes=10),
            )
        release_old.set()
        old_response = await asyncio.wait_for(old_task, timeout=5)

    assert old_engine_calls == 1
    assert old_response.chart_ref == new_response.chart_ref
    assert old_response.idempotent_replay is True
    async with factory() as db:
        chart = await resolve_owned_partner_chart(db, agent, new_response.chart_ref)
        assert chart.status == "READY"
        submission = await db.scalar(
            select(PartnerSubmission).where(PartnerSubmission.chart_id == chart.id)
        )
        assert submission.state == "SUCCEEDED"
        assert submission.attempt == 2


@pytest.mark.asyncio
async def test_stale_geocoder_cannot_overwrite_newer_coordinates(pg_sessions):
    """Only a fenced current geocoder may persist resolved coordinates."""
    from app.services import partner_charts as charts

    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    request = chart_request()
    request = request.model_copy(
        update={
            "birth_details": request.birth_details.model_copy(
                update={"latitude": None, "longitude": None}
            )
        }
    )
    new_coordinates = (23.0225, 72.5714)
    old_coordinates = (40.7128, -74.0060)
    old_geocoder_started = asyncio.Event()
    release_old_geocoder = asyncio.Event()
    old_db = None
    old_engine = AsyncMock(return_value={"planets": [{"source": "old"}]})

    async def geocode(db, _place):
        if db is old_db:
            old_geocoder_started.set()
            await release_old_geocoder.wait()
            return old_coordinates
        return new_coordinates

    async def new_engine(kundli_id, *, db, **kwargs):
        current = await db.get(Kundli, kundli_id, populate_existing=True)
        assert (current.latitude, current.longitude) == new_coordinates
        db.add(
            ChartCache(
                id=f"{prefix}_new_coordinate_cache",
                kundli_id=kundli_id,
                house_system="P",
                cache_date=datetime(1970, 1, 1),
                chart_data={
                    "kundli_id": kundli_id,
                    "coordinates": list(new_coordinates),
                },
            )
        )
        await db.commit()
        return {"planets": [{"source": "new"}]}

    async with factory() as session:
        old_db = session
        old_task = asyncio.create_task(
            charts.create_partner_chart(
                session,
                agent,
                request,
                chart_fn=old_engine,
                geocode_fn=geocode,
                now_fn=lambda: NOW,
            )
        )
        await asyncio.wait_for(old_geocoder_started.wait(), timeout=5)
        async with factory() as new_db:
            new_response = await charts.create_partner_chart(
                new_db,
                agent,
                request,
                chart_fn=new_engine,
                geocode_fn=geocode,
                now_fn=lambda: NOW + timedelta(minutes=10),
            )
        release_old_geocoder.set()
        old_response = await asyncio.wait_for(old_task, timeout=5)

    assert old_response.chart_ref == new_response.chart_ref
    assert old_response.idempotent_replay is True
    async with factory() as db:
        chart = await owned_chart(db, agent, new_response.chart_ref)
        assert chart.status == "READY"
        kundli = await db.get(Kundli, chart.kundli_id)
        assert (kundli.latitude, kundli.longitude) == new_coordinates
        cache = await db.scalar(
            select(ChartCache).where(ChartCache.kundli_id == chart.kundli_id)
        )
        assert cache.chart_data["coordinates"] == list(new_coordinates)
    old_engine.assert_not_called()


@pytest.mark.asyncio
async def test_ambiguous_or_nonexistent_civil_time_is_permanent_before_compute(pg_sessions):
    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    birth = {
        "name": "DST Subject",
        "date_of_birth": "2024-03-10",
        "time_of_birth": "02:30",
        "place_of_birth": "New York, NY",
        "latitude": 40.7128,
        "longitude": -74.0060,
    }
    compute = AsyncMock(return_value={"planets": []})
    with pytest.raises(PartnerSubmissionError) as caught:
        await call_create(
            factory, agent, chart_request(birth_details=birth), compute
        )
    assert caught.value.code == "birth_time_invalid"
    assert caught.value.status == 422
    assert caught.value.field == "birth_details.time_of_birth"
    compute.assert_not_called()


@pytest.mark.asyncio
async def test_new_public_reference_has_csprng_entropy_and_kind_prefix():
    from app.services.partner_charts import new_public_ref

    chart_ref = new_public_ref("chart")
    question_ref = new_public_ref("question")
    assert chart_ref.startswith("cwr_")
    assert question_ref.startswith("qwr_")
    assert chart_ref != question_ref
    for ref in (chart_ref, question_ref):
        token = ref.split("_", 1)[1]
        decoded = base64.urlsafe_b64decode(token + "=" * (-len(token) % 4))
        assert len(decoded) >= 16


@pytest.mark.asyncio
async def test_real_chart_matches_existing_engine(pg_sessions):
    """Run actual generate_chart internally and through partner orchestration."""
    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    request = chart_request("task-9-real-engine-key")
    birth = request.birth_details
    internal_id = f"{prefix}_internal"
    async with factory() as db:
        db.add(
            Kundli(
                id=internal_id,
                user_id=agent.user_id,
                name=birth.name,
                date_of_birth=datetime.combine(birth.date_of_birth, datetime.min.time(), tzinfo=timezone.utc),
                time_of_birth=birth.time_of_birth,
                place_of_birth=birth.place_of_birth,
                latitude=birth.latitude,
                longitude=birth.longitude,
                created_at=NOW,
                updated_at=NOW,
            )
        )
        await db.commit()
        internal = await generate_chart(internal_id, "P", None, db)

    response = await call_create(factory, agent, request, generate_chart)
    async with factory() as db:
        partner_chart = await owned_chart(db, agent, response.chart_ref)
        partner_cache = await db.scalar(
            select(ChartCache).where(ChartCache.kundli_id == partner_chart.kundli_id)
        )
        assert partner_cache is not None
        partner = copy.deepcopy(partner_cache.chart_data)
        expected = copy.deepcopy(internal)
        partner.pop("kundli_id")
        expected.pop("kundli_id")
        assert partner == expected
        validate_civil_birth_time(
            birth.date_of_birth, birth.time_of_birth, birth.latitude, birth.longitude
        )


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("chart_status", "submission_state"),
    [
        ("READY", "SUCCEEDED"),
        ("FAILED_PERMANENT", "FAILED_PERMANENT"),
        ("FAILED_RETRYABLE", "FAILED_RETRYABLE"),
        ("PROCESSING", "PROCESSING"),
    ],
)
async def test_delete_hard_cascades_all_chart_owned_rows_in_every_state(
    pg_sessions, chart_status, submission_state
):
    from app.services.partner_charts import delete_partner_chart

    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    response = await call_create(
        factory,
        agent,
        chart_request("task-10-delete-state-key"),
        AsyncMock(return_value={"planets": []}),
    )
    async with factory() as db:
        chart = await owned_chart(db, agent, response.chart_ref)
        chart_id = chart.id
        kundli_id = chart.kundli_id
        chart.status = chart_status
        submission = await db.scalar(
            select(PartnerSubmission).where(PartnerSubmission.chart_id == chart_id)
        )
        submission.state = submission_state
        submission.lease_expires_at = (
            NOW + timedelta(minutes=5) if submission_state == "PROCESSING" else None
        )
        db.add_all(
            [
                ChartCache(
                    id=f"{prefix}_cache",
                    kundli_id=kundli_id,
                    house_system="P",
                    cache_date=NOW,
                    chart_data={"planets": []},
                    created_at=NOW,
                ),
                AiPrecomputedResult(
                    id=f"{prefix}_precomputed",
                    kundli_id=kundli_id,
                    kind="yearly_report",
                    variant="2026",
                    inputs_hash="task-10-inputs",
                    content={"safe": True},
                    engine="test",
                    model="none",
                    created_at=NOW,
                    updated_at=NOW,
                ),
                ThreeDChartAccess(
                    id=f"{prefix}_three_d",
                    user_id=agent.user_id,
                    kundli_id=kundli_id,
                    purchased_at=NOW,
                    expires_at=NOW + timedelta(days=1),
                    active=True,
                ),
                TransitTimelineAccess(
                    id=f"{prefix}_transit",
                    user_id=agent.user_id,
                    kundli_id=kundli_id,
                    purchased_at=NOW,
                    expires_at=NOW + timedelta(days=1),
                    active=True,
                ),
            ]
        )
        await db.commit()

    async with factory() as db:
        await delete_partner_chart(db, agent, response.chart_ref)
        # The resolved ORM object must not survive as a stale identity after commit.
        assert await db.get(PartnerChart, chart_id) is None
        assert await db.get(Kundli, kundli_id) is None
        for model in (PartnerQuestion, PartnerSubmission):
            assert await db.scalar(
                select(func.count()).select_from(model).where(model.chart_id == chart_id)
            ) == 0
        for model in (
            ChartCache,
            AiPrecomputedResult,
            ThreeDChartAccess,
            TransitTimelineAccess,
        ):
            assert await db.scalar(
                select(func.count()).select_from(model).where(model.kundli_id == kundli_id)
            ) == 0


@pytest.mark.asyncio
async def test_delete_is_owned_repeatable_as_not_found_and_erases_key_history(pg_sessions):
    from app.services.partner_charts import delete_partner_chart

    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    other = await create_owner(factory, f"{prefix}_other")
    request = chart_request("task-10-delete-reuse-key", questions=[])
    original = await call_create(
        factory, agent, request, AsyncMock(return_value={"planets": []})
    )

    async with factory() as db:
        with pytest.raises(PartnerSubmissionError) as wrong_owner:
            await delete_partner_chart(db, other, original.chart_ref)
        assert wrong_owner.value.code == "chart_not_found"
        assert wrong_owner.value.status == 404
        assert await owned_chart(db, agent, original.chart_ref) is not None

    async with factory() as db:
        await delete_partner_chart(db, agent, original.chart_ref)
        with pytest.raises(PartnerSubmissionError) as repeated:
            await delete_partner_chart(db, agent, original.chart_ref)
        assert repeated.value.code == "chart_not_found"
        assert repeated.value.status == 404

    # Deletion intentionally removes idempotency history: this is a new submission.
    recreated = await call_create(
        factory, agent, request, AsyncMock(return_value={"planets": []})
    )
    assert recreated.chart_ref != original.chart_ref
    assert recreated.idempotent_replay is False
    async with factory() as db:
        charts = (
            await db.scalars(
                select(PartnerChart).where(
                    PartnerChart.integration_user_id == agent.user_id
                )
            )
        ).all()
        assert [chart.chart_ref for chart in charts] == [recreated.chart_ref]
        assert await db.scalar(
            select(func.count()).select_from(PartnerSubmission).where(
                PartnerSubmission.integration_user_id == agent.user_id
            )
        ) == 1
