"""
FastAPI route handlers for chart generation endpoints.

Routes:
  POST /chart             — generate or return cached chart for a kundli
  GET  /chart/{kundli_id} — return most recently cached chart for a kundli
  GET  /divisional/{kundli_id}/{chart_name} — return a single divisional chart
  POST /geocode           — resolve a place name to lat/lng via Nominatim
"""
from __future__ import annotations

import logging
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import select, and_, desc
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import UserContext, get_current_user
from app.database import get_db
from app.models.kundli import Kundli
from app.models.chart_cache import ChartCache
from app.schemas.chart import (
    ChartRequest,
    ChartResponse,
    GeocodeRequest,
    GeocodeResponse,
)
from app.services.chart_service import generate_chart, CALC_VERSION
from app.services.geocoding import geocode_place
from app.services.payload_crypto import encrypt_payload


def _is_stale(chart_data: dict) -> bool:
    """True when a cached chart was produced by an older calculation version."""
    return chart_data.get("calc_version") != CALC_VERSION


def _encrypted_chart_response(chart_data: dict, kundli_id: str) -> Response:
    """Validate ``chart_data`` against ChartResponse, encrypt it, and wrap it
    in a raw binary Response — replaces FastAPI's response_model=ChartResponse
    auto-serialization, which would otherwise re-emit plaintext JSON."""
    payload = ChartResponse(**chart_data).model_dump(mode="json")
    blob = encrypt_payload(payload, aad=kundli_id.encode("utf-8"))
    return Response(content=blob, media_type="application/octet-stream")

logger = logging.getLogger(__name__)

router = APIRouter(tags=["chart"])


# ---------------------------------------------------------------------------
# POST /chart
# ---------------------------------------------------------------------------

