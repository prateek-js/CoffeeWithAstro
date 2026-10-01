"""
Tests for TASK-035: app.services.transit_timeline_service, the new
"transit_timeline" kind registered in app.services.payment_service, and
app.routers.transit_timeline (access check + admin config).

Deliberate clone of test_task_013_three_d_chart.py's structure, following
conftest.py's shared fixture conventions (FakeDB, CapturingFakeDB).
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest

from app.models.kundli import Kundli
from app.models.payment import Payment
from app.models.subscription import Subscription
from app.models.transit_timeline_access import TransitTimelineAccess
from app.models.transit_timeline_config import TransitTimelineConfig
from app.services import payment_service, transit_timeline_service
from tests.conftest import CapturingFakeDB, FakeDB


def _make_config(
    *, price_in_rupees: int = 299, duration_days: int = 180
) -> TransitTimelineConfig:
    return TransitTimelineConfig(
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
) -> TransitTimelineAccess:
    return TransitTimelineAccess(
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
    amount_in_rupees: int = 299,
    resolves_at: datetime | None = None,
    simulated_outcome: str = "succeed",
) -> Payment:
    return Payment(
        id=payment_id,
        user_id=user_id,
        kind="transit_timeline",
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
# transit_timeline_service.get_config
# ---------------------------------------------------------------------------

class TestGetConfig:
    @pytest.mark.asyncio
    async def test_returns_existing_row(self):
        config = _make_config(price_in_rupees=399, duration_days=90)
        db = FakeDB([config])

        result = await transit_timeline_service.get_config(db)

        assert result is config
        assert result.price_in_rupees == 399

    @pytest.mark.asyncio
    async def test_missing_row_returns_in_memory_default(self):
        db = FakeDB([None])

        result = await transit_timeline_service.get_config(db)

        assert result.price_in_rupees == transit_timeline_service.DEFAULT_PRICE_IN_RUPEES
        assert result.duration_days == transit_timeline_service.DEFAULT_DURATION_DAYS


# ---------------------------------------------------------------------------
# transit_timeline_service.has_access
# ---------------------------------------------------------------------------

class TestHasAccess:
    # NOTE on FakeDB scripts: `get_subscription_tier` runs TWO queries
    # before any access-row lookup — the users-role lookup added by
    # ba87ac6 (whose FakeResult lacks fetchone, so get_user_role swallows
    # it and returns None = non-admin) and the Subscription row itself.
    # Every script here therefore leads with None (the role query) before
    # the subscription/access values — unlike the stale one-query-shorter
    # scripts in test_task_013_three_d_chart.py.

    @pytest.mark.asyncio
    async def test_premium_tier_grants_access_without_grant_row(self):
        subscription = _make_subscription(tier="PREMIUM")
        # Sequence: role lookup, subscription (tier check short-circuits).
        db = FakeDB([None, subscription])

        result = await transit_timeline_service.has_access(db, "user-1", "k-1")

        assert result is True

    @pytest.mark.asyncio
    async def test_active_unexpired_grant_grants_access(self):
        subscription = _make_subscription(tier="FREE")
        access = _make_access(expires_at=datetime.now(timezone.utc) + timedelta(days=10))
        # Sequence: role lookup, subscription, access row.
        db = FakeDB([None, subscription, access])

        result = await transit_timeline_service.has_access(db, "user-1", "k-1")

        assert result is True

    @pytest.mark.asyncio
    async def test_expired_grant_denies_access(self):
        subscription = _make_subscription(tier="FREE")
        access = _make_access(expires_at=datetime.now(timezone.utc) - timedelta(days=1))
        db = FakeDB([None, subscription, access])

        result = await transit_timeline_service.has_access(db, "user-1", "k-1")

        assert result is False

    @pytest.mark.asyncio
    async def test_inactive_grant_denies_access(self):
        subscription = _make_subscription(tier="FREE")
        access = _make_access(
            expires_at=datetime.now(timezone.utc) + timedelta(days=10), active=False
        )
        db = FakeDB([None, subscription, access])

        result = await transit_timeline_service.has_access(db, "user-1", "k-1")

        assert result is False

    @pytest.mark.asyncio
    async def test_no_grant_row_denies_access(self):
        subscription = _make_subscription(tier="FREE")
        db = FakeDB([None, subscription, None])

        result = await transit_timeline_service.has_access(db, "user-1", "k-1")

        assert result is False


# ---------------------------------------------------------------------------
# transit_timeline_service.get_access_status
# ---------------------------------------------------------------------------

class TestGetAccessStatus:
    @pytest.mark.asyncio
    async def test_premium_user_reports_is_premium_without_grant_expiry(self):
        subscription = _make_subscription(tier="PREMIUM")
        # Sequence: role lookup, subscription, access row (get_access_status
        # does NOT short-circuit on premium — it still reads the grant row
        # to report its expires_at).
        db = FakeDB([None, subscription, None])

        status = await transit_timeline_service.get_access_status(db, "user-1", "k-1")

        assert status.has_access is True
        assert status.is_premium is True
        assert status.expires_at is None

    @pytest.mark.asyncio
    async def test_free_user_with_active_grant_reports_expiry(self):
        subscription = _make_subscription(tier="FREE")
        expiry = datetime.now(timezone.utc) + timedelta(days=10)
        access = _make_access(expires_at=expiry)
        # Sequence: role lookup, subscription, access row.
        db = FakeDB([None, subscription, access])

        status = await transit_timeline_service.get_access_status(db, "user-1", "k-1")

        assert status.has_access is True
        assert status.is_premium is False
        assert status.expires_at is not None
        assert abs((status.expires_at - expiry).total_seconds()) < 1

    @pytest.mark.asyncio
    async def test_free_user_with_expired_grant_reports_no_expiry(self):
        subscription = _make_subscription(tier="FREE")
        access = _make_access(expires_at=datetime.now(timezone.utc) - timedelta(days=1))
        db = FakeDB([None, subscription, access])

        status = await transit_timeline_service.get_access_status(db, "user-1", "k-1")

        assert status.has_access is False
        assert status.is_premium is False
        assert status.expires_at is None


# ---------------------------------------------------------------------------
# transit_timeline_service.grant_access
# ---------------------------------------------------------------------------

class TestGrantAccess:
    @pytest.mark.asyncio
    async def test_no_existing_row_creates_new_grant(self):
        db = CapturingFakeDB([None])

        result = await transit_timeline_service.grant_access(db, "user-1", "k-1", 180)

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

        result = await transit_timeline_service.grant_access(db, "user-1", "k-1", 180)

        assert len(db.added) == 0
        expected = future_expiry + timedelta(days=180)
        assert abs((result.expires_at - expected).total_seconds()) < 5
        assert result.active is True

    @pytest.mark.asyncio
    async def test_existing_lapsed_grant_resets_from_now(self):
        past_expiry = datetime.now(timezone.utc) - timedelta(days=5)
        access = _make_access(expires_at=past_expiry, active=False)
        db = CapturingFakeDB([access])

        result = await transit_timeline_service.grant_access(db, "user-1", "k-1", 180)

        expected = datetime.now(timezone.utc) + timedelta(days=180)
        assert abs((result.expires_at - expected).total_seconds()) < 5
        assert result.active is True


# ---------------------------------------------------------------------------
# payment_service KIND_HANDLERS["transit_timeline"]
# ---------------------------------------------------------------------------

class TestTransitTimelinePaymentKind:
    @pytest.mark.asyncio
    async def test_validate_and_price_unknown_kundli_raises(self):
        db = FakeDB([None])  # kundli lookup misses

        with pytest.raises(payment_service.UnknownReferenceError):
            await payment_service.initiate_payment(
                db,
                user_id="user-1",
                kind="transit_timeline",
                reference_id="not-a-kundli",
                simulate_outcome="succeed",
            )

    @pytest.mark.asyncio
    async def test_validate_and_price_computes_from_config(self):
        kundli = _make_kundli()
        config = _make_config(price_in_rupees=399, duration_days=90)
        # Sequence: kundli lookup, config lookup (validate_and_price),
        # in-flight-PENDING lookup (dedup).
        db = FakeDB([kundli, config, None])

        payment = await payment_service.initiate_payment(
            db,
            user_id="user-1",
            kind="transit_timeline",
            reference_id="k-1",
            simulate_outcome="succeed",
        )

        assert payment.amount_in_rupees == 399
        assert payment.status == payment_service.STATUS_PENDING

    @pytest.mark.asyncio
    async def test_apply_effect_grants_access_exactly_once(self):
        config = _make_config(price_in_rupees=299, duration_days=180)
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
