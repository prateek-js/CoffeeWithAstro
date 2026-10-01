"""
Tests for Task D — admin-configurable subscription plans + universal
discount codes: app.services.discount_service, app.services.
subscription_plan_service, and payment_service's subscription_plan kind
(pricing, renewal extend-vs-reset, new-Subscription creation, exactly-once
discount redemption).

Router endpoints are covered in test_task_d_routers.py; the endpoint-level
422 paths shared with Task C live in test_payments.py.

Follows conftest.py's shared fixture conventions (FakeDB,
CapturingFakeDB, override_app_with_db, make_test_client).
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest

from app.models.discount_code import DiscountCode
from app.models.subscription import Subscription
from app.models.subscription_plan import SubscriptionPlan
from app.services import discount_service, payment_service, subscription_plan_service
from tests.conftest import FakeDB, CapturingFakeDB


def _make_plan(
    *,
    plan_id: str = "plan-1",
    slug: str = "monthly",
    name: str = "Monthly",
    cadence: str = "MONTHLY",
    duration_days: int = 30,
    price_in_rupees: int = 499,
    active: bool = True,
) -> SubscriptionPlan:
    return SubscriptionPlan(
        id=plan_id,
        slug=slug,
        name=name,
        cadence=cadence,
        duration_days=duration_days,
        price_in_rupees=price_in_rupees,
        active=active,
        created_at=datetime.now(timezone.utc),
        updated_at=datetime.now(timezone.utc),
    )


def _make_discount(
    *,
    code_id: str = "disc-1",
    code: str = "ASTRO10",
    discount_type: str = "PERCENT",
    discount_value: int = 10,
    max_redemptions: int | None = 5,
    redeemed_count: int = 0,
    active: bool = True,
    expires_at: datetime | None = None,
) -> DiscountCode:
    return DiscountCode(
        id=code_id,
        code=code,
        discount_type=discount_type,
        discount_value=discount_value,
        max_redemptions=max_redemptions,
        redeemed_count=redeemed_count,
        active=active,
        expires_at=expires_at,
        created_at=datetime.now(timezone.utc),
        updated_at=datetime.now(timezone.utc),
    )


def _make_subscription(
    *,
    user_id: str = "test-user-id",
    tier: str = "FREE",
    expires_at: datetime | None = None,
) -> Subscription:
    return Subscription(
        id=f"sub-{user_id}",
        user_id=user_id,
        tier=tier,
        token_balance=0,
        free_questions_used=0,
        started_at=datetime.now(timezone.utc),
        expires_at=expires_at,
    )


def _due_payment(**overrides) -> object:
    from app.models.payment import Payment

    params = dict(
        payment_id="pay-1",
        user_id="test-user-id",
        kind="subscription_plan",
        reference_id="monthly",
        amount_in_rupees=499,
        status=payment_service.STATUS_PENDING,
        provider="simulated",
        simulated_outcome="succeed",
        resolves_at=datetime.now(timezone.utc) - timedelta(seconds=1),
        created_at=datetime.now(timezone.utc),
        completed_at=None,
        discount_code_id=None,
    )
    params.update(overrides)
    return Payment(id=params.pop("payment_id"), **params)


# ---------------------------------------------------------------------------
# discount_service.normalize_code
# ---------------------------------------------------------------------------

class TestNormalizeCode:
    @pytest.mark.parametrize(
        "raw,expected",
        [
            ("astro10", "ASTRO10"),
            ("  Astro10  ", "ASTRO10"),
            ("ALREADY-UPPER", "ALREADY-UPPER"),
        ],
    )
    def test_strips_and_uppercases(self, raw, expected):
        assert discount_service.normalize_code(raw) == expected


# ---------------------------------------------------------------------------
# discount_service.validate_discount_code
# ---------------------------------------------------------------------------

class TestValidateDiscountCode:
    @pytest.mark.asyncio
    async def test_happy_path_returns_the_code(self):
        discount = _make_discount()
        db = FakeDB([discount])

        result = await discount_service.validate_discount_code(db, "astro10")

        assert result is discount

    @pytest.mark.asyncio
    async def test_unknown_code_rejected_as_not_found(self):
        db = FakeDB([None])

        with pytest.raises(discount_service.InvalidDiscountCodeError) as exc_info:
            await discount_service.validate_discount_code(db, "NOPE")

        assert exc_info.value.reason == "not_found"
        assert exc_info.value.code == "NOPE"

    @pytest.mark.asyncio
    async def test_inactive_code_rejected(self):
        discount = _make_discount(active=False)
        db = FakeDB([discount])

        with pytest.raises(discount_service.InvalidDiscountCodeError) as exc_info:
            await discount_service.validate_discount_code(db, "ASTRO10")

        assert exc_info.value.reason == "inactive"

    @pytest.mark.asyncio
    async def test_expired_code_rejected(self):
        discount = _make_discount(
            expires_at=datetime.now(timezone.utc) - timedelta(days=1)
        )
        db = FakeDB([discount])

        with pytest.raises(discount_service.InvalidDiscountCodeError) as exc_info:
            await discount_service.validate_discount_code(db, "ASTRO10")

        assert exc_info.value.reason == "expired"

    @pytest.mark.asyncio
    async def test_not_yet_expired_code_accepted(self):
        discount = _make_discount(
            expires_at=datetime.now(timezone.utc) + timedelta(days=1)
        )
        db = FakeDB([discount])

        assert await discount_service.validate_discount_code(db, "ASTRO10") is discount

    @pytest.mark.asyncio
    async def test_exhausted_code_rejected(self):
        discount = _make_discount(max_redemptions=5, redeemed_count=5)
        db = FakeDB([discount])

        with pytest.raises(discount_service.InvalidDiscountCodeError) as exc_info:
            await discount_service.validate_discount_code(db, "ASTRO10")

        assert exc_info.value.reason == "exhausted"

    @pytest.mark.asyncio
    async def test_under_cap_code_accepted(self):
        discount = _make_discount(max_redemptions=5, redeemed_count=4)
        db = FakeDB([discount])

        assert await discount_service.validate_discount_code(db, "ASTRO10") is discount

    @pytest.mark.asyncio
    async def test_no_cap_never_exhausted(self):
        discount = _make_discount(max_redemptions=None, redeemed_count=10_000)
        db = FakeDB([discount])

        assert await discount_service.validate_discount_code(db, "ASTRO10") is discount


# ---------------------------------------------------------------------------
# discount_service.apply_discount
# ---------------------------------------------------------------------------

class TestApplyDiscount:
    def test_percent_reduces_by_integer_percentage(self):
        discount = _make_discount(discount_type="PERCENT", discount_value=25)
        assert discount_service.apply_discount(1000, discount) == 750

    @pytest.mark.parametrize(
        "amount,value,expected",
        [
            (105, 10, 95),  # 105 * 10 // 100 = 10 (floors 10.5) → 95
            (499, 10, 450),  # 499 * 10 // 100 = 49 → 450
        ],
    )
    def test_percent_uses_floor_division(self, amount, value, expected):
        discount = _make_discount(discount_type="PERCENT", discount_value=value)
        assert discount_service.apply_discount(amount, discount) == expected

    def test_fixed_amount_reduces_by_flat_rupees(self):
        discount = _make_discount(discount_type="FIXED_AMOUNT", discount_value=100)
        assert discount_service.apply_discount(1000, discount) == 900

    def test_fixed_amount_floored_at_zero(self):
        discount = _make_discount(discount_type="FIXED_AMOUNT", discount_value=2000)
        assert discount_service.apply_discount(1000, discount) == 0

    def test_percent_floored_at_zero(self):
        discount = _make_discount(discount_type="PERCENT", discount_value=100)
        assert discount_service.apply_discount(499, discount) == 0


# ---------------------------------------------------------------------------
# discount_service.redeem
# ---------------------------------------------------------------------------

class TestRedeem:
    @pytest.mark.asyncio
    async def test_none_discount_code_id_is_a_noop(self):
        db = FakeDB([None])

        await discount_service.redeem(db, None)

        # FakeDB has one scripted return; if redeem had executed its SELECT
        # it would have consumed it — but nothing observable broke either way.
        # The real assertion is that no exception and no mutation occurred.

    @pytest.mark.asyncio
    async def test_increments_redeemed_count_on_the_row(self):
        discount = _make_discount(redeemed_count=2)
        db = FakeDB([discount])

        await discount_service.redeem(db, "disc-1")

        assert discount.redeemed_count == 3

    @pytest.mark.asyncio
    async def test_missing_row_is_a_noop(self):
        db = FakeDB([None])

        await discount_service.redeem(db, "ghost-id")

        assert db._calls == 1


# ---------------------------------------------------------------------------
# subscription_plan_service
# ---------------------------------------------------------------------------

class TestSubscriptionPlanService:
    @pytest.mark.asyncio
    async def test_list_active_plans_returns_scripted_rows(self):
        plans = [_make_plan(price_in_rupees=499), _make_plan(price_in_rupees=1299)]
        db = FakeDB([plans])

        assert await subscription_plan_service.list_active_plans(db) == plans

    @pytest.mark.asyncio
    async def test_list_all_plans_returns_scripted_rows(self):
        plans = [_make_plan(active=False)]
        db = FakeDB([plans])

        assert await subscription_plan_service.list_all_plans(db) == plans

    @pytest.mark.asyncio
    async def test_get_plan_by_slug_active_plan_found(self):
        plan = _make_plan(active=True)
        db = FakeDB([plan])

        assert await subscription_plan_service.get_plan_by_slug(db, "monthly") is plan

    @staticmethod
    def _where_clause(stmt) -> str:
        sql = str(stmt)
        return sql.split("WHERE", 1)[1] if "WHERE" in sql else ""

    @pytest.mark.asyncio
    async def test_get_plan_by_slug_filters_on_active_by_default(self):
        # FakeDB scripts returns without evaluating WHERE clauses, so the
        # active-only guarantee is asserted on the compiled SQL itself.
        db = FakeDB([None])
        await subscription_plan_service.get_plan_by_slug(db, "monthly")
        assert "subscription_plans.active" in self._where_clause(db.statements[0])

    @pytest.mark.asyncio
    async def test_get_plan_by_slug_omits_active_filter_for_resolution(self):
        db = FakeDB([None])
        await subscription_plan_service.get_plan_by_slug(
            db, "monthly", only_active=False
        )
        assert "active" not in self._where_clause(db.statements[0])

    @pytest.mark.asyncio
    async def test_get_plan_by_slug_inactive_plan_honoured_for_resolution(self):
        # only_active=False is the payment-resolution path: a plan disabled
        # between initiate and resolve must still be honoured.
        plan = _make_plan(active=False)
        db = FakeDB([plan])

        assert (
            await subscription_plan_service.get_plan_by_slug(db, "monthly", only_active=False)
            is plan
        )

    @pytest.mark.asyncio
    async def test_get_plan_by_id_found_and_missing(self):
        plan = _make_plan()
        db = FakeDB([plan])
        assert await subscription_plan_service.get_plan_by_id(db, "plan-1") is plan

        db = FakeDB([None])
        assert await subscription_plan_service.get_plan_by_id(db, "missing") is None

    @pytest.mark.asyncio
    async def test_create_plan_persists_with_provided_fields(self):
        from app.schemas.subscription_plan import SubscriptionPlanCreate

        db = CapturingFakeDB([None])
        data = SubscriptionPlanCreate(
            slug="promo-90",
            name="Promo 90",
            cadence="QUARTERLY",
            duration_days=45,
            price_in_rupees=999,
            active=False,
        )

        plan = await subscription_plan_service.create_plan(db, data)

        assert db.added == [plan]
        assert plan.slug == "promo-90"
        assert plan.duration_days == 45  # admin-set, not cadence default
        assert plan.active is False

    @pytest.mark.asyncio
    async def test_update_plan_applies_only_set_fields(self):
        from app.schemas.subscription_plan import SubscriptionPlanUpdate

        plan = _make_plan(name="Monthly", price_in_rupees=499)
        db = FakeDB([plan])

        updated = await subscription_plan_service.update_plan(
            db, plan, SubscriptionPlanUpdate(price_in_rupees=599)
        )

        assert updated.price_in_rupees == 599
        assert updated.name == "Monthly"  # unset fields untouched
        assert updated.slug == "monthly"  # slug has no setter path at all


# ---------------------------------------------------------------------------
# payment_service: subscription_plan kind
# ---------------------------------------------------------------------------

class TestSubscriptionPlanPricing:
    @pytest.mark.asyncio
    async def test_initiate_prices_from_plan_row(self):
        plan = _make_plan(price_in_rupees=499)
        # Sequence: plan lookup, in-flight-PENDING lookup (dedup).
        db = FakeDB([plan, None])

        payment = await payment_service.initiate_payment(
            db,
            user_id="user-1",
            kind="subscription_plan",
            reference_id="monthly",
            simulate_outcome="succeed",
        )

        assert payment.amount_in_rupees == 499
        assert payment.status == payment_service.STATUS_PENDING
        assert payment.discount_code_id is None

    @pytest.mark.asyncio
    async def test_initiate_unknown_slug_raises(self):
        db = FakeDB([None])

        with pytest.raises(payment_service.UnknownReferenceError):
            await payment_service.initiate_payment(
                db,
                user_id="user-1",
                kind="subscription_plan",
                reference_id="ghost-plan",
                simulate_outcome="succeed",
            )

    @pytest.mark.asyncio
    async def test_initiate_plan_lookup_filters_on_active(self):
        # FakeDB can't evaluate the WHERE clause, so assert the
        # only_active filter is present in the lookup SQL instead.
        db = FakeDB([None])

        with pytest.raises(payment_service.UnknownReferenceError):
            await payment_service.initiate_payment(
                db,
                user_id="user-1",
                kind="subscription_plan",
                reference_id="monthly",
                simulate_outcome="succeed",
            )

        assert "active" in str(db.statements[0])

    @pytest.mark.asyncio
    async def test_initiate_with_valid_discount_reduces_amount(self):
        plan = _make_plan(price_in_rupees=499)
        discount = _make_discount(discount_type="PERCENT", discount_value=20)
        # Sequence: plan lookup, in-flight-PENDING lookup (dedup), discount lookup.
        db = FakeDB([plan, None, discount])

        payment = await payment_service.initiate_payment(
            db,
            user_id="user-1",
            kind="subscription_plan",
            reference_id="monthly",
            simulate_outcome="succeed",
            discount_code="astro20",
        )

        assert payment.amount_in_rupees == 499 - (499 * 20) // 100  # 399
        assert payment.discount_code_id == "disc-1"

    @pytest.mark.asyncio
    async def test_initiate_with_invalid_discount_raises_before_payment_written(self):
        plan = _make_plan()
        db = CapturingFakeDB([plan, None])

        with pytest.raises(discount_service.InvalidDiscountCodeError):
            await payment_service.initiate_payment(
                db,
                user_id="user-1",
                kind="subscription_plan",
                reference_id="monthly",
                simulate_outcome="succeed",
                discount_code="DEAD",
            )

        assert db.added == []  # no Payment row was written


class TestSubscriptionPlanRenewal:
    @pytest.mark.asyncio
    async def test_first_subscription_created_when_none_exists(self):
        plan = _make_plan(duration_days=30)
        payment = _due_payment(user_id="user-1")
        db = CapturingFakeDB([plan, None])

        await payment_service.resolve_if_due(db, payment)

        assert payment.status == payment_service.STATUS_SUCCEEDED
        assert len(db.added) == 1
        new_sub = db.added[0]
        assert new_sub.user_id == "user-1"
        assert new_sub.tier == "PREMIUM"
        expected_end = datetime.now(timezone.utc) + timedelta(days=30)
        assert abs((new_sub.expires_at - expected_end).total_seconds()) < 5
        assert new_sub.token_balance == 100

    @pytest.mark.asyncio
    async def test_lapsed_subscription_resets_from_now(self):
        plan = _make_plan(duration_days=30)
        lapsed = _make_subscription(
            expires_at=datetime.now(timezone.utc) - timedelta(days=10)
        )
        payment = _due_payment()
        db = FakeDB([plan, lapsed])

        await payment_service.resolve_if_due(db, payment)

        expected_end = datetime.now(timezone.utc) + timedelta(days=30)
        assert abs((lapsed.expires_at - expected_end).total_seconds()) < 5
        assert lapsed.tier == "PREMIUM"
        assert lapsed.token_balance == 100

    @pytest.mark.asyncio
    async def test_active_subscription_extends_from_current_expiry(self):
        plan = _make_plan(duration_days=30)
        future_end = datetime.now(timezone.utc) + timedelta(days=10)
        subscription = _make_subscription(tier="FREE", expires_at=future_end)
        payment = _due_payment()
        db = FakeDB([plan, subscription])

        await payment_service.resolve_if_due(db, payment)

        expected_end = future_end + timedelta(days=30)
        assert abs((subscription.expires_at - expected_end).total_seconds()) < 5
        assert subscription.tier == "PREMIUM"
        assert subscription.token_balance == 100

    @pytest.mark.asyncio
    async def test_expired_plan_still_honoured_at_resolution(self):
        # The plan row was deactivated after the payment was initiated —
        # resolve_if_due uses only_active=False so the in-flight payment
        # still applies its effect.
        plan = _make_plan(active=False, duration_days=30)
        subscription = _make_subscription(expires_at=None)
        payment = _due_payment()
        db = FakeDB([plan, subscription])

        await payment_service.resolve_if_due(db, payment)

        assert subscription.tier == "PREMIUM"
        expected_end = datetime.now(timezone.utc) + timedelta(days=30)
        assert abs((subscription.expires_at - expected_end).total_seconds()) < 5


class TestDiscountRedemptionExactlyOnce:
    @pytest.mark.asyncio
    async def test_redeemed_on_success_transition_only(self):
        plan = _make_plan()
        discount = _make_discount(redeemed_count=0)
        subscription = _make_subscription()
        payment = _due_payment(discount_code_id="disc-1")
        db = FakeDB([plan, subscription, discount])

        resolved = await payment_service.resolve_if_due(db, payment)

        assert resolved.status == payment_service.STATUS_SUCCEEDED
        assert discount.redeemed_count == 1

    @pytest.mark.asyncio
    async def test_second_resolution_attempt_does_not_redeem_again(self):
        plan = _make_plan()
        discount = _make_discount(redeemed_count=0)
        subscription = _make_subscription()
        payment = _due_payment(discount_code_id="disc-1")
        db = FakeDB([plan, subscription, discount])

        resolved = await payment_service.resolve_if_due(db, payment)
        # Second call returns immediately: status is no longer PENDING.
        await payment_service.resolve_if_due(db, resolved)

        assert discount.redeemed_count == 1

    @pytest.mark.asyncio
    async def test_failed_outcome_does_not_redeem(self):
        payment = _due_payment(simulated_outcome="fail", discount_code_id="disc-1")
        discount = _make_discount(redeemed_count=0)
        db = FakeDB([discount])

        resolved = await payment_service.resolve_if_due(db, payment)

        assert resolved.status == payment_service.STATUS_FAILED
        assert discount.redeemed_count == 0

    @pytest.mark.asyncio
    async def test_missing_discount_row_degrades_gracefully(self):
        plan = _make_plan()
        subscription = _make_subscription()
        payment = _due_payment(discount_code_id="ghost-id")
        db = FakeDB([plan, subscription, None])

        resolved = await payment_service.resolve_if_due(db, payment)

        assert resolved.status == payment_service.STATUS_SUCCEEDED
