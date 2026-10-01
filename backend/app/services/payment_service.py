"""
Business logic for the payment gateway simulation (Task C).

Design goals (so only this module + `app.payment_config` change when a
real payment gateway is later integrated — everything else, the `Payment`
model, the router's request/response contract, and every caller of
`initiate_payment`/`get_payment_status`, stays the same):

  - Price-tampering prevention: `POST /payments/initiate` never accepts a
    client-supplied amount. Each registered `kind` exposes a
    `validate_and_price(reference_id) -> int` function that authoritatively
    computes/validates the price server-side; an unknown `reference_id`
    for a known `kind` is rejected (`UnknownReferenceError`), and an
    unregistered `kind` is rejected too (`UnknownKindError`).

  - Effect-application registry: `KIND_HANDLERS` maps a `kind` string to a
    `PaymentKindHandler(validate_and_price, apply_effect)` pair.
    `apply_effect(db, payment)` is invoked exactly once, at the moment a
    payment transitions PENDING -> SUCCEEDED (never re-invoked on
    subsequent polls of an already-resolved row).

  - Lazy, time-based resolution: no background workers/schedulers are
    needed (serverless-friendly). A payment stays PENDING until its own
    stored `resolves_at` timestamp has passed. The resolution itself
    happens lazily inside `get_payment_status` — when polled after
    `resolves_at`, the row flips to SUCCEEDED or FAILED per its own stored
    `simulated_outcome`, the effect is applied (SUCCEEDED only), and the
    change is committed before returning.

  - "credit_pack" is registered as the first concrete kind. Since Task G,
    its pricing/effect read the admin-configurable `credit_packs` table
    (via `app.services.credit_pack_service`) instead of the old hardcoded
    in-memory catalog in `app/ai_quota_config.py` — crediting is
    row-locking the caller's Subscription and adding
    `credit_pack_service.total_credits(pack)` to `token_balance`. A pack
    deactivated between initiate and resolution is still honoured at
    resolution (only_active=False), mirroring subscription_plan's rule.

  - "subscription_plan" (Task D) is the second registered kind.
    `validate_and_price` is DB-backed (an admin-configurable
    `SubscriptionPlan` row, not a static in-memory list like
    `credit_pack`), which is why `PaymentKindHandler.validate_and_price`
    takes `db` — `credit_pack`'s handler was widened to the same async
    signature for a single uniform registry contract, even though it
    still ignores `db`. `apply_effect` extends the caller's
    `Subscription.expires_at` if still in the future, or resets it to
    `now + duration_days` if lapsed/absent (see
    `_subscription_plan_apply_effect`).

  - Discount codes (Task D) are a cross-cutting concern, not a per-kind
    one — decision: any registered `kind` can be paid for with a
    universal `DiscountCode`. `initiate_payment` validates + prices the
    discount generically (via `app.services.discount_service`) after the
    handler's own price, and `resolve_if_due` redeems it (increments
    `redeemed_count`) exactly once, at the same PENDING -> SUCCEEDED
    transition `apply_effect` fires at — inheriting that transition's
    existing exactly-once guarantee rather than needing a separate one.

  - "three_d_chart" (TASK-013) is the third registered kind, for the 3D
    Celestial Birth Chart Reader. `reference_id` is a user-owned
    `kundliId` (unlike the catalog ids `credit_pack`/`subscription_plan`
    use) — the payer must own that kundli: `validate_and_price` verifies
    `kundli.user_id == user_id` and raises `PaymentOwnershipError`
    otherwise (mapped to 403 by the routers; 2026-10 review fix — the
    original "ownership is the frontend proxy's job" posture left the
    generic /payments/initiate route as an unguarded second path).
    Pricing/duration come from the admin-configurable
    `ThreeDChartConfig` singleton (`app.services.three_d_chart_service`),
    and `apply_effect` grants/extends a `ThreeDChartAccess` row using the
    same extend-if-future/reset-if-lapsed rule as
    `_subscription_plan_apply_effect`.

  - "transit_timeline" (TASK-035) is the fourth registered kind, for the
    premium timeline-based transit chart — a deliberate clone of the
    "three_d_chart" kind above: `reference_id` is a user-owned `kundliId`
    whose existence AND ownership `validate_and_price` checks (same
    `PaymentOwnershipError` posture), pricing comes from the
    admin-configurable `TransitTimelineConfig` singleton
    (`app.services.transit_timeline_service`), and `apply_effect` grants/
    extends a `TransitTimelineAccess` row via the service's verbatim port
    of `three_d_chart_service.grant_access`'s clock rule.
"""
from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Awaitable, Callable, Dict, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.kundli import Kundli
from app.models.payment import Payment
from app.models.subscription import Subscription
from app.payment_config import get_provider, get_simulation_delay_seconds
from app.services import (
    credit_pack_service,
    discount_service,
    subscription_plan_service,
    subscription_service,
    three_d_chart_service,
    transit_timeline_service,
)

