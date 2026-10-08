"""
Builds the dual-lens (Lagna + Moon) transit snapshot for one instant.

Natal data (baselines, planet signs, dasha tree) comes from the cache-backed
`generate_chart`; only the transit positions are computed per call, with the
same sidereal Lahiri Swiss Ephemeris path as the rest of the app. The pure
rules live in `app.astro.transit_lenses`.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, Mapping

import swisseph as swe
from sqlalchemy.ext.asyncio import AsyncSession

from app.astro.ephemeris import get_julian_day, get_planet_positions
from app.astro.transit_lenses import (
    BAV_PLANETS,
    TRANSIT_PLANETS,
    active_dasha_lords,
    bav_score,
    check_vedha,
    classify_conflict,
    compute_natal_bav,
    get_house_from_lagna,
    get_house_from_moon,
    is_favorable,
)
from app.schemas.transit_snapshot import TransitSnapshotResponse
from app.services.chart_service import generate_chart

_NODES = ("rahu", "ketu")


def _natal_sign_map(chart: Mapping[str, Any]) -> Dict[str, int]:
    """Natal sign id (1-12) of each BAV contributor, Lagna included."""
    signs = {
        p["name"].lower(): int(p["sign_index"]) + 1
        for p in chart["planets"]
        if p["name"].lower() in BAV_PLANETS
    }
    signs["lagna"] = int(chart["natal_baselines"]["lagna_sign_id"])
    return signs


def build_snapshot(chart: Mapping[str, Any], timestamp: int) -> TransitSnapshotResponse:
    """Assemble the snapshot from a natal chart dict (pure apart from ephemeris)."""
    baselines = chart["natal_baselines"]
    lagna_sign = int(baselines["lagna_sign_id"])
    moon_sign = int(baselines["moon_sign_id"])

    at = datetime.fromtimestamp(timestamp, tz=timezone.utc)
    jd = get_julian_day(at, 0.0, 0.0)
    positions = {
        p.name.lower(): p
        for p in get_planet_positions(jd, swe.SIDM_LAHIRI)
        if p.name.lower() in TRANSIT_PLANETS
    }

    bav = compute_natal_bav(_natal_sign_map(chart))
    maha_lord, antar_lord = active_dasha_lords(chart.get("dashas"), at)

    signs = {name: p.sign_index + 1 for name, p in positions.items()}
    houses_from_moon = {
        name: get_house_from_moon(sign, moon_sign) for name, sign in signs.items()
    }

    transits: Dict[str, Dict[str, Any]] = {}
    for name in TRANSIT_PLANETS:
        p = positions[name]
        sign = signs[name]
        house_lagna = get_house_from_lagna(sign, lagna_sign)
        house_moon = houses_from_moon[name]
        vedha = check_vedha(name, house_moon, houses_from_moon)
        lagna_fav = is_favorable(name, house_lagna)
        moon_fav = is_favorable(name, house_moon)

        dasha_role = None
        if name == maha_lord:
            dasha_role = "maha"
        elif name == antar_lord:
            dasha_role = "antar"

        transits[name] = {
            "current_sign_id": sign,
            "house_from_lagna": house_lagna,
            "house_from_moon": house_moon,
            "is_retrograde": False if name in _NODES else bool(p.retrograde),
            "longitude": p.longitude,
            "degree_in_sign": p.degree_in_sign,
            "bav_score": bav_score(bav, name, sign),
            "vedha": {
                "is_blocked": vedha.is_blocked,
                "vedha_house": vedha.vedha_house,
                "blocked_by": vedha.blocked_by,
            },
            "dasha_role": dasha_role,
            "interpretation": {
                "lagna_favorable": lagna_fav,
                "moon_favorable": moon_fav,
                "conflict": classify_conflict(lagna_fav, moon_fav),
            },
        }

    return TransitSnapshotResponse(
        timestamp=timestamp,
        baselines={
            "lagna_sign_id": lagna_sign,
            "moon_sign_id": moon_sign,
            "lagna_degree": baselines["lagna_degree"],
            "moon_degree": baselines["moon_degree"],
        },
        dasha={"maha_lord": maha_lord, "antar_lord": antar_lord},
        transits=transits,
    )


async def get_transit_snapshot(
    kundli_id: str, house_system: str, timestamp: int, db: AsyncSession
) -> TransitSnapshotResponse:
    """Natal chart from cache (computed once), plus the per-instant transits."""
    chart = await generate_chart(
        kundli_id=kundli_id, house_system=house_system, transit_date=None, db=db
    )
    return build_snapshot(chart, timestamp)
