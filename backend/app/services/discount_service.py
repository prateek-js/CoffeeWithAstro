"""
Business logic for admin-configurable, universal discount codes (Task D).

Codes are validated/applied generically inside
`app.services.payment_service.initiate_payment` (any `kind`, not a
per-kind concern — decision #3: no plan restriction) and redeemed
(`redeemed_count` incremented) inside `payment_service.resolve_if_due`
only on the PENDING -> SUCCEEDED transition (decision #2) — that call
site already holds the `Payment` row's `SELECT ... FOR UPDATE` lock for
the exactly-once resolution guarantee, so `redeem` below additionally
locks the `DiscountCode` row itself before incrementing, but does not need
its own idempotency guard against double-redemption of the same payment.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import List, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.discount_code import DiscountCode
from app.schemas.discount_code import DiscountCodeCreate, DiscountCodeUpdate


class InvalidDiscountCodeError(ValueError):
    """
    Raised by `validate_discount_code` for any code that can't be applied.

    `.code` is the (normalized) code string; `.reason` is one of
    "not_found", "inactive", "expired", "exhausted" — routers map this to
    a 422 with both fields in the response body.
    """

    def __init__(self, code: str, reason: str) -> None:
        self.code = code
        self.reason = reason
        super().__init__(f"Invalid discount code {code!r}: {reason}")


def normalize_code(code: str) -> str:
    """Discount codes are case-insensitive; always stored/compared uppercase."""
    return code.strip().upper()


async def get_discount_code(
    db: AsyncSession, code: str, *, for_update: bool = False
) -> Optional[DiscountCode]:
    stmt = select(DiscountCode).where(DiscountCode.code == normalize_code(code))
    if for_update:
        stmt = stmt.with_for_update()
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def validate_discount_code(db: AsyncSession, code: str) -> DiscountCode:
    """
    Look up `code` and raise `InvalidDiscountCodeError` unless it's
    currently usable (exists, active, unexpired, under its redemption cap).
    """
    normalized = normalize_code(code)
    discount = await get_discount_code(db, normalized)
    if discount is None:
        raise InvalidDiscountCodeError(normalized, "not_found")
    if not discount.active:
        raise InvalidDiscountCodeError(normalized, "inactive")
    if discount.expires_at is not None:
        expires_at = discount.expires_at
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if datetime.now(timezone.utc) >= expires_at:
            raise InvalidDiscountCodeError(normalized, "expired")
    if (
        discount.max_redemptions is not None
        and discount.redeemed_count >= discount.max_redemptions
    ):
        raise InvalidDiscountCodeError(normalized, "exhausted")
    return discount


def apply_discount(amount_in_rupees: int, discount: DiscountCode) -> int:
    """Reduce `amount_in_rupees` per `discount`, floored at 0."""
    if discount.discount_type == "PERCENT":
        reduced = amount_in_rupees - (amount_in_rupees * discount.discount_value) // 100
    else:
        reduced = amount_in_rupees - discount.discount_value
    return max(reduced, 0)


async def redeem(db: AsyncSession, discount_code_id: Optional[str]) -> None:
    """
    Increment `redeemed_count` for `discount_code_id`, row-locked.

    No-op if `discount_code_id` is None (no code was used on the payment).
    Does not commit — the caller (`payment_service.resolve_if_due`) commits
    once for the whole resolution.
    """
    if discount_code_id is None:
        return
    result = await db.execute(
        select(DiscountCode)
        .where(DiscountCode.id == discount_code_id)
        .with_for_update()
    )
    discount = result.scalar_one_or_none()
    if discount is not None:
        discount.redeemed_count += 1


async def list_all_codes(db: AsyncSession) -> List[DiscountCode]:
    result = await db.execute(
        select(DiscountCode).order_by(DiscountCode.created_at.desc())
    )
    return list(result.scalars().all())


async def create_code(db: AsyncSession, data: DiscountCodeCreate) -> DiscountCode:
    discount = DiscountCode(
        id=str(uuid.uuid4()),
        code=normalize_code(data.code),
        discount_type=data.discount_type,
        discount_value=data.discount_value,
        max_redemptions=data.max_redemptions,
        redeemed_count=0,
        active=data.active,
        expires_at=data.expires_at,
    )
    db.add(discount)
    await db.commit()
    await db.refresh(discount)
    return discount


async def get_code_by_id(db: AsyncSession, code_id: str) -> Optional[DiscountCode]:
    result = await db.execute(select(DiscountCode).where(DiscountCode.id == code_id))
    return result.scalar_one_or_none()


async def update_code(
    db: AsyncSession, discount: DiscountCode, data: DiscountCodeUpdate
) -> DiscountCode:
    """Apply a partial update (only fields the caller actually set)."""
    updates = data.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(discount, field, value)

    await db.commit()
    await db.refresh(discount)
    return discount