STATUS_PENDING = "PENDING"
STATUS_SUCCEEDED = "SUCCEEDED"
STATUS_FAILED = "FAILED"


class UnknownKindError(ValueError):
    """Raised when `kind` has no registered handler."""


class UnknownReferenceError(ValueError):
    """Raised when `reference_id` is invalid for an otherwise-known `kind`."""


class PaymentOwnershipError(ValueError):
    """Raised when a kundli-scoped kind's `reference_id` names a kundli the
    payer does not own. Mapped to 403 by the routers — distinct from
    `UnknownReferenceError` (422) so a foreign id is not indistinguishable
    from a typo'd one."""


@dataclass(frozen=True)
class PaymentKindHandler:
    """
    A registered payment kind's pricing + effect functions.

    `validate_and_price` raises `UnknownReferenceError` for a bad
    `reference_id` — and, for kinds whose `reference_id` is caller-owned
    (the kundli-scoped kinds), `PaymentOwnershipError` when the reference
    belongs to a different user. Ownership is enforced HERE, in the
    backend service, not delegated to any particular frontend proxy:
    `initiate_payment` is the single chokepoint every purchase path
    flows through, so a check at this layer closes every route to it at
    once (the review-fix lesson from the 3D-chart BOLA finding — a
    proxy-side check alone leaves a second live path unguarded).
    `apply_effect` performs the kind's real-world effect (e.g. crediting
    tokens) and is only ever called once per payment, from inside
    `get_payment_status` at the PENDING -> SUCCEEDED transition.
    """

    validate_and_price: Callable[[AsyncSession, str, str], Awaitable[int]]
    apply_effect: Callable[[AsyncSession, Payment], Awaitable[None]]


async def _credit_pack_validate_and_price(
    db: AsyncSession, reference_id: str, user_id: str
) -> int:
    pack = await credit_pack_service.get_pack_by_id(db, reference_id, only_active=True)
    if pack is None:
        raise UnknownReferenceError(reference_id)
    return pack.price_in_rupees


async def _credit_pack_apply_effect(db: AsyncSession, payment: Payment) -> None:
    # only_active=False: a pack deactivated between initiate and
    # resolution must still be honoured for the payment already in flight.
    pack = await credit_pack_service.get_pack_by_id(
        db, payment.reference_id, only_active=False
    )
    if pack is None:
        return
    subscription = await subscription_service.get_subscription(
        db, payment.user_id, for_update=True
    )
    total_credits = credit_pack_service.total_credits(pack)
    if subscription is None:
        # A user can reach checkout before their Subscription row exists
        # (see subscription_service's module docstring on the normal
        # signIn-upsert timing) — mirror _subscription_plan_apply_effect's
        # create-if-missing behaviour so the credits aren't lost.
        subscription = Subscription(
            id=str(uuid.uuid4()),
            user_id=payment.user_id,
            tier=subscription_service.FREE_TIER,
            token_balance=total_credits,
            free_questions_used=0,
        )
        db.add(subscription)
        return
    subscription.token_balance += total_credits


async def _subscription_plan_validate_and_price(
    db: AsyncSession, reference_id: str, user_id: str
) -> int:
    plan = await subscription_plan_service.get_plan_by_slug(db, reference_id, only_active=True)
    if plan is None:
        raise UnknownReferenceError(reference_id)
    return plan.price_in_rupees


