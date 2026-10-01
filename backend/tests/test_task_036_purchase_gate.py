"""
Tests for TASK-036's SIMULATED_PURCHASES_ENABLED gate
(`app/purchase_gate_config.py` + the guard in
`app/routers/subscription.py`).

The SIMULATED instant-buy endpoints grant real tier/credits with no
payment provider, so they are production-disabled by default; conftest's
autouse fixture opts the whole suite back in so every pre-existing
purchase test exercises its original behavior. THIS file is the flag's
own coverage: it opts OUT (deletes the env) to verify the fail-closed
403 for both endpoints — including that a blocked call credits nothing —
and verifies the env parsing directly.
"""
from __future__ import annotations

from datetime import datetime, timezone
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient

from app.models.subscription import Subscription
from app.purchase_gate_config import simulated_purchases_enabled


def _make_subscription(
    *, user_id: str = "user-1", tier: str = "FREE", token_balance: int = 50
) -> Subscription:
    return Subscription(
        id=f"sub-{user_id}",
        user_id=user_id,
        tier=tier,
        token_balance=token_balance,
        free_questions_used=0,
        started_at=datetime.now(timezone.utc),
        expires_at=None,
    )


class _CapturingDB:
    """Same convention as test_task029/test_task42's capturing stand-in:
    the catalog lookup is the first execute(), the row-locked Subscription
    read the second. A blocked call must reach neither."""

    def __init__(self, subscription_return=None, *, catalog_return=None):
        self.captured_stmts: list = []
        self.commit_count = 0
        self._catalog_return = catalog_return
        self._subscription_return = subscription_return

    async def execute(self, stmt):
        self.captured_stmts.append(stmt)
        result = MagicMock()
        result.scalar_one_or_none.return_value = (
            self._catalog_return
            if len(self.captured_stmts) == 1
            else self._subscription_return
        )
        return result

    async def commit(self):
        self.commit_count += 1


def _install_overrides(app, db) -> None:
    from app.auth import UserContext, get_current_user
    from app.database import get_db

    async def user_override():
        return UserContext(user_id="test-user-id", role="USER")

    async def db_override():
        return db

    app.dependency_overrides[get_current_user] = user_override
    app.dependency_overrides[get_db] = db_override


class TestPurchaseGateConfig:
    def test_unset_means_disabled(self, monkeypatch):
        monkeypatch.delenv("SIMULATED_PURCHASES_ENABLED", raising=False)
        assert simulated_purchases_enabled() is False

    @pytest.mark.parametrize("raw", ["1", "true", "TRUE", "Yes", "on", " on "])
    def test_truthy_values_enable(self, monkeypatch, raw):
        monkeypatch.setenv("SIMULATED_PURCHASES_ENABLED", raw)
        assert simulated_purchases_enabled() is True

    @pytest.mark.parametrize("raw", ["0", "false", "no", "off", "", "  ", "enabled"])
    def test_everything_else_fails_closed(self, monkeypatch, raw):
        monkeypatch.setenv("SIMULATED_PURCHASES_ENABLED", raw)
        assert simulated_purchases_enabled() is False


class TestGateBlocksBothEndpoints:
    def test_purchase_pack_403_when_disabled_and_credits_nothing(self, monkeypatch):
        monkeypatch.delenv("SIMULATED_PURCHASES_ENABLED", raising=False)
        from app.main import app

        db = _CapturingDB(Subscription())  # would "succeed" if reached
        _install_overrides(app, db)
        try:
            response = TestClient(app, raise_server_exceptions=False).post(
                "/subscription/purchase-pack", json={"pack_id": "pack-1000"}
            )
        finally:
            app.dependency_overrides.clear()

        assert response.status_code == 403
        detail = response.json()["detail"]
        assert detail["error"] == "simulated_purchases_disabled"
        assert "/payments/initiate" in detail["message"]
        # The guard runs before ANY lookup — the catalog read never fired.
        assert db.captured_stmts == []

    def test_purchase_plan_403_when_disabled_and_grants_nothing(self, monkeypatch):
        monkeypatch.delenv("SIMULATED_PURCHASES_ENABLED", raising=False)
        from app.main import app

        db = _CapturingDB(Subscription())  # would "succeed" if reached
        _install_overrides(app, db)
        try:
            response = TestClient(app, raise_server_exceptions=False).post(
                "/subscription/purchase-plan", json={"slug": "monthly"}
            )
        finally:
            app.dependency_overrides.clear()

        assert response.status_code == 403
        detail = response.json()["detail"]
        assert detail["error"] == "simulated_purchases_disabled"
        assert db.captured_stmts == []

    def test_enabled_flag_restores_original_behavior(self, monkeypatch):
        """The other half of the contract: with the flag set, an
        authenticated caller gets the original simulated purchase (the
        suite-wide autouse fixture proves this for existing tests; this
        is the explicit both-state check in isolation)."""
        monkeypatch.setenv("SIMULATED_PURCHASES_ENABLED", "1")
        from app.main import app

        plan = MagicMock()
        plan.slug = "monthly"
        plan.credits = None  # DEFAULT_PLAN_CREDITS by cadence
        plan.duration_days = 30
        plan.price_in_rupees = 999

        sub = Subscription(
            id="sub-user-1",
            user_id="user-1",
            tier="FREE",
            token_balance=50,
            free_questions_used=0,
            started_at=datetime.now(timezone.utc),
            expires_at=None,
        )
        db = _CapturingDB(sub, catalog_return=plan)
        _install_overrides(app, db)
        try:
            response = TestClient(app, raise_server_exceptions=False).post(
                "/subscription/purchase-plan", json={"slug": "monthly"}
            )
        finally:
            app.dependency_overrides.clear()

        assert response.status_code == 200
        data = response.json()
        assert data["tier"] == "PREMIUM"
        assert data["simulated"] is True
        # The real service mutated the row-locked subscription and committed.
        assert sub.tier == "PREMIUM"
        assert db.commit_count == 1