@router.post("/chart")
async def post_chart(
    request: ChartRequest,
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Generate a chart for the given kundli.

    Computes ephemeris, Vedic divisional charts, Vimshottari Dasha, KP sublords,
    Chalit chart, and optionally transit positions. Results are cached in
    chart_cache; identical subsequent requests return the cached version.

    Returns 404 if the kundli does not exist.
    Returns 403 if the kundli belongs to another user.
    Returns 422 for validation errors (house_system not in ['P','W'], etc.).
    """
    # Ownership check (same 404-before-403 convention as GET /chart/{id}):
    # resolve the kundli first so a caller cannot probe or generate charts
    # for kundlis they do not own.
    result = await db.execute(select(Kundli).where(Kundli.id == request.kundli_id))
    kundli = result.scalar_one_or_none()
    if kundli is None:
        raise HTTPException(
            status_code=404, detail=f"Kundli not found: {request.kundli_id}"
        )
    if kundli.user_id != user.user_id and not user.is_admin:
        raise HTTPException(
            status_code=403,
            detail=(
                f"Kundli {request.kundli_id} does not belong to the requesting user"
            ),
        )

    try:
        chart_data = await generate_chart(
            kundli_id=request.kundli_id,
            house_system=request.house_system,
            transit_date=request.transit_date,
            db=db,
        )
    except ValueError as exc:
        msg = str(exc)
        if "not found" in msg.lower():
            raise HTTPException(status_code=404, detail=msg)
        raise HTTPException(status_code=422, detail=msg)

    return _encrypted_chart_response(chart_data, request.kundli_id)


# ---------------------------------------------------------------------------
# GET /chart/{kundli_id}
# ---------------------------------------------------------------------------

@router.get("/chart/{kundli_id}")
async def get_chart(
    kundli_id: str,
    house_system: str = Query(default="P", pattern="^[PW]$"),
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Return the most recently cached chart for a kundli + house_system.

    If no cache entry exists, generates the chart fresh.
    Returns 404 if the kundli does not exist.
    Returns 403 if the kundli belongs to another user.
    """
    # Check if kundli exists
    result = await db.execute(select(Kundli).where(Kundli.id == kundli_id))
    kundli = result.scalar_one_or_none()
    if kundli is None:
        raise HTTPException(status_code=404, detail=f"Kundli not found: {kundli_id}")
    if kundli.user_id != user.user_id and not user.is_admin:
        raise HTTPException(
            status_code=403,
            detail=f"Kundli {kundli_id} does not belong to the requesting user",
        )

    # Try to find the most recent cache entry for this kundli + house_system
    cache_result = await db.execute(
        select(ChartCache)
        .where(
            and_(
                ChartCache.kundli_id == kundli_id,
                ChartCache.house_system == house_system,
            )
        )
        .order_by(desc(ChartCache.created_at))
        .limit(1)
    )
    cached = cache_result.scalar_one_or_none()

    if cached is not None and not _is_stale(dict(cached.chart_data)):
        return _encrypted_chart_response(dict(cached.chart_data), kundli_id)

    # No cache (or stale version) — generate fresh
    try:
        chart_data = await generate_chart(
            kundli_id=kundli_id,
            house_system=house_system,
            transit_date=None,
            db=db,
        )
    except ValueError as exc:
        msg = str(exc)
        if "not found" in msg.lower():
            raise HTTPException(status_code=404, detail=msg)
        raise HTTPException(status_code=422, detail=msg)

    return _encrypted_chart_response(chart_data, kundli_id)


# ---------------------------------------------------------------------------
# GET /divisional/{kundli_id}/{chart_name}
# ---------------------------------------------------------------------------

@router.get("/divisional/{kundli_id}/{chart_name}")
async def get_divisional_chart(
    kundli_id: str,
    chart_name: str,
    house_system: str = Query(default="P", pattern="^[PW]$"),
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Return a single divisional chart from cached chart data.

    chart_name should be one of: D1, D2, D3, D4, D7, D9, D10, D12, D16,
    D20, D24, D30, D40, D45, D60.

    Returns 404 if the kundli does not exist or no cache exists.
    Returns 404 if the requested chart_name is not in the cached data.
    Returns 403 if the kundli belongs to another user.
    """
    # Check kundli exists
    kundli_result = await db.execute(select(Kundli).where(Kundli.id == kundli_id))
    kundli = kundli_result.scalar_one_or_none()
    if kundli is None:
        raise HTTPException(status_code=404, detail=f"Kundli not found: {kundli_id}")
    if kundli.user_id != user.user_id and not user.is_admin:
        raise HTTPException(
            status_code=403,
            detail=f"Kundli {kundli_id} does not belong to the requesting user",
        )

    # Fetch most recent natal cache entry
    cache_result = await db.execute(
        select(ChartCache)
        .where(
            and_(
                ChartCache.kundli_id == kundli_id,
                ChartCache.house_system == house_system,
            )
        )
        .order_by(desc(ChartCache.created_at))
        .limit(1)
    )
    cached = cache_result.scalar_one_or_none()

    if cached is None or _is_stale(dict(cached.chart_data)):
        # Generate the chart and cache it
        try:
            chart_data = await generate_chart(
                kundli_id=kundli_id,
                house_system=house_system,
                transit_date=None,
                db=db,
            )
        except ValueError as exc:
            msg = str(exc)
            if "not found" in msg.lower():
                raise HTTPException(status_code=404, detail=msg)
            raise HTTPException(status_code=422, detail=msg)
    else:
        chart_data = dict(cached.chart_data)

    divisional_charts = chart_data.get("divisional_charts", {})
    chart_name_upper = chart_name.upper()

    if chart_name_upper not in divisional_charts:
        valid_names = list(divisional_charts.keys())
        raise HTTPException(
            status_code=404,
            detail=f"Divisional chart {chart_name!r} not found. Valid names: {valid_names}",
        )

    return {
        "kundli_id": kundli_id,
        "chart_name": chart_name_upper,
        "planets": divisional_charts[chart_name_upper],
    }


# ---------------------------------------------------------------------------
# POST /geocode
# ---------------------------------------------------------------------------

@router.post("/geocode", response_model=GeocodeResponse)
async def post_geocode(request: GeocodeRequest):
    """
    Resolve a place name to geographic coordinates using Nominatim.

    Returns lat, lng, and display_name from the first Nominatim result.
    Returns 422 if Nominatim finds no results for the place string.
    """
    try:
        lat, lng, display_name = await geocode_place(request.place)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    except Exception as exc:
        logger.error("Geocoding error for %r: %s", request.place, exc)
        raise HTTPException(status_code=502, detail=f"Geocoding service error: {exc}")

    return GeocodeResponse(lat=lat, lng=lng, display_name=display_name)
