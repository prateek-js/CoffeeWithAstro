"""
Tests for app.services.ai_quota (Task 30): the 10-free-questions-then-
tokens economy with a 402 quota_exhausted path.

DB mocking follows test_subscription.py's `_CapturingDB` fake-AsyncSession
convention (scalar_one_or_none over a captured select stmt).
"""
from __future__ import annotations

from datetime import datetime, timezone
from unittest.mock import MagicMock

import pytest
from fastapi import HTTPException

from app.models.subscription import Subscription
from app.services import ai_quota

pytestmark = pytest.mark.asyncio


def _make_subscription(
    *, user_id: str = "user-1", token_balance: int = 0, free_questions_used: int = 0
) -> Subscription:
    return Subscription(
        id=f"sub-{user_id}",
        user_id=user_id,
        tier="FREE",
        token_balance=token_balance,
        free_questions_used=free_questions_used,
        started_at=datetime.now(timezone.utc),
        expires_at=None,
    )


class _CapturingDB:
    def __init__(self, subscription_return=None):
        self.commit_count = 0
        self.captured_stmt = None
        self._subscription_return = subscription_return

    async def execute(self, stmt):
        self.captured_stmt = stmt
        result = MagicMock()
        result.scalar_one_or_none.return_value = self._subscription_return
        return result

    async def commit(self):
        self.commit_count += 1


class TestCheckAndConsumeQuota:
    async def test_first_call_increments_free_counter(self):
        sub = _make_subscription(free_questions_used=0)
        db = _CapturingDB(sub)
        result = await ai_quota.check_and_consume_quota("user-1", db)
        assert sub.free_questions_used == 1
        assert result.free_questions_remaining == ai_quota.FREE_QUESTIONS_LIMIT - 1
        assert result.token_balance == 0
        assert db.commit_count == 1

    async def test_all_10_free_questions_allowed_then_incremented(self):
        sub = _make_subscription(free_questions_used=9)
        db = _CapturingDB(sub)
        result = await ai_quota.check_and_consume_quota("user-1", db)
        assert sub.free_questions_used == 10
        assert result.free_questions_remaining == 0
        assert sub.token_balance == 0  # free questions don't touch tokens

    async def test_call_11_deducts_one_token(self):
        sub = _make_subscription(free_questions_used=10, token_balance=5)
        db = _CapturingDB(sub)
        result = await ai_quota.check_and_consume_quota("user-1", db)
        assert sub.token_balance == 4
        assert sub.free_questions_used == 10  # unchanged past the free limit
        assert result.token_balance == 4
        assert result.free_questions_remaining == 0

    async def test_402_quota_exhausted_when_both_zero(self):
        sub = _make_subscription(free_questions_used=10, token_balance=0)
        db = _CapturingDB(sub)
        with pytest.raises(HTTPException) as exc:
            await ai_quota.check_and_consume_quota("user-1", db)
        assert exc.value.status_code == 402
        assert exc.value.detail == {"error": "quota_exhausted"}
        # Nothing was deducted
        assert sub.token_balance == 0
        assert sub.free_questions_used == 10

    async def test_missing_subscription_row_fails_closed_with_402(self):
        # Fix iteration 1 Finding 1: a row-less user must never get a
        # repeatable untracked free allowance — signIn (Task 20) creates
        # the row, so absence here is an anomaly and we fail closed.
        db = _CapturingDB(None)
        with pytest.raises(HTTPException) as exc:
            await ai_quota.check_and_consume_quota("user-1", db)
        assert exc.value.status_code == 402
        assert exc.value.detail == {"error": "quota_exhausted"}
        # Helper never creates a Subscription row itself: only a SELECT ran
        # and nothing was committed.
        assert db.captured_stmt is not None
        assert db.commit_count == 0

    async def test_state_change_is_committed_transactionally(self):
        sub = _make_subscription(free_questions_used=10, token_balance=2)
        db = _CapturingDB(sub)
        await ai_quota.check_and_consume_quota("user-1", db)
        # Exactly one commit per consumed call, after the deduction was applied
        assert db.commit_count == 1
        assert sub.token_balance == 1


class TestRefundQuota:
    """refund_quota reverses one consumption after an AI-provider failure."""

    async def test_refund_after_free_question_consumption_decrements_counter(self):
        sub = _make_subscription(free_questions_used=4)
        db = _CapturingDB(sub)
        await ai_quota.refund_quota("user-1", db)
        assert sub.free_questions_used == 3
        assert db.commit_count == 1

    async def test_refund_is_bounded_at_zero(self):
        # The counter can never be driven negative by a refund.
        sub = _make_subscription(free_questions_used=0)
        db = _CapturingDB(sub)
        await ai_quota.refund_quota("user-1", db)
        assert sub.free_questions_used == 0

    async def test_refund_after_token_deduction_credits_rate_back(self):
        sub = _make_subscription(free_questions_used=10, token_balance=4)
        db = _CapturingDB(sub)
        await ai_quota.refund_quota("user-1", db)
        assert sub.token_balance == 5
        assert sub.free_questions_used == 10  # untouched past the free limit

    async def test_refund_uses_feature_rate_not_flat_one(self, monkeypatch):
        monkeypatch.setenv("AI_CREDIT_RATE_CHAT", "2")
        sub = _make_subscription(free_questions_used=10, token_balance=3)
        db = _CapturingDB(sub)
        await ai_quota.refund_quota("user-1", db)  # feature defaults to chat
        assert sub.token_balance == 5

    async def test_refund_row_is_read_for_update(self):
        sub = _make_subscription(free_questions_used=10, token_balance=4)
        db = _CapturingDB(sub)
        await ai_quota.refund_quota("user-1", db)
        # Serialized against concurrent consumption like the consume path.
        assert "FOR UPDATE" in str(db.captured_stmt)

    async def test_refund_with_missing_row_is_a_logged_noop(self):
        db = _CapturingDB(None)
        await ai_quota.refund_quota("user-1", db)
        assert db.commit_count == 0

    async def test_refund_swallows_db_errors(self):
        # A refund failure must never mask the response being served.
        class _RaisingDB(_CapturingDB):
            async def execute(self, stmt):
                raise RuntimeError("db down")

        db = _RaisingDB(None)
        await ai_quota.refund_quota("user-1", db)  # does not raise


class TestIsAiFailure:
    """ai_provider.is_ai_failure: the detector the refund callers rely on."""

    def test_marker_prefixed_output_is_a_failure(self):
        from app.services.ai_provider import FALLBACK_MARKER, is_ai_failure

        assert is_ai_failure(FALLBACK_MARKER + '\n{"fallback": true}') is True

    def test_empty_output_is_a_failure(self):
        from app.services.ai_provider import is_ai_failure

        assert is_ai_failure("") is True

    def test_real_model_output_is_not_a_failure(self):
        from app.services.ai_provider import is_ai_failure

        assert is_ai_failure('{"reply": "A strong brew."}') is False

    def test_output_containing_marker_midway_is_not_a_failure(self):
        # Only a leading marker signals degradation — a model echoing the
        # marker inside real content is still a served response.
        from app.services.ai_provider import FALLBACK_MARKER, is_ai_failure

        assert is_ai_failure('{"reply": "about ' + FALLBACK_MARKER + '"}') is False
