"""
Tests for POST /subscription/purchase-plan (TASK-029) — mobile's simulated
instant-buy path for subscription plans, mirroring
test_task42_quota_config_and_packs.py's `TestPurchasePackEndpoint` for the
pack equivalent.

DB mocking follows the same `_CapturingDB` convention: the plan lookup is
the first `execute()` call, the row-locked Subscription read is the
second.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.models.subscription import Subscription

pytestmark = pytest.mark.asyncio

_NO_PLAN = object()


def _parse_iso(value: str) -> datetime:
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def _make_subscription(
    *,
    user_id: str = "user-1",
    tier: str = "FREE",
    token_balance: int = 0,
    free_questions_used: int = 0,
    expires_at=None,
) -> Subscription:
    return Subscription(
        id=f"sub-{user_id}",
        user_id=user_id,
        tier=tier,
        token_balance=token_balance,
        free_questions_used=free_questions_used,
        started_at=datetime.now(timezone.utc),
        expires_at=expires_at,
    )


class _CapturingDB:
    def __init__(self, subscription_return=None, *, plan_return=_NO_PLAN):
        self.commit_count = 0
        self.captured_stmts = []
        self._plan_return = plan_return
        self._subscription_return = subscription_return

    async def execute(self, stmt):
        self.captured_stmts.append(stmt)
        result = MagicMock()
        if len(self.captured_stmts) == 1 and self._plan_return is not _NO_PLAN:
            result.scalar_one_or_none.return_value = self._plan_return
        else:
            result.scalar_one_or_none.return_value = self._subscription_return
        return result

    async def commit(self):
        self.commit_count += 1


def _make_plan(slug: str, *, cadence: str = "MONTHLY", duration_days: int = 30, price_in_rupees: int = 999):
    """A minimal DB-row stand-in for the subscription-plan lookup."""
    plan = MagicMock()
    plan.slug = slug
    plan.cadence = cadence
    plan.duration_days = duration_days
    plan.price_in_rupees = price_in_rupees
    plan.credits = None  # falls back to DEFAULT_PLAN_CREDITS by cadence
    return plan


def _install_overrides(app, subscription, *, plan_return=_NO_PLAN):
    from app.auth import UserContext, get_current_user
    from app.database import get_db

    async def user_override():
        return UserContext(user_id="test-user-id", role="USER")

    async def db_override():
        return _CapturingDB(subscription, plan_return=plan_return)

    app.dependency_overrides[get_current_user] = user_override
    app.dependency_overrides[get_db] = db_override


def _clear_overrides():
    from app.main import app

    app.dependency_overrides.clear()


class TestPurchasePlanEndpoint:
    def test_purchase_success_promotes_to_premium_and_credits_plan_amount(self):
        from app.main import app

        sub = _make_subscription(tier="FREE", token_balance=50)
        _install_overrides(app, sub, plan_return=_make_plan("monthly", cadence="MONTHLY"))
        try:
            response = TestClient(app).post(
                "/subscription/purchase-plan", json={"slug": "monthly"}
            )
        finally:
            _clear_overrides()

        assert response.status_code == 200
        data = response.json()
        assert data["slug"] == "monthly"
        assert data["tier"] == "PREMIUM"
        assert data["credits_added"] == 100  # DEFAULT_PLAN_CREDITS["MONTHLY"]
        assert data["new_token_balance"] == 150
        assert data["simulated"] is True
        assert data["expires_at"] is not None
        assert sub.tier == "PREMIUM"

    def test_yearly_plan_credits_1500(self):
        from app.main import app

        sub = _make_subscription(tier="FREE", token_balance=0)
        _install_overrides(
            app, sub, plan_return=_make_plan("yearly", cadence="YEARLY", duration_days=365)
        )
        try:
            response = TestClient(app).post(
                "/subscription/purchase-plan", json={"slug": "yearly"}
            )
        finally:
            _clear_overrides()

        assert response.status_code == 200
        assert response.json()["new_token_balance"] == 1500

    def test_expiry_extends_from_now_when_no_existing_expiry(self):
        from app.main import app

        sub = _make_subscription(tier="FREE", expires_at=None)
        _install_overrides(
            app, sub, plan_return=_make_plan("monthly", duration_days=30)
        )
        try:
            response = TestClient(app).post(
                "/subscription/purchase-plan", json={"slug": "monthly"}
            )
        finally:
            _clear_overrides()

        assert response.status_code == 200
        expires_at = _parse_iso(response.json()["expires_at"])
        now = datetime.now(timezone.utc)
        assert now + timedelta(days=29) < expires_at < now + timedelta(days=31)

    def test_expiry_stacks_on_top_of_existing_future_expiry(self):
        from app.main import app

        existing_expiry = datetime.now(timezone.utc) + timedelta(days=10)
        sub = _make_subscription(tier="PREMIUM", expires_at=existing_expiry)
        _install_overrides(
            app, sub, plan_return=_make_plan("monthly", duration_days=30)
        )
        try:
            response = TestClient(app).post(
                "/subscription/purchase-plan", json={"slug": "monthly"}
            )
        finally:
            _clear_overrides()

        assert response.status_code == 200
        expires_at = _parse_iso(response.json()["expires_at"])
        expected = existing_expiry + timedelta(days=30)
        assert abs((expires_at - expected).total_seconds()) < 5

    def test_expired_past_expiry_is_not_stacked(self):
        from app.main import app

        past_expiry = datetime.now(timezone.utc) - timedelta(days=5)
        sub = _make_subscription(tier="FREE", expires_at=past_expiry)
        _install_overrides(
            app, sub, plan_return=_make_plan("monthly", duration_days=30)
        )
        try:
            response = TestClient(app).post(
                "/subscription/purchase-plan", json={"slug": "monthly"}
            )
        finally:
            _clear_overrides()

        assert response.status_code == 200
        expires_at = _parse_iso(response.json()["expires_at"])
        now = datetime.now(timezone.utc)
        assert now + timedelta(days=29) < expires_at < now + timedelta(days=31)

    def test_unknown_plan_rejected_422_no_crediting(self):
        from app.main import app

        sub = _make_subscription(tier="FREE", token_balance=50)
        _install_overrides(app, sub, plan_return=None)  # lookup miss
        try:
            response = TestClient(app).post(
                "/subscription/purchase-plan", json={"slug": "nonexistent"}
            )
        finally:
            _clear_overrides()

        assert response.status_code == 422
        assert response.json()["detail"]["error"] == "unknown_plan"
        assert sub.token_balance == 50  # untouched
        assert sub.tier == "FREE"  # untouched

    def test_row_is_read_locked_for_update(self):
        from app.auth import UserContext
        from app.routers.subscription import PurchasePlanRequest, purchase_plan

        sub = _make_subscription(tier="FREE", token_balance=0)
        captured = _CapturingDB(sub, plan_return=_make_plan("monthly"))

        async def run():
            await purchase_plan(
                PurchasePlanRequest(slug="monthly"),
                UserContext(user_id="user-1", role="USER"),
                captured,
            )

        import asyncio

        asyncio.run(run())

        assert len(captured.captured_stmts) == 2
        compiled = str(captured.captured_stmts[1])
        assert "FOR UPDATE" in compiled.upper()
        assert sub.tier == "PREMIUM"

    def test_missing_subscription_row_fails_closed_402(self):
        from app.main import app

        _install_overrides(app, None, plan_return=_make_plan("monthly"))
        try:
            response = TestClient(app).post(
                "/subscription/purchase-plan", json={"slug": "monthly"}
            )
        finally:
            _clear_overrides()
        assert response.status_code == 402
        assert response.json()["detail"]["error"] == "subscription_missing"

    def test_purchase_requires_auth(self):
        from app.auth import get_current_user
        from app.main import app

        async def deny():
            raise HTTPException(status_code=401, detail="unauthorized")

        app.dependency_overrides[get_current_user] = deny
        try:
            response = TestClient(app).post(
                "/subscription/purchase-plan", json={"slug": "monthly"}
            )
        finally:
            _clear_overrides()
        assert response.status_code == 401
