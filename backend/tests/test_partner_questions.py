"""Partner question ingestion through the shared owned-resource service."""
from __future__ import annotations

import asyncio
import base64
import copy
import hashlib
import hmac
import json
from datetime import timedelta

import pytest
from sqlalchemy import func, select, update
from unittest.mock import AsyncMock

from app.config import settings
from app.models.partner import PartnerChart, PartnerQuestion, PartnerSubmission, PartnerUsage
from app.schemas.partner import PartnerQuestionCreateRequest
from app.services.partner_submissions import (
    PartnerSubmissionError,
    reserve_submission,
)
from app.services.partner_usage import PartnerUsageLimitError, reserve_partner_usage
from tests.test_partner_charts import (  # noqa: F401 - imported fixtures register with pytest
    NOW,
    call_create,
    chart_request,
    create_owner,
    partner_hmac_secret,
    pg_sessions,
)


def question_request(
    key: str = "task-10-question-key",
    question: str = "Sensitive question marker 71c467",
) -> PartnerQuestionCreateRequest:
    return PartnerQuestionCreateRequest.model_validate(
        {"client_submission_key": key, "question": question}
    )


def scoped_fingerprint(chart_ref: str, request: PartnerQuestionCreateRequest) -> str:
    canonical = json.dumps(
        {
            "operation": "question_create",
            "payload": {
                "chart_ref": chart_ref,
                "request": request.model_dump(mode="json"),
            },
        },
        ensure_ascii=False,
        separators=(",", ":"),
        sort_keys=True,
    ).encode()
    return hmac.new(
        settings.PARTNER_IDEMPOTENCY_HMAC_SECRET.encode(), canonical, hashlib.sha256
    ).hexdigest()


async def ready_chart(factory, agent, key: str = "task-10-chart-key"):
    return await call_create(
        factory,
        agent,
        chart_request(key, questions=[]),
        AsyncMock(return_value={"planets": []}),
    )


async def call_add(factory, agent, chart_ref: str, request):
    from app.services.partner_questions import add_partner_question

    async with factory() as db:
        return await add_partner_question(
            db, agent, chart_ref, request, now_fn=lambda: NOW
        )


async def usage_by_kind(db, owner_id: str) -> dict[str, int]:
    key = hashlib.sha256(f"partner-usage:{owner_id}".encode()).hexdigest()
    rows = (await db.scalars(select(PartnerUsage).where(PartnerUsage.key == key))).all()
    return {row.kind: row.request_count for row in rows}


@pytest.mark.asyncio
async def test_question_receipt_is_safe_received_and_performs_no_ai_or_charge(
    pg_sessions, monkeypatch
):
    async def forbidden_side_effect(*args, **kwargs):
        raise AssertionError("question ingestion must not invoke AI or consume AI quota")

    monkeypatch.setattr("app.services.ai_provider.generate_text", forbidden_side_effect)
    monkeypatch.setattr(
        "app.services.ai_quota.check_and_consume_quota", forbidden_side_effect
    )
    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    chart = await ready_chart(factory, agent)
    request = question_request()

    response = await call_add(factory, agent, chart.chart_ref, request)

    assert response.chart_ref == chart.chart_ref
    assert response.question_ref.startswith("qwr_")
    assert response.status == "RECEIVED"
    assert response.created_at == NOW
    assert response.idempotent_replay is False
    assert request.question not in response.model_dump_json()
    token = response.question_ref.split("_", 1)[1]
    assert len(base64.urlsafe_b64decode(token + "=" * (-len(token) % 4))) >= 16

    async with factory() as db:
        question = await db.scalar(
            select(PartnerQuestion).where(
                PartnerQuestion.question_ref == response.question_ref
            )
        )
        assert question.question_text == request.question
        assert question.status == "RECEIVED"
        submission = await db.scalar(
            select(PartnerSubmission).where(
                PartnerSubmission.resource_ref == response.question_ref
            )
        )
        assert submission.operation == "question_create"
        assert submission.state == "SUCCEEDED"
        assert submission.lease_expires_at is None
        assert request.question not in repr(submission.response)
        assert request.question not in repr(submission.error)
        assert (await usage_by_kind(db, agent.user_id))["question_day"] == 1


