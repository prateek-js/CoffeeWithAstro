"""
FastAPI route handlers for the premium timeline-based transit chart
(TASK-035) — a deliberate clone of `three_d_chart.py` (TASK-014/015).

Routes:
  GET /transit-timeline/access/{kundli_id} — access-check for a kundli's
  transit timeline: whether the caller can view it (Premium tier or an
  active purchased grant), plus the singleton pricing config so the
  frontend can render an upsell without a second round-trip.

  GET/PATCH /admin/transit-timeline-config — ADMIN only, view/edit the
  singleton pricing config. `require_admin` is a local copy of the pattern
  in app/routers/credit_packs.py — there is no shared dependency module in
  this codebase.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import UserContext, get_current_user
from app.database import get_db
from app.models.kundli import Kundli
from app.schemas.transit_timeline import (
    TransitTimelineAccessResponse,
    TransitTimelineConfigResponse,
    TransitTimelineConfigUpdate,
)
from app.services import transit_timeline_service

router = APIRouter(tags=["transit_timeline"])

ADMIN_ROLE = "ADMIN"


async def require_admin(
    user: UserContext = Depends(get_current_user),
) -> UserContext:
    """Dependency that rejects non-ADMIN callers with 403."""
    if user.role != ADMIN_ROLE:
        raise HTTPException(status_code=403, detail="Admin role required")
    return user


@router.get(
    "/transit-timeline/access/{kundli_id}",
    response_model=TransitTimelineAccessResponse,
)
async def get_transit_timeline_access(
    kundli_id: str,
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Return the caller's access status for a kundli's transit timeline.

    Returns 404 if the kundli does not exist.
    Returns 403 if the kundli belongs to another user.
    """
    # Ownership check (same 404-before-403 convention as GET /chart/{id}).
    result = await db.execute(select(Kundli).where(Kundli.id == kundli_id))
    kundli = result.scalar_one_or_none()
    if kundli is None:
        raise HTTPException(status_code=404, detail=f"Kundli not found: {kundli_id}")
    if kundli.user_id != user.user_id and not user.is_admin:
        raise HTTPException(
            status_code=403,
            detail=f"Kundli {kundli_id} does not belong to the requesting user",
        )

    if user.is_admin:
        config = await transit_timeline_service.get_config(db)
        return TransitTimelineAccessResponse(
            has_access=True,
            expires_at=None,
            price_in_rupees=config.price_in_rupees,
            duration_days=config.duration_days,
            is_premium=True,
        )

    status = await transit_timeline_service.get_access_status(db, user.user_id, kundli_id)
    config = await transit_timeline_service.get_config(db)

    return TransitTimelineAccessResponse(
        has_access=status.has_access,
        expires_at=status.expires_at,
        price_in_rupees=config.price_in_rupees,
        duration_days=config.duration_days,
        is_premium=status.is_premium,
    )


@router.get(
    "/admin/transit-timeline-config",
    response_model=TransitTimelineConfigResponse,
)
async def get_admin_transit_timeline_config(
    admin: UserContext = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Return the singleton pricing config. ADMIN only."""
    return await transit_timeline_service.get_config(db)


@router.patch(
    "/admin/transit-timeline-config",
    response_model=TransitTimelineConfigResponse,
)
async def update_admin_transit_timeline_config(
    data: TransitTimelineConfigUpdate,
    admin: UserContext = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Partially update the singleton pricing config. ADMIN only."""
    config = await transit_timeline_service.get_config(db)
    return await transit_timeline_service.update_config(db, config, data)
