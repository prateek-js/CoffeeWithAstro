"""
FastAPI route handler for the Daily Brew deterministic profile and Panchang/Barometer endpoints.
"""
from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import UserContext, get_current_user
from app.database import get_db
from app.models.kundli import Kundli
from app.schemas.daily_brew import DailyBrewResponse, PanchangResponse, EnergyBarometers
from app.schemas.moon_cycle import MoonCycleResponse, CurrentMoonPhase, UpcomingMoonPhase
from app.services.daily_brew_service import get_daily_brew_profile
from app.services.chart_service import generate_chart
from app.astro.ephemeris import get_julian_day
from app.astro.panchang import calculate_panchang, calculate_energy_barometers
from app.astro.moon_phase import get_current_moon_phase, get_upcoming_moon_phases
from app.astro import hora

logger = logging.getLogger(__name__)

router = APIRouter(tags=["daily-brew"])


@router.get("/daily-brew/panchang", response_model=PanchangResponse)
async def get_daily_brew_panchang(
    kundli_id: str,
    date: Optional[str] = None,
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Compute Tithi, Nakshatra, Yoga, current Hora, and Energy Barometers
    for a given date and location based on the kundli.
    """
    result = await db.execute(select(Kundli).where(Kundli.id == kundli_id))
    kundli = result.scalar_one_or_none()
    if kundli is None:
        raise HTTPException(status_code=404, detail=f"Kundli not found: {kundli_id}")
    if kundli.user_id != user.user_id and not user.is_admin:
        raise HTTPException(
            status_code=403,
            detail=f"Kundli {kundli_id} does not belong to the requesting user",
        )

    if date:
        try:
            target_dt = datetime.fromisoformat(date)
            if target_dt.tzinfo is None:
                target_dt = target_dt.replace(tzinfo=timezone.utc)
        except ValueError:
            raise HTTPException(
                status_code=422,
                detail=f"Invalid date format: {date}. Must be ISO 8601 (YYYY-MM-DD or YYYY-MM-DDTHH:MM:SSZ)"
            )
    else:
        target_dt = datetime.now(timezone.utc)

    transit_date_str = target_dt.date().isoformat()

    try:
        chart = await generate_chart(
            kundli_id=kundli_id,
            house_system="P",
            transit_date=transit_date_str,
            db=db,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    natal_planets = chart.get("planets", [])
    transit_planets = chart.get("transit_planets", [])

    if not transit_planets:
        raise HTTPException(
            status_code=422,
            detail="Transit positions could not be computed for the requested date"
        )

    t_sun = next((p for p in transit_planets if p.get("name") == "Sun"), None)
    t_moon = next((p for p in transit_planets if p.get("name") == "Moon"), None)

    if t_sun is None or t_moon is None:
        raise HTTPException(
            status_code=422,
            detail="Sun/Moon transit positions not found in computed chart"
        )

    sun_lon = float(t_sun.get("longitude", 0.0))
    moon_lon = float(t_moon.get("longitude", 0.0))

    panchang = calculate_panchang(sun_lon, moon_lon)
    barometers = calculate_energy_barometers(transit_planets, natal_planets)

    lat = kundli.latitude
    lon = kundli.longitude
    if lat is None or lon is None:
        raise HTTPException(
            status_code=422,
            detail="Kundli birth location coordinates are missing"
        )

    current_hora = hora.get_current_hora(target_dt, lat, lon)

    return PanchangResponse(
        kundli_id=kundli_id,
        date=target_dt,
        tithi=panchang["tithi"],
        tithi_num=panchang["tithi_num"],
        nakshatra=panchang["nakshatra"],
        nakshatra_num=panchang["nakshatra_num"],
        yoga=panchang["yoga"],
        yoga_num=panchang["yoga_num"],
        current_hora=current_hora.planet,
        hora_start=current_hora.start,
        hora_end=current_hora.end,
        energy_barometers=EnergyBarometers(
            focus=barometers["focus"],
            creativity=barometers["creativity"],
            serenity=barometers["serenity"],
            vitality=barometers["vitality"]
        )
    )


@router.get("/daily-brew/moon-cycle", response_model=MoonCycleResponse)
async def get_moon_cycle(
    date: Optional[str] = None,
    user: UserContext = Depends(get_current_user),
):
    """
    Compute the current Moon phase and the next occurrence of each of the
    four primary phases (New Moon, First Quarter, Full Moon, Last Quarter).

    Global and kundli-independent: geocentric Sun/Moon sidereal longitudes
    only, so no kundli lookup or ownership check is needed here.
    """
    if date:
        try:
            target_dt = datetime.fromisoformat(date)
            if target_dt.tzinfo is None:
                target_dt = target_dt.replace(tzinfo=timezone.utc)
        except ValueError:
            raise HTTPException(
                status_code=422,
                detail=f"Invalid date format: {date}. Must be ISO 8601 (YYYY-MM-DD or YYYY-MM-DDTHH:MM:SSZ)"
            )
    else:
        target_dt = datetime.now(timezone.utc)

    jd = get_julian_day(target_dt, 0.0, 0.0)
    current_phase = get_current_moon_phase(jd)
    upcoming_phases = get_upcoming_moon_phases(jd)

    return MoonCycleResponse(
        date=target_dt,
        current_phase=CurrentMoonPhase(**current_phase),
        upcoming_phases=[UpcomingMoonPhase(**phase) for phase in upcoming_phases],
    )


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
    if kundli.user_id != user.user_id and not user.is_admin:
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
