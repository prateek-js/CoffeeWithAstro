"""
Tests for PATCH /admin/users/{user_id}/subscription (Task 24).

Follows the same dependency-override/TestClient conventions as
test_subscription.py:
  - app.dependency_overrides for get_current_user / get_db on end-to-end
    TestClient checks
  - a minimal fake AsyncSession double for service-level checks
"""
from __future__ import annotations

from datetime import datetime, timezone
from unittest.mock import MagicMock

from fastapi.testclient import TestClient

from app.auth import UserContext
from app.models.subscription import Subscription


def _make_subscription(*, user_id: str = "user-1", tier: str = "FREE") -> Subscription:
    return Subscription(
        id=f"sub-{user_id}",
        user_id=user_id,
        tier=tier,
        token_balance=0,
        free_questions_used=0,
        started_at=datetime.now(timezone.utc),
        expires_at=None,
    )


class _CapturingDB:
    def __init__(self, subscription_return=None):
        self.added: list = []
        self.committed = False
        self.refreshed: list = []
        self._subscription_return = subscription_return

    async def execute(self, stmt):
        result = MagicMock()
        result.scalar_one_or_none.return_value = self._subscription_return
        return result

    def add(self, obj):
        self.added.append(obj)

    async def commit(self):
        self.committed = True

    async def refresh(self, obj):
        self.refreshed.append(obj)


def _override_user(role: str, user_id: str = "admin-1"):
    def _override():
        return UserContext(user_id=user_id, role=role)

    return _override


def _mock_get_db_factory(db):
    async def _mock_get_db():
        yield db

    return _mock_get_db


class TestAdminUpdateSubscription:
    def _setup(self, db, role: str = "ADMIN", user_id: str = "admin-1"):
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

        response = TestClient(app, raise_server_exceptions=False).patch(
            "/admin/users/user-1/subscription", json={"tier": "PREMIUM"}
        )
        assert response.status_code == 401

    def test_returns_403_for_non_admin_caller(self):
        db = _CapturingDB(subscription_return=_make_subscription())
        app = self._setup(db, role="USER")
        try:
            response = TestClient(app, raise_server_exceptions=False).patch(
                "/admin/users/user-1/subscription", json={"tier": "PREMIUM"}
            )
        finally:
            self._teardown()

        assert response.status_code == 403
        assert db.committed is False

    def test_admin_can_change_existing_subscription_tier(self):
        subscription = _make_subscription(tier="FREE")
        db = _CapturingDB(subscription_return=subscription)
        app = self._setup(db)
        try:
            response = TestClient(app, raise_server_exceptions=False).patch(
                "/admin/users/user-1/subscription", json={"tier": "PREMIUM"}
            )
        finally:
            self._teardown()

        assert response.status_code == 200
        assert response.json()["tier"] == "PREMIUM"
        assert subscription.tier == "PREMIUM"
        assert db.committed is True

    def test_admin_creates_subscription_row_when_none_exists(self):
        db = _CapturingDB(subscription_return=None)
        app = self._setup(db)
        try:
            response = TestClient(app, raise_server_exceptions=False).patch(
                "/admin/users/user-2/subscription", json={"tier": "PREMIUM"}
            )
        finally:
            self._teardown()

        assert response.status_code == 200
        assert response.json()["tier"] == "PREMIUM"
        assert len(db.added) == 1
        assert db.added[0].user_id == "user-2"

    def test_rejects_invalid_tier_value(self):
        db = _CapturingDB(subscription_return=_make_subscription())
        app = self._setup(db)
        try:
            response = TestClient(app, raise_server_exceptions=False).patch(
                "/admin/users/user-1/subscription", json={"tier": "GOLD"}
            )
        finally:
            self._teardown()

        assert response.status_code == 422


# ---------------------------------------------------------------------------
# GET /admin/ai-status (Gemini key integration Step 1.4)
# ---------------------------------------------------------------------------


class TestAdminAiStatus:
    def _setup(self, role: str = "ADMIN"):
        from app.auth import get_current_user
        from app.main import app

        app.dependency_overrides[get_current_user] = _override_user(role)
        return app

    def _teardown(self):
        from app.main import app

        app.dependency_overrides = {}

    def test_returns_401_without_auth(self):
        from unittest.mock import patch

        from app.services import ai_provider
        from fastapi.testclient import TestClient

        from app.main import app

        with patch.object(ai_provider.settings, "GEMINI_API_KEY", ""):
            response = TestClient(app, raise_server_exceptions=False).get("/admin/ai-status")

        assert response.status_code == 401

    def test_returns_403_for_non_admin(self):
        from fastapi.testclient import TestClient

        from app.main import app

        app = self._setup(role="USER")
        try:
            response = TestClient(app, raise_server_exceptions=False).get("/admin/ai-status")
        finally:
            self._teardown()

        assert response.status_code == 403

    def test_reports_key_configured_false_and_no_key_material(self):
        from unittest.mock import patch

        from app.services import ai_provider
        from fastapi.testclient import TestClient

        from app.main import app

        app = self._setup(role="ADMIN")
        try:
            with patch.object(ai_provider.settings, "GEMINI_API_KEY", ""):
                response = TestClient(app, raise_server_exceptions=False).get("/admin/ai-status")
        finally:
            self._teardown()

        assert response.status_code == 200
        body = response.json()
        assert body["key_configured"] is False
        assert body["models"]["free"] == ai_provider.settings.GEMINI_MODEL
        assert body["models"]["premium"] == ai_provider.settings.GEMINI_PREMIUM_MODEL
        assert body["last_failure"] is None
        assert body["per_process"] is True

    def test_reports_true_without_leaking_the_key(self):
        from unittest.mock import patch

        from app.services import ai_provider
        from fastapi.testclient import TestClient

        from app.main import app

        app = self._setup(role="ADMIN")
        try:
            with patch.object(ai_provider.settings, "GEMINI_API_KEY", "AIzaSuperSecretValue123"):
                response = TestClient(app, raise_server_exceptions=False).get("/admin/ai-status")
        finally:
            self._teardown()

        assert response.status_code == 200
        body = response.json()
        assert body["key_configured"] is True
        assert "AIzaSuperSecretValue123" not in response.text

    def test_reflects_a_recorded_failure(self):
        from unittest.mock import patch

        from app.services import ai_provider
        from fastapi.testclient import TestClient

        from app.main import app

        app = self._setup(role="ADMIN")
        try:
            with patch.object(ai_provider.settings, "GEMINI_API_KEY", "test-key"):
                ai_provider._failure_ledger.record_failure("model_not_found", "RuntimeError: 404 not found")
                response = TestClient(app, raise_server_exceptions=False).get("/admin/ai-status")
        finally:
            self._teardown()

        assert response.status_code == 200
        body = response.json()
        assert body["last_failure"]["reason"] == "model_not_found"
        assert "404" in body["last_failure"]["detail"]
        assert body["counts"]["model_not_found"] >= 1