async def _subscription_plan_apply_effect(db: AsyncSession, payment: Payment) -> None:
    # `only_active=False`: a plan deactivated between initiate and
    # resolution must still be honoured for the payment already in flight.
    plan = await subscription_plan_service.get_plan_by_slug(
        db, payment.reference_id, only_active=False
    )
    if plan is None:
        return

    subscription = await subscription_service.get_subscription(
        db, payment.user_id, for_update=True
    )
    now = datetime.now(timezone.utc)
    credits_to_add = subscription_plan_service.get_plan_credits(plan)
    if subscription is None:
        subscription = Subscription(
            id=str(uuid.uuid4()),
            user_id=payment.user_id,
            tier="PREMIUM",
            token_balance=credits_to_add,
            free_questions_used=0,
            expires_at=now + timedelta(days=plan.duration_days),
        )
        db.add(subscription)
        return

    base = subscription.expires_at
    if base is not None and base.tzinfo is None:
        base = base.replace(tzinfo=timezone.utc)
    if base is None or base < now:
        base = now
    subscription.tier = "PREMIUM"
    subscription.expires_at = base + timedelta(days=plan.duration_days)
    subscription.token_balance += credits_to_add


async def _three_d_chart_validate_and_price(
    db: AsyncSession, reference_id: str, user_id: str
) -> int:
    # Ownership IS enforced here (review fix, 2026-10): reference_id is a
    # kundliId, and relying on each frontend proxy to check it left the
    # generic /payments/initiate path open to a BOLA — any authenticated
    # user could price+initiate against someone else's kundli. The check
    # lives in the backend kind handler so every route to initiate_payment
    # is covered, not just the proxies that remember to check.
    result = await db.execute(select(Kundli).where(Kundli.id == reference_id))
    kundli = result.scalar_one_or_none()
    if kundli is None:
        raise UnknownReferenceError(reference_id)
    if kundli.user_id != user_id:
        raise PaymentOwnershipError(reference_id)
    config = await three_d_chart_service.get_config(db)
    return config.price_in_rupees


async def _three_d_chart_apply_effect(db: AsyncSession, payment: Payment) -> None:
    config = await three_d_chart_service.get_config(db)
    await three_d_chart_service.grant_access(
        db, payment.user_id, payment.reference_id, config.duration_days
    )


async def _transit_timeline_validate_and_price(
    db: AsyncSession, reference_id: str, user_id: str
) -> int:
    # Same ownership posture as "three_d_chart" above — reference_id is a
    # kundliId and the payer must own it; enforced backend-side so every
    # initiate path is covered.
    result = await db.execute(select(Kundli).where(Kundli.id == reference_id))
    kundli = result.scalar_one_or_none()
    if kundli is None:
        raise UnknownReferenceError(reference_id)
    if kundli.user_id != user_id:
        raise PaymentOwnershipError(reference_id)
    config = await transit_timeline_service.get_config(db)
    return config.price_in_rupees


async def _transit_timeline_apply_effect(db: AsyncSession, payment: Payment) -> None:
    config = await transit_timeline_service.get_config(db)
    await transit_timeline_service.grant_access(
        db, payment.user_id, payment.reference_id, config.duration_days
    )


KIND_HANDLERS: Dict[str, PaymentKindHandler] = {
    "credit_pack": PaymentKindHandler(
        validate_and_price=_credit_pack_validate_and_price,
        apply_effect=_credit_pack_apply_effect,
    ),
    "subscription_plan": PaymentKindHandler(
        validate_and_price=_subscription_plan_validate_and_price,
        apply_effect=_subscription_plan_apply_effect,
    ),
    "three_d_chart": PaymentKindHandler(
        validate_and_price=_three_d_chart_validate_and_price,
        apply_effect=_three_d_chart_apply_effect,
    ),
    "transit_timeline": PaymentKindHandler(
        validate_and_price=_transit_timeline_validate_and_price,
        apply_effect=_transit_timeline_apply_effect,
    ),
}


def _get_handler(kind: str) -> PaymentKindHandler:
    handler = KIND_HANDLERS.get(kind)
    if handler is None:
        raise UnknownKindError(kind)
    return handler


async def _get_in_flight_payment(
    db: AsyncSession, user_id: str, kind: str, reference_id: str
) -> Optional[Payment]:
    """The user's still-PENDING payment for this kind/reference, if any —
    the duplicate-initiation guard `initiate_payment` dedupes on. Scoped
    to the same user too (a PENDING row for someone else must never be
    visible here, mirroring `get_payment_for_user`'s ownership rule)."""
    result = await db.execute(
        select(Payment).where(
            Payment.user_id == user_id,
            Payment.kind == kind,
            Payment.reference_id == reference_id,
            Payment.status == STATUS_PENDING,
        )
    )
    return result.scalar_one_or_none()


