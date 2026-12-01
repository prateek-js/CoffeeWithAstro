"""
FastAPI route handlers for chart generation endpoints.

Routes:
  POST /chart             — generate or return cached chart for a kundli
  POST /chart/moment      — stateless chart for any date/time/coordinates
  GET  /chart/{kundli_id} — return most recently cached chart for a kundli
  GET  /divisional/{kundli_id}/{chart_name} — return a single divisional chart
  POST /geocode           — resolve a place name to lat/lng via Nominatim
"""
from __future__ import annotations

import logging
import re
from datetime import datetime
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import select, and_, desc
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import UserContext, get_current_user
from app.config import settings
from app.database import get_db
from app.models.kundli import Kundli
from app.models.chart_cache import ChartCache
from app.schemas.chart import (
    ChartRequest,
    ChartResponse,
    GeocodeRequest,
    GeocodeResponse,
    MomentChartRequest,
)
from app.services.chart_service import generate_chart, build_chart_payload, CALC_VERSION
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
# POST /chart/moment
# ---------------------------------------------------------------------------

def _moment_year_bounds() -> tuple[int, int]:
    """Year coverage of the bundled Swiss Ephemeris files.

    SE short files are 600-year chunks named ``sepl_NN.se1`` (planets) and
    ``semo_NN.se1`` (moon) covering 100*NN … 100*NN+599. The endpoint must
    reject years outside the files: beyond them pyswisseph either raises
    (missing file → 500) or silently falls back to the built-in Moshier
    ephemeris, whose positions drift from the SE-file values the saved-
    kundli charts use.

    Grouping rule — coverage is computed **per file type**, then
    intersected across types: a year is computable only if every type the
    chart computation needs covers it (planets AND moon), never if every
    file happens to. Grouping key is the filename prefix (``sepl_`` /
    ``semo_``); any other ``se*.se1`` prefix (asteroid files, ``seasm``,
    …) is excluded from the intersection rather than narrowing it — the
    computation does not read them. Intersecting per type keeps the range
    correct when the directory is widened: adding ``sepl_24`` +
    ``semo_24`` extends coverage to 2999 (a global intersection would
    collapse to an empty 2400..2399 and 422 every request), and adding
    only ``sepl_24`` leaves the moon bound (1800..2399) in charge.

    Falls back to a conservative hard-coded range when the files are absent
    (e.g. an environment that runs on the built-in Moshier ephemeris).
    """
    default_min, default_max = 1800, 2399
    ephe_dir = Path(settings.EPHE_PATH)
    if not ephe_dir.is_dir():
        return default_min, default_max
    # file type prefix → [century start, ...] of the files of that type
    starts_by_type: dict[str, list[int]] = {}
    for f in ephe_dir.glob("se*.se1"):
        m = re.fullmatch(r"(se[a-z]{2})_(\d+)\.se1", f.name)
        if m is None or m.group(1) not in ("sepl", "semo"):
            continue  # not a planets/moon file — irrelevant to the computation
        starts_by_type.setdefault(m.group(1), []).append(int(m.group(2)) * 100)
    if not starts_by_type:
        return default_min, default_max
    min_year = max(min(v) for v in starts_by_type.values())
    max_year = min(max(v) + 599 for v in starts_by_type.values())
    return min_year, max_year


MOMENT_MIN_YEAR, MOMENT_MAX_YEAR = _moment_year_bounds()


def _moment_chart_response(request: MomentChartRequest) -> Response:
    """Shared body of the moment route: validate the year against the
    bundled ephemeris coverage, compute the chart, encrypt it."""
    # Already format-validated by MomentChartRequest — parse to a real date
    # so non-zero-padded inputs ("2026-1-5") are handled, not sliced.
    parsed_date = datetime.strptime(request.date, "%Y-%m-%d").date()
    year = parsed_date.year
    if not MOMENT_MIN_YEAR <= year <= MOMENT_MAX_YEAR:
        raise HTTPException(
            status_code=422,
            detail=(
                f"Chart Lab supports years {MOMENT_MIN_YEAR}-{MOMENT_MAX_YEAR} "
                f"(the bundled Swiss Ephemeris files); got {year}"
            ),
        )

    # Civil (clock) time as entered — build_chart_payload converts it to UT
    # via the IANA timezone at the coordinates, exactly like the kundli path.
    time_parts = [int(p) for p in request.time.split(":")]
    birth_dt = datetime(
        year,
        parsed_date.month,
        parsed_date.day,
        time_parts[0],
        time_parts[1],
        time_parts[2] if len(time_parts) > 2 else 0,
    )

    try:
        chart_data = build_chart_payload(
            kundli_id="moment",
            birth_dt=birth_dt,
            lat=request.latitude,
            lon=request.longitude,
            house_system=request.house_system,
            transit_date=None,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    # "moment" is the AES additional-authenticated-data string the client
    # decrypts this response with (plan-specified; the endpoint has no real
    # kundli id to bind).
    return _encrypted_chart_response(chart_data, "moment")


@router.post("/chart/moment")
async def post_chart_moment(
    request: MomentChartRequest,
    user: UserContext = Depends(get_current_user),
):
    """
    Compute a chart for any date/time/coordinates — no kundli, nothing stored.

    Chart Lab entry point: a real Swiss Ephemeris chart (positions, cusps,
    divisionals, Vimshottari Dasha, KP, Chalit — the full payload) for any
    civil date/time and coordinates, interpreted in the IANA timezone at the
    coordinates. Unlike POST /chart this touches no kundli row and writes
    no chart_cache entry; the request is fully stateless.

    Returns application/octet-stream: the encrypted ChartResponse payload,
    bound to the AAD string "moment".

    Returns 401 without a valid session.
    Returns 422 for validation errors (malformed date/time, out-of-range
    coordinates, years outside the bundled ephemeris coverage).
    """
    return _moment_chart_response(request)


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
