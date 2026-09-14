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

  - "credit_pack" is registered as the first concrete kind, reusing the
    exact crediting logic `app.routers.subscription.purchase_pack` already
    ships (row-lock the caller's Subscription, add
    `pack_total_credits(pack)` to `token_balance`, commit) — this proves
    the registry pattern against real domain logic. The existing
    `POST /subscription/purchase-pack` endpoint is deliberately left
    untouched; wiring the frontend to this new flow is Task E's job.
"""
from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Awaitable, Callable, Dict, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai_quota_config import get_credit_pack, pack_total_credits
from app.models.payment import Payment
from app.payment_config import get_provider, get_simulation_delay_seconds
from app.services import subscription_service

STATUS_PENDING = "PENDING"
STATUS_SUCCEEDED = "SUCCEEDED"
STATUS_FAILED = "FAILED"


class UnknownKindError(ValueError):
    """Raised when `kind` has no registered handler."""


class UnknownReferenceError(ValueError):
    """Raised when `reference_id` is invalid for an otherwise-known `kind`."""


@dataclass(frozen=True)
class PaymentKindHandler:
    """
    A registered payment kind's pricing + effect functions.

    `validate_and_price` raises `UnknownReferenceError` for a bad
    `reference_id`; `apply_effect` performs the kind's real-world effect
    (e.g. crediting tokens) and is only ever called once per payment, from
    inside `get_payment_status` at the PENDING -> SUCCEEDED transition.
    """

    validate_and_price: Callable[[str], int]
    apply_effect: Callable[[AsyncSession, Payment], Awaitable[None]]


def _credit_pack_validate_and_price(reference_id: str) -> int:
    pack = get_credit_pack(reference_id)
    if pack is None:
        raise UnknownReferenceError(reference_id)
    return pack.price_in_rupees


async def _credit_pack_apply_effect(db: AsyncSession, payment: Payment) -> None:
    pack = get_credit_pack(payment.reference_id)
    if pack is None:
        # Unreachable in practice — the reference_id was already validated
        # at initiate time and the pack catalog is static — but guards
        # against a pack being removed from the catalog between initiate
        # and resolution.
        return
    subscription = await subscription_service.get_subscription(
        db, payment.user_id, for_update=True
    )
    if subscription is None:
        return
    subscription.token_balance += pack_total_credits(pack)


KIND_HANDLERS: Dict[str, PaymentKindHandler] = {
    "credit_pack": PaymentKindHandler(
        validate_and_price=_credit_pack_validate_and_price,
        apply_effect=_credit_pack_apply_effect,
    ),
}


def _get_handler(kind: str) -> PaymentKindHandler:
    handler = KIND_HANDLERS.get(kind)
    if handler is None:
        raise UnknownKindError(kind)
    return handler


async def initiate_payment(
    db: AsyncSession,
    *,
    user_id: str,
    kind: str,
    reference_id: str,
    simulate_outcome: str,
) -> Payment:
    """
    Create a new PENDING Payment row for `kind`/`reference_id`.

    Raises `UnknownKindError` / `UnknownReferenceError` for invalid input
    (callers map these to 422). The price is always computed here from
    the registered handler — never taken from caller input.
    """
    handler = _get_handler(kind)
    amount_in_rupees = handler.validate_and_price(reference_id)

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
        payment.status = STATUS_SUCCEEDED

    payment.completed_at = now
    await db.commit()
    return payment
