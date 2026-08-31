"""
FastAPI route handler for the Daily Brew deterministic profile endpoint.

Route:
  GET /daily-brew/{kundli_id} — assemble a deterministic "coffee roast
  profile" from a kundli's already-computed chart (Sun sign, Moon sign,
  current Vimshottari dasha lord, and classical Hora window). No AI call,
  no token quota consumed.
"""
from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import UserContext, get_current_user
from app.database import get_db
from app.models.kundli import Kundli
from app.schemas.daily_brew import DailyBrewResponse
from app.services.daily_brew_service import get_daily_brew_profile

logger = logging.getLogger(__name__)

router = APIRouter(tags=["daily-brew"])


@router.get("/daily-brew/{kundli_id}", response_model=DailyBrewResponse)
async def get_daily_brew(
    kundli_id: str,
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Return the Daily Brew profile for ``kundli_id``.

    The kundli must exist (404 otherwise) and belong to the requesting user
    (403 otherwise), following the same ownership-check pattern as
    POST /synastry.
    """
    result = await db.execute(select(Kundli).where(Kundli.id == kundli_id))
    kundli = result.scalar_one_or_none()
    if kundli is None:
        raise HTTPException(status_code=404, detail=f"Kundli not found: {kundli_id}")
    if kundli.user_id != user.user_id:
        raise HTTPException(
            status_code=403,
            detail=f"Kundli {kundli_id} does not belong to the requesting user",
        )

    try:
        profile = await get_daily_brew_profile(kundli_id=kundli_id, db=db)
    except ValueError as exc:
        msg = str(exc)
        if "not found" in msg.lower():
            raise HTTPException(status_code=404, detail=msg)
        raise HTTPException(status_code=422, detail=msg)

    return DailyBrewResponse(
        kundli_id=profile.kundli_id,
        generated_at=profile.generated_at,
        sun_sign=profile.sun_sign,
        roast_archetype=profile.roast_archetype,
        flavor_notes=profile.flavor_notes,
        moon_sign=profile.moon_sign,
        energy_weather=profile.energy_weather,
        mahadasha_lord=profile.mahadasha_lord,
        antardasha_lord=profile.antardasha_lord,
        planetary_governor=profile.planetary_governor,
        current_hora_planet=profile.current_hora_planet,
        current_hora_start=profile.current_hora_start,
        current_hora_end=profile.current_hora_end,
        hora_is_day=profile.hora_is_day,
        hora_fallback=profile.hora_fallback,
        auspicious_planet=profile.auspicious_planet,
        auspicious_window_start=profile.auspicious_window_start,
        auspicious_window_end=profile.auspicious_window_end,
        auspicious_window_is_current=profile.auspicious_window_is_current,
    )
