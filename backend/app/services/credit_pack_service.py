"""
Business logic for the admin-configurable credit-pack catalog (Task G).

Replaces the hardcoded in-memory `CREDIT_PACKS` list in
`app/ai_quota_config.py` (the anti-pattern Task D's plan called out) with
real DB rows, so credits/bonus/prices are admin-editable without deploys.
The pack `id` doubles as the payment `reference_id`.

`total_credits` replaces `ai_quota_config.pack_total_credits` (base +
bonus), the value a pack purchase adds to `token_balance` on both
purchase paths (checkout-flow resolution and the mobile instant purchase).
"""
from __future__ import annotations

from typing import List, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.credit_pack import CreditPack
from app.schemas.credit_pack import CreditPackCreate, CreditPackUpdate


async def list_active_packs(db: AsyncSession) -> List[CreditPack]:
    """Packs visible to buyers — active only."""
    result = await db.execute(
        select(CreditPack)
        .where(CreditPack.active.is_(True))
        .order_by(CreditPack.price_in_rupees.asc())
    )
    return list(result.scalars().all())


async def list_all_packs(db: AsyncSession) -> List[CreditPack]:
    """Every pack, active or not — for the admin list view."""
    result = await db.execute(
        select(CreditPack).order_by(CreditPack.price_in_rupees.asc())
    )
    return list(result.scalars().all())


async def get_pack_by_id(
    db: AsyncSession, pack_id: str, *, only_active: bool = True
) -> Optional[CreditPack]:
    """
    Look up a pack by its `id` (the `reference_id` used at checkout).

    `only_active=True` (the purchase-time default) rejects a deactivated
    pack even if the id exists, so an admin disabling a pack immediately
    stops new purchases. `only_active=False` is used at payment-resolution
    time, where a pack deactivated between initiate and resolve must
    still be honoured for the payment already in flight.
    """
    stmt = select(CreditPack).where(CreditPack.id == pack_id)
    if only_active:
        stmt = stmt.where(CreditPack.active.is_(True))
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def create_pack(
    db: AsyncSession, data: CreditPackCreate
) -> CreditPack:
    pack = CreditPack(
        id=data.id,
        label=data.label,
        credits=data.credits,
        bonus=data.bonus,
        price_in_rupees=data.price_in_rupees,
        active=data.active,
    )
    db.add(pack)
    await db.commit()
    await db.refresh(pack)
    return pack


async def update_pack(
    db: AsyncSession, pack: CreditPack, data: CreditPackUpdate
) -> CreditPack:
    """Apply a partial update (only fields the caller actually set)."""
    updates = data.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(pack, field, value)

    await db.commit()
    await db.refresh(pack)
    return pack


def total_credits(pack: CreditPack) -> int:
    """Total credits a pack purchase adds to tokenBalance (base + bonus)."""
    return pack.credits + pack.bonus
