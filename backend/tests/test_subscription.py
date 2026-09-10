"""
Tests for GET /subscription/me (Task 20): app.services.subscription_service
and the router endpoint.

Follows the same DB/auth mocking conventions as test_rules.py /
test_evaluator.py:
  - app.dependency_overrides for get_current_user / get_db on end-to-end
    TestClient checks
  - a minimal fake AsyncSession double for service-level checks
"""
from __future__ import annotations

from datetime import datetime, timezone
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient

from app.ai_quota_config import get_free_questions_limit
from app.auth import UserContext
from app.models.subscription import Subscription
from app.services import subscription_service


def _make_subscription(
    *, user_id: str = "user-1", tier: str = "FREE", token_balance: int = 0, free_questions_used: int = 0
) -> Subscription:
    return Subscription(
        id=f"sub-{user_id}",
        user_id=user_id,
        tier=tier,
        token_balance=token_balance,
        free_questions_used=free_questions_used,
        started_at=datetime.now(timezone.utc),
        expires_at=None,
    )


class _CapturingDB:
    def __init__(self, subscription_return=None):
        self.captured_stmt = None
        self._subscription_return = subscription_return

    async def execute(self, stmt):
        self.captured_stmt = stmt
        result = MagicMock()
        result.scalar_one_or_none.return_value = self._subscription_return
        return result


# ---------------------------------------------------------------------------
# subscription_service
# ---------------------------------------------------------------------------

class TestGetSubscriptionTier:
    @pytest.mark.asyncio
    async def test_returns_existing_subscription_tier(self):
        db = _CapturingDB(subscription_return=_make_subscription(tier="PREMIUM"))
        tier = await subscription_service.get_subscription_tier(db, "user-1")
        assert tier == "PREMIUM"

    @pytest.mark.asyncio
    async def test_defaults_to_free_when_no_row_exists(self):
        db = _CapturingDB(subscription_return=None)
        tier = await subscription_service.get_subscription_tier(db, "user-1")
        assert tier == subscription_service.FREE_TIER


# ---------------------------------------------------------------------------
# GET /subscription/me
# ---------------------------------------------------------------------------

def _override_user(role: str, user_id: str = "user-1"):
    def _override():
        return UserContext(user_id=user_id, role=role)

    return _override


def _mock_get_db_factory(db):
    async def _mock_get_db():
        yield db

    return _mock_get_db


class TestSubscriptionMeEndpoint:
    def _setup(self, db, role="USER", user_id="user-1"):
        from app.auth import get_current_user
        from app.database import get_db
        from app.main import app

        app.dependency_overrides[get_current_user] = _override_user(role, user_id=user_id)
        app.dependency_overrides[get_db] = _mock_get_db_factory(db)
        return app

    def _teardown(self):
        from app.main import app

        app.dependency_overrides = {}

    def test_returns_401_with_no_authorization_header(self):
        from app.main import app

        response = TestClient(app, raise_server_exceptions=False).get("/subscription/me")
        assert response.status_code == 401

    def test_returns_existing_subscription_fields(self):
        db = _CapturingDB(
            subscription_return=_make_subscription(
                tier="PREMIUM", token_balance=42, free_questions_used=3
            )
        )
        app = self._setup(db)
        try:
            response = TestClient(app, raise_server_exceptions=False).get("/subscription/me")
        finally:
            self._teardown()

        assert response.status_code == 200
        body = response.json()
        assert body == {
            "tier": "PREMIUM",
            "tokenBalance": 42,
            "freeQuestionsUsed": 3,
            "freeQuestionsLimit": get_free_questions_limit(),
        }

    def test_defaults_to_free_zero_usage_when_no_subscription_row_exists(self):
        db = _CapturingDB(subscription_return=None)
        app = self._setup(db)
        try:
            response = TestClient(app, raise_server_exceptions=False).get("/subscription/me")
        finally:
            self._teardown()

        assert response.status_code == 200
        body = response.json()
        assert body == {
            "tier": "FREE",
            "tokenBalance": 0,
            "freeQuestionsUsed": 0,
            "freeQuestionsLimit": get_free_questions_limit(),
        }

    def test_free_questions_limit_reflects_env_override(self, monkeypatch):
        # The limit is read dynamically from AI_FREE_QUESTIONS_LIMIT (not a
        # hardcoded 10) so clients render the counter from the authoritative
        # backend allowance.
        monkeypatch.setenv("AI_FREE_QUESTIONS_LIMIT", "7")
        db = _CapturingDB(subscription_return=None)
        app = self._setup(db)
        try:
            response = TestClient(app, raise_server_exceptions=False).get("/subscription/me")
        finally:
            self._teardown()

        assert response.status_code == 200
        assert response.json()["freeQuestionsLimit"] == 7
