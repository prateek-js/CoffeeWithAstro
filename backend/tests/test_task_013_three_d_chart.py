"""
Tests for TASK-013: app.services.three_d_chart_service and the new
"three_d_chart" kind registered in app.services.payment_service.

Follows conftest.py's shared fixture conventions (FakeDB, CapturingFakeDB).
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest

from app.models.kundli import Kundli
from app.models.payment import Payment
from app.models.subscription import Subscription
from app.models.three_d_chart_access import ThreeDChartAccess
from app.models.three_d_chart_config import ThreeDChartConfig
from app.services import payment_service, three_d_chart_service
from tests.conftest import CapturingFakeDB, FakeDB


def _make_config(
    *, price_in_rupees: int = 499, duration_days: int = 180
) -> ThreeDChartConfig:
    return ThreeDChartConfig(
        id="singleton",
        price_in_rupees=price_in_rupees,
        duration_days=duration_days,
        updated_at=datetime.now(timezone.utc),
    )


def _make_kundli(*, kundli_id: str = "k-1", user_id: str = "user-1") -> Kundli:
    return Kundli(
        id=kundli_id,
        user_id=user_id,
        name="Test Kundli",
        date_of_birth=datetime(1990, 1, 1, tzinfo=timezone.utc),
        time_of_birth="12:00",
        place_of_birth="Delhi",
        created_at=datetime.now(timezone.utc),
        updated_at=datetime.now(timezone.utc),
    )


def _make_access(
    *,
    access_id: str = "access-1",
    user_id: str = "user-1",
    kundli_id: str = "k-1",
    expires_at: datetime | None = None,
    active: bool = True,
) -> ThreeDChartAccess:
    return ThreeDChartAccess(
        id=access_id,
        user_id=user_id,
        kundli_id=kundli_id,
        purchased_at=datetime.now(timezone.utc),
        expires_at=expires_at or (datetime.now(timezone.utc) + timedelta(days=180)),
        active=active,
    )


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


def _make_payment(
    *,
    payment_id: str = "pay-1",
    user_id: str = "user-1",
    reference_id: str = "k-1",
    amount_in_rupees: int = 499,
    resolves_at: datetime | None = None,
    simulated_outcome: str = "succeed",
) -> Payment:
    return Payment(
        id=payment_id,
        user_id=user_id,
        kind="three_d_chart",
        reference_id=reference_id,
        amount_in_rupees=amount_in_rupees,
        status="PENDING",
        provider="simulated",
        simulated_outcome=simulated_outcome,
        resolves_at=resolves_at or (datetime.now(timezone.utc) + timedelta(minutes=5)),
        created_at=datetime.now(timezone.utc),
        completed_at=None,
    )


# ---------------------------------------------------------------------------
# three_d_chart_service.get_config
# ---------------------------------------------------------------------------

class TestGetConfig:
    @pytest.mark.asyncio
    async def test_returns_existing_row(self):
        config = _make_config(price_in_rupees=599, duration_days=90)
        db = FakeDB([config])

        result = await three_d_chart_service.get_config(db)

        assert result is config
        assert result.price_in_rupees == 599

    @pytest.mark.asyncio
    async def test_missing_row_returns_in_memory_default(self):
        db = FakeDB([None])

        result = await three_d_chart_service.get_config(db)

        assert result.price_in_rupees == three_d_chart_service.DEFAULT_PRICE_IN_RUPEES
        assert result.duration_days == three_d_chart_service.DEFAULT_DURATION_DAYS


# ---------------------------------------------------------------------------
# three_d_chart_service.has_access
# ---------------------------------------------------------------------------

class TestHasAccess:
    @pytest.mark.asyncio
    async def test_premium_tier_grants_access_without_grant_row(self):
        subscription = _make_subscription(tier="PREMIUM")
        # Sequence: users-role lookup (get_user_role swallows the
        # FakeResult lacking fetchone → non-admin), subscription.
        db = FakeDB([None, subscription])

        result = await three_d_chart_service.has_access(db, "user-1", "k-1")

        assert result is True

    @pytest.mark.asyncio
    async def test_active_unexpired_grant_grants_access(self):
        subscription = _make_subscription(tier="FREE")
        access = _make_access(expires_at=datetime.now(timezone.utc) + timedelta(days=10))
        # Sequence: role lookup, subscription, access row.
        db = FakeDB([None, subscription, access])

        result = await three_d_chart_service.has_access(db, "user-1", "k-1")

        assert result is True

    @pytest.mark.asyncio
    async def test_expired_grant_denies_access(self):
        subscription = _make_subscription(tier="FREE")
        access = _make_access(expires_at=datetime.now(timezone.utc) - timedelta(days=1))
        # Sequence: role lookup, subscription, access row.
        db = FakeDB([None, subscription, access])

        result = await three_d_chart_service.has_access(db, "user-1", "k-1")

        assert result is False

    @pytest.mark.asyncio
    async def test_inactive_grant_denies_access(self):
        subscription = _make_subscription(tier="FREE")
        access = _make_access(
            expires_at=datetime.now(timezone.utc) + timedelta(days=10), active=False
        )
        # Sequence: role lookup, subscription, access row.
        db = FakeDB([None, subscription, access])

        result = await three_d_chart_service.has_access(db, "user-1", "k-1")

        assert result is False

    @pytest.mark.asyncio
    async def test_no_grant_row_denies_access(self):
        subscription = _make_subscription(tier="FREE")
        # Sequence: role lookup, subscription, access row.
        db = FakeDB([None, subscription, None])

        result = await three_d_chart_service.has_access(db, "user-1", "k-1")

        assert result is False


# ---------------------------------------------------------------------------
# three_d_chart_service.grant_access
# ---------------------------------------------------------------------------

class TestGrantAccess:
    @pytest.mark.asyncio
    async def test_no_existing_row_creates_new_grant(self):
        db = CapturingFakeDB([None])

        result = await three_d_chart_service.grant_access(db, "user-1", "k-1", 180)

        assert len(db.added) == 1
        assert db.added[0] is result
        assert result.user_id == "user-1"
        assert result.kundli_id == "k-1"
        assert result.active is True
        expected = datetime.now(timezone.utc) + timedelta(days=180)
        assert abs((result.expires_at - expected).total_seconds()) < 5

    @pytest.mark.asyncio
    async def test_existing_future_grant_extends_from_current_expiry(self):
        future_expiry = datetime.now(timezone.utc) + timedelta(days=30)
        access = _make_access(expires_at=future_expiry)
        db = CapturingFakeDB([access])

        result = await three_d_chart_service.grant_access(db, "user-1", "k-1", 180)

        assert len(db.added) == 0
        expected = future_expiry + timedelta(days=180)
        assert abs((result.expires_at - expected).total_seconds()) < 5
        assert result.active is True

    @pytest.mark.asyncio
    async def test_existing_lapsed_grant_resets_from_now(self):
        past_expiry = datetime.now(timezone.utc) - timedelta(days=5)
        access = _make_access(expires_at=past_expiry, active=False)
        db = CapturingFakeDB([access])

        result = await three_d_chart_service.grant_access(db, "user-1", "k-1", 180)

        expected = datetime.now(timezone.utc) + timedelta(days=180)
        assert abs((result.expires_at - expected).total_seconds()) < 5
        assert result.active is True


# ---------------------------------------------------------------------------
# payment_service KIND_HANDLERS["three_d_chart"]
# ---------------------------------------------------------------------------

class TestThreeDChartPaymentKind:
    @pytest.mark.asyncio
    async def test_validate_and_price_unknown_kundli_raises(self):
        db = FakeDB([None])  # kundli lookup misses

        with pytest.raises(payment_service.UnknownReferenceError):
            await payment_service.initiate_payment(
                db,
                user_id="user-1",
                kind="three_d_chart",
                reference_id="not-a-kundli",
                simulate_outcome="succeed",
            )

    @pytest.mark.asyncio
    async def test_validate_and_price_computes_from_config(self):
        kundli = _make_kundli()
        config = _make_config(price_in_rupees=599, duration_days=90)
        # Sequence: kundli lookup, config lookup (validate_and_price),
        # in-flight-PENDING lookup (dedup).
        db = FakeDB([kundli, config, None])

        payment = await payment_service.initiate_payment(
            db,
            user_id="user-1",
            kind="three_d_chart",
            reference_id="k-1",
            simulate_outcome="succeed",
        )

        assert payment.amount_in_rupees == 599
        assert payment.status == payment_service.STATUS_PENDING

    @pytest.mark.asyncio
    async def test_foreign_kundli_rejected_with_ownership_error(self):
        """2026-10 review fix (Critical #1): the payer must own the kundli —
        a caller initiating against someone else's kundli gets
        PaymentOwnershipError (403), not a PENDING payment granting access
        to it."""
        kundli = _make_kundli(user_id="someone-else")
        db = FakeDB([kundli])  # kundli exists but belongs to another user

        with pytest.raises(payment_service.PaymentOwnershipError):
            await payment_service.initiate_payment(
                db,
                user_id="user-1",
                kind="three_d_chart",
                reference_id="k-1",
                simulate_outcome="succeed",
            )

    @pytest.mark.asyncio
    async def test_apply_effect_grants_access_exactly_once(self):
        config = _make_config(price_in_rupees=499, duration_days=180)
        payment = _make_payment(
            resolves_at=datetime.now(timezone.utc) - timedelta(seconds=1),
        )
        # Sequence: config lookup (apply_effect), access-row lookup
        # (grant_access, for_update).
        db = CapturingFakeDB([config, None])

        resolved = await payment_service.resolve_if_due(db, payment)

        assert resolved.status == payment_service.STATUS_SUCCEEDED
        assert len(db.added) == 1
        new_access = db.added[0]
        assert new_access.user_id == "user-1"
        assert new_access.kundli_id == "k-1"
        expected = datetime.now(timezone.utc) + timedelta(days=180)
        assert abs((new_access.expires_at - expected).total_seconds()) < 5

        # A second resolution attempt on an already-SUCCEEDED payment must
        # not re-apply the effect (no further access rows added).
        again = await payment_service.resolve_if_due(db, resolved)
        assert again.status == payment_service.STATUS_SUCCEEDED
        assert len(db.added) == 1