@pytest.mark.asyncio
async def test_successful_replay_reuses_original_ref_without_candidate_or_usage(
    pg_sessions,
):
    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    chart = await ready_chart(factory, agent)
    request = question_request()
    first = await call_add(factory, agent, chart.chart_ref, request)
    original_ref = first.question_ref
    first.question_ref = "qwr_client_mutation_cannot_change_storage"

    replay = await call_add(factory, agent, chart.chart_ref, request)
    replay.question_ref = "qwr_replay_mutation_cannot_change_storage"
    replayed_again = await call_add(factory, agent, chart.chart_ref, request)

    assert replayed_again.question_ref == original_ref
    assert replayed_again.chart_ref == chart.chart_ref
    assert replayed_again.created_at == NOW
    assert replayed_again.idempotent_replay is True
    async with factory() as db:
        assert await db.scalar(select(func.count()).select_from(PartnerQuestion)) == 1
        assert await db.scalar(
            select(func.count()).select_from(PartnerSubmission).where(
                PartnerSubmission.operation == "question_create"
            )
        ) == 1
        usage = await usage_by_kind(db, agent.user_id)
        assert usage["question_day"] == 1
        assert usage["write_minute"] == 2


@pytest.mark.asyncio
async def test_changed_question_or_chart_conflicts_without_committing_candidate(
    pg_sessions,
):
    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    first_chart = await ready_chart(factory, agent, "task-10-first-chart")
    second_chart = await ready_chart(factory, agent, "task-10-second-chart")
    request = question_request()
    original = await call_add(factory, agent, first_chart.chart_ref, request)

    with pytest.raises(PartnerSubmissionError) as changed_question:
        await call_add(
            factory,
            agent,
            first_chart.chart_ref,
            question_request(question="Changed sensitive text"),
        )
    with pytest.raises(PartnerSubmissionError) as changed_chart:
        await call_add(factory, agent, second_chart.chart_ref, request)

    for caught in (changed_question, changed_chart):
        assert caught.value.code == "idempotency_conflict"
        assert caught.value.status == 409
        assert "Sensitive" not in str(caught.value)
        assert "Changed" not in str(caught.value)
    async with factory() as db:
        questions = (await db.scalars(select(PartnerQuestion))).all()
        assert [row.question_ref for row in questions] == [original.question_ref]
        assert await db.scalar(
            select(func.count()).select_from(PartnerSubmission).where(
                PartnerSubmission.operation == "question_create"
            )
        ) == 1
        assert (await usage_by_kind(db, agent.user_id))["question_day"] == 1


async def seed_processing_question(factory, agent, chart_ref: str, request, *, stale=False):
    async with factory() as db:
        chart = await db.scalar(
            select(PartnerChart).where(PartnerChart.chart_ref == chart_ref)
        )
        original = PartnerQuestion(
            id=f"{chart.id}_original_question",
            question_ref="qwr_original_recovery_reference",
            chart_id=chart.id,
            question_text=request.question,
            status="RECEIVED",
            created_at=NOW - timedelta(seconds=1),
            updated_at=NOW - timedelta(seconds=1),
        )
        db.add(original)
        await db.flush()
        reservation = await reserve_submission(
            db,
            owner_id=agent.user_id,
            operation="question_create",
            key=request.client_submission_key,
            request_hmac="0" * 64,
            resource_kind="question",
            resource_ref=original.question_ref,
            now=NOW - timedelta(minutes=11) if stale else NOW,
        )
        await db.execute(
            update(PartnerSubmission)
            .where(PartnerSubmission.id == reservation.submission_id)
            .values(
                request_fingerprint=scoped_fingerprint(chart_ref, request),
                lease_expires_at=NOW - timedelta(minutes=1)
                if stale
                else NOW + timedelta(minutes=10),
            )
        )
        await reserve_partner_usage(db, agent.user_id, "write_minute", NOW)
        await reserve_partner_usage(db, agent.user_id, "question_day", NOW)
        await db.commit()
        return original.question_ref, reservation.submission_id


@pytest.mark.asyncio
async def test_active_processing_question_rejects_without_candidate_or_usage(pg_sessions):
    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    chart = await ready_chart(factory, agent)
    request = question_request()
    await seed_processing_question(factory, agent, chart.chart_ref, request)

    with pytest.raises(PartnerSubmissionError) as active:
        await call_add(factory, agent, chart.chart_ref, request)

    assert active.value.code == "submission_in_progress"
    assert active.value.status == 409
    assert active.value.retry_after_seconds > 0
    async with factory() as db:
        assert await db.scalar(select(func.count()).select_from(PartnerQuestion)) == 1
        assert (await usage_by_kind(db, agent.user_id))["question_day"] == 1


