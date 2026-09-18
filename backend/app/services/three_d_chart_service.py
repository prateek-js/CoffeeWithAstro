"""
Business logic for the 3D Celestial Birth Chart Reader (TASK-013).

Config is a dual-mirrored singleton row (`ThreeDChartConfig`, id=
"singleton") read here rather than a hardcoded constant, so an admin can
change price/duration without a deploy (TASK-015). Access is granted
per-(user, kundli) via `ThreeDChartAccess`, following the exact
extend-if-future/reset-if-lapsed rule `_subscription_plan_apply_effect`
uses for `Subscription.expires_at`
(`app/services/payment_service.py`) — a repurchase before the current
grant lapses extends it; a repurchase after it lapsed resets the clock
from now.

Premium subscribers get access for free (no `ThreeDChartAccess` row
needed) — `has_access` checks `subscription_service.get_subscription_tier`
first, mirroring `SubscriptionBadge.tsx`'s tier-check pattern.
"""
from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.three_d_chart_access import ThreeDChartAccess
from app.models.three_d_chart_config import ThreeDChartConfig
from app.schemas.three_d_chart import ThreeDChartConfigUpdate
from app.services import subscription_service

CONFIG_ID = "singleton"
DEFAULT_PRICE_IN_RUPEES = 499
DEFAULT_DURATION_DAYS = 180


async def get_config(db: AsyncSession) -> ThreeDChartConfig:
    """Return the singleton pricing config, or an in-memory default if the
    seed row is somehow missing (never persisted here — TASK-015's admin
    endpoint is the only writer)."""
    result = await db.execute(
        select(ThreeDChartConfig).where(ThreeDChartConfig.id == CONFIG_ID)
    )
    config = result.scalar_one_or_none()
    if config is not None:
        return config
    return ThreeDChartConfig(
        id=CONFIG_ID,
        price_in_rupees=DEFAULT_PRICE_IN_RUPEES,
        duration_days=DEFAULT_DURATION_DAYS,
    )


async def update_config(
    db: AsyncSession, config: ThreeDChartConfig, data: ThreeDChartConfigUpdate
) -> ThreeDChartConfig:
    """Apply a partial update to the singleton config (TASK-015, ADMIN only).

    `config` may be the in-memory default `get_config` returns when the
    seed row is missing (never added to the session) — `db.add` it here so
    this call is always the one that actually persists the first row.
    """
    updates = data.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(config, field, value)

    db.add(config)
    await db.commit()
    await db.refresh(config)
    return config


async def _get_access_row(
    db: AsyncSession, user_id: str, kundli_id: str, *, for_update: bool = False
) -> Optional[ThreeDChartAccess]:
    stmt = select(ThreeDChartAccess).where(
        ThreeDChartAccess.user_id == user_id,
        ThreeDChartAccess.kundli_id == kundli_id,
    )
    if for_update:
        stmt = stmt.with_for_update()
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


@dataclass(frozen=True)
class AccessStatus:
    """Everything TASK-014's access-check endpoint needs in one query pair —
    `has_access` alone conflates "Premium" and "active grant", but the
    endpoint's response shape needs them as separate fields."""

    has_access: bool
    is_premium: bool
    expires_at: Optional[datetime]


async def get_access_status(db: AsyncSession, user_id: str, kundli_id: str) -> AccessStatus:
    """Like `has_access`, but also reports whether access came from a
    Premium subscription and the underlying grant's `expires_at` (None for
    a Premium user with no purchased grant of their own)."""
    tier = await subscription_service.get_subscription_tier(db, user_id)
    is_premium = tier == subscription_service.PREMIUM_TIER

    access = await _get_access_row(db, user_id, kundli_id)
    grant_active = False
    expires_at: Optional[datetime] = None
    if access is not None and access.active:
        expires_at = access.expires_at
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        grant_active = expires_at > datetime.now(timezone.utc)

    return AccessStatus(
        has_access=is_premium or grant_active,
        is_premium=is_premium,
        expires_at=expires_at if grant_active else None,
    )


async def has_access(db: AsyncSession, user_id: str, kundli_id: str) -> bool:
    """Premium subscribers always have access; otherwise an active,
    unexpired `ThreeDChartAccess` grant for this exact (user, kundli) pair
    is required."""
    tier = await subscription_service.get_subscription_tier(db, user_id)
    if tier == subscription_service.PREMIUM_TIER:
        return True

    access = await _get_access_row(db, user_id, kundli_id)
    if access is None or not access.active:
        return False

    expires_at = access.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    return expires_at > datetime.now(timezone.utc)


async def grant_access(
    db: AsyncSession, user_id: str, kundli_id: str, duration_days: int
) -> ThreeDChartAccess:
    """Create or extend the (user, kundli) access grant.

    Mirrors `_subscription_plan_apply_effect`'s rule: a repurchase before
    the current grant lapses extends from that future `expires_at`; a
    repurchase after it lapsed (or no row yet) resets the clock from now.
    Does not commit — the caller (`payment_service.resolve_if_due`)
    commits once after `apply_effect` returns.
    """
    now = datetime.now(timezone.utc)
    access = await _get_access_row(db, user_id, kundli_id, for_update=True)

    if access is None:
        access = ThreeDChartAccess(
            id=str(uuid.uuid4()),
            user_id=user_id,
            kundli_id=kundli_id,
            expires_at=now + timedelta(days=duration_days),
            active=True,
        )
        db.add(access)
        return access

    base = access.expires_at
    if base is not None and base.tzinfo is None:
        base = base.replace(tzinfo=timezone.utc)
    if base is None or base < now:
        base = now
    access.expires_at = base + timedelta(days=duration_days)
    access.active = True
    return access
