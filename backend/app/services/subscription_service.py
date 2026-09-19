"""
Business logic for subscription lookups (Task 20).

A user's `Subscription` row is normally auto-created the moment they first
sign in — Auth.js's `signIn` event (`frontend/auth.ts`) upserts one with
tier=FREE. This module treats a *missing* row the same way a freshly
created one would behave (FREE tier, zero usage) rather than raising, so
callers degrade safely — no crash, no accidental premium access — for a
caller whose row hasn't been created yet (e.g. a brand-new signup racing
this request, or a test double that never wires one up; see
plan.md Task 30's explicit note that this is the intended contract for
every downstream consumer of subscription state).
"""
from __future__ import annotations

from typing import Optional

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.subscription import Subscription

FREE_TIER = "FREE"
PREMIUM_TIER = "PREMIUM"


async def get_user_role(db: AsyncSession, user_id: str) -> Optional[str]:
    """Look up user role from Postgres users table if it exists."""
    try:
        stmt = text("SELECT role FROM users WHERE id = :user_id")
        res = await db.execute(stmt, {"user_id": user_id})
        row = res.fetchone()
        return str(row[0]) if row and row[0] is not None else None
    except Exception:
        return None


async def get_subscription(
    db: AsyncSession, user_id: str, *, for_update: bool = False
) -> Optional[Subscription]:
    """
    Return the caller's Subscription row, or None if it doesn't exist yet.

    With `for_update=True` the row is read with SELECT ... FOR UPDATE so a
    subsequent read-modify-write (e.g. quota consumption) is serialized
    against concurrent requests for the same user.
    """
    stmt = select(Subscription).where(Subscription.user_id == user_id)
    if for_update:
        stmt = stmt.with_for_update()
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def get_subscription_tier(db: AsyncSession, user_id: str) -> str:
    """
    Return the caller's subscription tier.

    Admin users automatically receive PREMIUM_TIER without requiring a
    purchased license. Defaults to FREE_TIER when no Subscription row exists yet.
    """
    role = await get_user_role(db, user_id)
    if role == "ADMIN":
        return PREMIUM_TIER

    subscription = await get_subscription(db, user_id)
    return subscription.tier if subscription is not None else FREE_TIER