@pytest.mark.asyncio
async def test_stale_processing_retry_finalizes_original_question_only(pg_sessions):
    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    chart = await ready_chart(factory, agent)
    request = question_request()
    original_ref, submission_id = await seed_processing_question(
        factory, agent, chart.chart_ref, request, stale=True
    )

    response = await call_add(factory, agent, chart.chart_ref, request)

    assert response.question_ref == original_ref
    assert response.created_at == NOW - timedelta(seconds=1)
    assert response.idempotent_replay is False
    async with factory() as db:
        assert await db.scalar(select(func.count()).select_from(PartnerQuestion)) == 1
        submission = await db.get(PartnerSubmission, submission_id)
        assert submission.attempt == 2
        assert submission.state == "SUCCEEDED"
        assert submission.resource_ref == original_ref
        usage = await usage_by_kind(db, agent.user_id)
        assert usage["question_day"] == 1
        assert usage["write_minute"] == 3


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "non_ready_status", ["PROCESSING", "FAILED_PERMANENT", "FAILED_RETRYABLE"]
)
async def test_non_ready_chart_cannot_accept_questions(pg_sessions, non_ready_status):
    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    chart = await ready_chart(factory, agent)
    async with factory() as db:
        await db.execute(
            update(PartnerChart)
            .where(PartnerChart.chart_ref == chart.chart_ref)
            .values(status=non_ready_status)
        )
        await db.commit()

    with pytest.raises(PartnerSubmissionError) as hidden:
        await call_add(factory, agent, chart.chart_ref, question_request())

    assert hidden.value.code == "chart_not_found"
    assert hidden.value.status == 404
    async with factory() as db:
        assert await db.scalar(select(func.count()).select_from(PartnerQuestion)) == 0


@pytest.mark.asyncio
async def test_question_daily_cap_rolls_back_candidate_and_replay_is_free(
    pg_sessions, monkeypatch
):
    monkeypatch.setenv("PARTNER_QUESTION_LIMIT_PER_DAY", "1")
    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    chart = await ready_chart(factory, agent)
    first = await call_add(factory, agent, chart.chart_ref, question_request())

    with pytest.raises(PartnerUsageLimitError) as capped:
        await call_add(
            factory,
            agent,
            chart.chart_ref,
            question_request("task-10-cap-rejected", "Rejected sensitive question"),
        )
    replay = await call_add(factory, agent, chart.chart_ref, question_request())

    assert capped.value.code == "cap_reached"
    assert "Rejected sensitive question" not in str(capped.value)
    assert replay.question_ref == first.question_ref
    assert replay.idempotent_replay is True
    async with factory() as db:
        assert await db.scalar(select(func.count()).select_from(PartnerQuestion)) == 1
        assert await db.scalar(
            select(func.count()).select_from(PartnerSubmission).where(
                PartnerSubmission.operation == "question_create"
            )
        ) == 1
        assert (await usage_by_kind(db, agent.user_id))["question_day"] == 1


@pytest.mark.asyncio
async def test_cross_owner_public_ref_and_internal_id_are_not_found(pg_sessions):
    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    other = await create_owner(factory, f"{prefix}_other")
    chart = await ready_chart(factory, agent)
    async with factory() as db:
        internal_id = await db.scalar(
            select(PartnerChart.id).where(PartnerChart.chart_ref == chart.chart_ref)
        )

    for attacker, reference in ((other, chart.chart_ref), (other, internal_id)):
        with pytest.raises(PartnerSubmissionError) as denied:
            await call_add(factory, attacker, reference, question_request())
        assert denied.value.code == "chart_not_found"
        assert denied.value.status == 404
    async with factory() as db:
        assert await db.scalar(select(func.count()).select_from(PartnerQuestion)) == 0


@pytest.mark.asyncio
async def test_concurrent_same_key_questions_commit_one_resource(pg_sessions):
    factory, prefix = pg_sessions
    agent = await create_owner(factory, f"{prefix}_owner")
    chart = await ready_chart(factory, agent)
    request = question_request()

    responses = await asyncio.gather(
        call_add(factory, agent, chart.chart_ref, copy.deepcopy(request)),
        call_add(factory, agent, chart.chart_ref, copy.deepcopy(request)),
    )

    assert {response.question_ref for response in responses} == {
        responses[0].question_ref
    }
    assert sorted(response.idempotent_replay for response in responses) == [False, True]
    async with factory() as db:
        assert await db.scalar(select(func.count()).select_from(PartnerQuestion)) == 1
        assert await db.scalar(
            select(func.count()).select_from(PartnerSubmission).where(
                PartnerSubmission.operation == "question_create"
            )
        ) == 1
        assert (await usage_by_kind(db, agent.user_id))["question_day"] == 1
