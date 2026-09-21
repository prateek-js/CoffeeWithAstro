"""
Business logic for the admin-configurable subscription-plan catalog
(Task D).

`CADENCE_DURATION_DAYS` is only used as the default `duration_days` an
admin sees when creating a plan of a given cadence via the frontend form —
the authoritative value for pricing/renewal purposes is always the row's
own stored `duration_days`, not a recomputation from `cadence`, since an
admin may deliberately set a non-standard duration for a promo plan.
"""
from __future__ import annotations

import uuid
from typing import List, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.subscription_plan import SubscriptionPlan
from app.schemas.subscription_plan import SubscriptionPlanCreate, SubscriptionPlanUpdate

CADENCE_DURATION_DAYS = {
    "MONTHLY": 30,
    "QUARTERLY": 90,
    "YEARLY": 365,
}

DEFAULT_PLAN_CREDITS = {
    "MONTHLY": 100,
    "QUARTERLY": 350,
    "YEARLY": 1500,
}


def get_plan_credits(plan: SubscriptionPlan) -> int:
    """Return the number of Astro Credits granted with this plan upon purchase/renewal."""
    if hasattr(plan, "credits") and getattr(plan, "credits", None) is not None:
        return int(getattr(plan, "credits"))
    cadence = str(plan.cadence).upper()
    return DEFAULT_PLAN_CREDITS.get(cadence, max(100, plan.duration_days * 3))


async def list_active_plans(db: AsyncSession) -> List[SubscriptionPlan]:
    """Plans visible on the public pricing page — active only."""
    result = await db.execute(
        select(SubscriptionPlan)
        .where(SubscriptionPlan.active.is_(True))
        .order_by(SubscriptionPlan.price_in_rupees.asc())
    )
    return list(result.scalars().all())


async def list_all_plans(db: AsyncSession) -> List[SubscriptionPlan]:
    """Every plan, active or not — for the admin list view."""
    result = await db.execute(
        select(SubscriptionPlan).order_by(SubscriptionPlan.price_in_rupees.asc())
    )
    return list(result.scalars().all())


async def get_plan_by_slug(
    db: AsyncSession, slug: str, *, only_active: bool = True
) -> Optional[SubscriptionPlan]:
    """
    Look up a plan by its `slug` (the `reference_id` used at checkout).

    `only_active=True` (the checkout-time default) rejects a deactivated
    plan even if the slug exists, so an admin disabling a plan immediately
    stops new purchases. `only_active=False` is used at payment-resolution
    time, where a plan that was deactivated between initiate and resolve
    must still be honoured for the payment already in flight.
    """
    stmt = select(SubscriptionPlan).where(SubscriptionPlan.slug == slug)
    if only_active:
        stmt = stmt.where(SubscriptionPlan.active.is_(True))
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def get_plan_by_id(db: AsyncSession, plan_id: str) -> Optional[SubscriptionPlan]:
    result = await db.execute(
        select(SubscriptionPlan).where(SubscriptionPlan.id == plan_id)
    )
    return result.scalar_one_or_none()


async def create_plan(
    db: AsyncSession, data: SubscriptionPlanCreate
) -> SubscriptionPlan:
    plan = SubscriptionPlan(
        id=str(uuid.uuid4()),
        slug=data.slug,
        name=data.name,
        cadence=data.cadence,
        duration_days=data.duration_days,
        price_in_rupees=data.price_in_rupees,
        active=data.active,
    )
    db.add(plan)
    await db.commit()
    await db.refresh(plan)
    return plan


async def update_plan(
    db: AsyncSession, plan: SubscriptionPlan, data: SubscriptionPlanUpdate
) -> SubscriptionPlan:
    """Apply a partial update (only fields the caller actually set)."""
    updates = data.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(plan, field, value)

    await db.commit()
    await db.refresh(plan)
    return plan