async def initiate_payment(
    db: AsyncSession,
    *,
    user_id: str,
    kind: str,
    reference_id: str,
    simulate_outcome: str,
    discount_code: Optional[str] = None,
) -> Payment:
    """
    Create a new PENDING Payment row for `kind`/`reference_id`.

    Raises `UnknownKindError` / `UnknownReferenceError` for invalid input
    (callers map these to 422), and `PaymentOwnershipError` when a
    kundli-scoped kind's `reference_id` belongs to another user (callers
    map this to 403). The price is always computed here from the
    registered handler — never taken from caller input.

    Duplicate-initiation guard (2026-10 review fix, Critical #2): while an
    earlier PENDING payment for the same user/kind/reference is still
    in flight, a re-initiate returns that existing row instead of writing
    a second one — a double-tapped Unlock then poll-waits on the same
    payment rather than stacking two, each independently resolving and
    applying its effect. Only PENDING is deduped: a resolved payment
    (SUCCEEDED grants are consumed, FAILED means "try again") legitimately
    allows a fresh initiate.

    `discount_code`, if given, is validated and applied generically here
    (any `kind` accepts any active, universal `DiscountCode` — decision
    #3) via `app.services.discount_service`; an invalid code raises
    `InvalidDiscountCodeError` (callers map this to 422 too) before the
    `Payment` row is written.
    """
    handler = _get_handler(kind)
    amount_in_rupees = await handler.validate_and_price(db, reference_id, user_id)

    pending = await _get_in_flight_payment(db, user_id, kind, reference_id)
    if pending is not None:
        return pending

    discount_code_id: Optional[str] = None
    if discount_code is not None:
        discount = await discount_service.validate_discount_code(db, discount_code)
        discount_code_id = discount.id
        amount_in_rupees = discount_service.apply_discount(amount_in_rupees, discount)

    now = datetime.now(timezone.utc)
    payment = Payment(
        id=str(uuid.uuid4()),
        user_id=user_id,
        kind=kind,
        reference_id=reference_id,
        amount_in_rupees=amount_in_rupees,
        status=STATUS_PENDING,
        provider=get_provider(),
        simulated_outcome=simulate_outcome,
        resolves_at=now + timedelta(seconds=get_simulation_delay_seconds()),
        discount_code_id=discount_code_id,
    )
    db.add(payment)
    await db.commit()
    return payment


async def get_payment(
    db: AsyncSession, payment_id: str, *, for_update: bool = False
) -> Optional[Payment]:
    """Return the Payment row with `payment_id`, or None if it doesn't exist."""
    stmt = select(Payment).where(Payment.id == payment_id)
    if for_update:
        stmt = stmt.with_for_update()
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def get_payment_for_user(
    db: AsyncSession, payment_id: str, user_id: str
) -> Optional[Payment]:
    """
    Return `payment_id`'s row, lazily resolved if due, only if it belongs
    to `user_id` — otherwise None (callers map this to 404, not 403, to
    avoid leaking a payment's existence to a non-owner).

    Resolution re-fetches the row with `SELECT ... FOR UPDATE` and
    re-checks the PENDING/due conditions under that lock before applying
    any effect, so two concurrent polls of the same payment can't both
    apply the effect twice.
    """
    payment = await get_payment(db, payment_id)
    if payment is None or payment.user_id != user_id:
        return None

    if payment.status != STATUS_PENDING:
        return payment

    locked = await get_payment(db, payment_id, for_update=True)
    if locked is None:
        return payment
    return await resolve_if_due(db, locked)


async def resolve_if_due(db: AsyncSession, payment: Payment) -> Payment:
    """
    Lazily resolve `payment` if it's still PENDING and past `resolves_at`.

    On resolution: SUCCEEDED applies the kind's effect exactly once before
    committing; FAILED applies no effect. Already-resolved payments (or
    ones not yet due) are returned unchanged. `payment` must have been
    loaded from `db` (its changes are committed on this same session).
    """
    if payment.status != STATUS_PENDING:
        return payment

    now = datetime.now(timezone.utc)
    resolves_at = payment.resolves_at
    if resolves_at.tzinfo is None:
        resolves_at = resolves_at.replace(tzinfo=timezone.utc)
    if now < resolves_at:
        return payment

    if payment.simulated_outcome == "fail":
        payment.status = STATUS_FAILED
    else:
        handler = KIND_HANDLERS.get(payment.kind)
        if handler is not None:
            await handler.apply_effect(db, payment)
        await discount_service.redeem(db, payment.discount_code_id)
        payment.status = STATUS_SUCCEEDED

    payment.completed_at = now
    await db.commit()
    return payment
