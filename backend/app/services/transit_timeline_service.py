"""
Business logic for the premium timeline-based transit chart (TASK-035).

A deliberate clone of `three_d_chart_service` (TASK-013), not a shared
abstraction — the task's own scoping note confirmed this codebase uses a
hardcoded per-feature pricing singleton rather than a generic
pricing-config framework.

Config is a dual-mirrored singleton row (`TransitTimelineConfig`, id=
"singleton") read here rather than a hardcoded constant, so an admin can
change price/duration without a deploy. Access is granted per-(user,
kundli) via `TransitTimelineAccess`, following the exact
extend-if-future/reset-if-lapsed rule `grant_access` in
`three_d_chart_service` uses — a repurchase before the current grant
lapses extends it; a repurchase after it lapsed resets the clock from
now.

Premium subscribers get access for free (no `TransitTimelineAccess` row
needed) — `has_access` checks `subscription_service.get_subscription_tier`
first, same "OR" order as the 3D chart.
"""
from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.transit_timeline_access import TransitTimelineAccess
from app.models.transit_timeline_config import TransitTimelineConfig
from app.schemas.transit_timeline import TransitTimelineConfigUpdate
from app.services import subscription_service

CONFIG_ID = "singleton"
DEFAULT_PRICE_IN_RUPEES = 299
DEFAULT_DURATION_DAYS = 180


async def get_config(db: AsyncSession) -> TransitTimelineConfig:
    """Return the singleton pricing config, or an in-memory default if the
    seed row is somehow missing (never persisted here — the admin endpoint
    is the only writer)."""
    result = await db.execute(
        select(TransitTimelineConfig).where(TransitTimelineConfig.id == CONFIG_ID)
    )
    config = result.scalar_one_or_none()
    if config is not None:
        return config
    return TransitTimelineConfig(
        id=CONFIG_ID,
        price_in_rupees=DEFAULT_PRICE_IN_RUPEES,
        duration_days=DEFAULT_DURATION_DAYS,
    )


async def update_config(
    db: AsyncSession, config: TransitTimelineConfig, data: TransitTimelineConfigUpdate
) -> TransitTimelineConfig:
    """Apply a partial update to the singleton config (ADMIN only).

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
) -> Optional[TransitTimelineAccess]:
    stmt = select(TransitTimelineAccess).where(
        TransitTimelineAccess.user_id == user_id,
        TransitTimelineAccess.kundli_id == kundli_id,
    )
    if for_update:
        stmt = stmt.with_for_update()
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


@dataclass(frozen=True)
class AccessStatus:
    """Everything the access-check endpoint needs in one query pair —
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
    unexpired `TransitTimelineAccess` grant for this exact (user, kundli)
    pair is required."""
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
) -> TransitTimelineAccess:
    """Create or extend the (user, kundli) access grant.

    Ported verbatim from `three_d_chart_service.grant_access` (the task's
    explicit instruction): a repurchase before the current grant lapses
    extends from that future `expires_at`; a repurchase after it lapsed
    (or no row yet) resets the clock from now. Does not commit — the
    caller (`payment_service.resolve_if_due`) commits once after
    `apply_effect` returns.
    """
    now = datetime.now(timezone.utc)
    access = await _get_access_row(db, user_id, kundli_id, for_update=True)

    if access is None:
        access = TransitTimelineAccess(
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
