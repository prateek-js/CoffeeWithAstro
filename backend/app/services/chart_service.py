"""
Chart generation orchestration service.

Coordinates all computation modules (ephemeris, Vedic, KP) to produce a
unified chart dict, caches it in the chart_cache table, and returns it.
"""
from __future__ import annotations

import json
import logging
import uuid
from datetime import datetime, date, timedelta, timezone
from typing import Any, Dict, Optional
from zoneinfo import ZoneInfo

import swisseph as swe
from sqlalchemy import select, and_
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.kundli import Kundli
from app.models.chart_cache import ChartCache
from app.astro.ephemeris import (
    get_julian_day,
    get_planet_positions_with_location,
    get_house_cusps,
    get_house_cusps_sidereal,
)
from app.astro.vedic import (
    compute_divisional_charts,
    compute_vimshottari_dasha,
    compute_chalit_chart,
)
from app.astro.kp import (
    compute_kp_cusps,
    compute_kp_planet_sublords,
    compute_kp_significators,
)
from app.services.geocoding import geocode_place
from app.astro.dignity import compute_dignity
from app.astro.jaimini import compute_jaimini
from app.astro.karakas import compute_chara_karakas
from app.astro.sade_sati import compute_saturn_periods

logger = logging.getLogger(__name__)

# Bump when chart computation logic changes (formulas, ayanamsa, timezone
# handling, …).  Cached rows stored with an older version are recomputed
# instead of served.  v2: classical varga rules.  v3: civil-time (IST-style)
# interpretation of birth time via IANA timezone lookup — replaces v2's LMT.
# v4: adds chara_karaka (Atmakaraka/Amatyakaraka) to the D-1 planets list.
# v5: adds natal_baselines (lagna + moon sign/degree) for the transit snapshot.
# v6: Vimshottari balance-dasha sub-periods keep true lengths (clipped at birth,
# not compressed); dasha dates reported in the birth place's local calendar date.
# Also adds saturn_periods (lifetime Sade Sati cycles + Dhaiya windows).
# v7: adds the `jaimini` block (7 chara karakas, rashi drishti, karakamsa, Chara Dasha).
CALC_VERSION = 7

# ---------------------------------------------------------------------------
# Chart cache lookup: (kundli_id, house_system, cache_date, calc_version)
# ---------------------------------------------------------------------------
# cache_date is datetime(1970, 1, 1) for natal charts or the parsed transit
# date (datetime) for transit charts.  This matches the unique constraint on
# the chart_cache DB table (calc_version is embedded in chart_data, not a
# column, so the unique key stays untouched).


def _is_combust(planet_name: str, planet_lon: float, sun_lon: Optional[float]) -> bool:
    if sun_lon is None or planet_name in ("Sun", "Rahu", "Ketu", "Ascendant"):
        return False
    diff = abs(planet_lon - sun_lon) % 360.0
    sep = min(diff, 360.0 - diff)
    return sep <= 8.0


def _planet_data_to_dict(
    planet,
    chara_karakas: Optional[Dict[str, str]] = None,
    sun_lon: Optional[float] = None,
) -> Dict[str, Any]:
    """Convert a PlanetData dataclass instance to a plain dict."""
    dignity = compute_dignity(planet.name, planet.sign_index, planet.degree_in_sign)
    is_combust = _is_combust(planet.name, planet.longitude, sun_lon)
    return {
        "planet_id": planet.planet_id,
        "name": planet.name,
        "longitude": planet.longitude,
        "sign_index": planet.sign_index,
        "sign_name": planet.sign_name,
        "degree_in_sign": planet.degree_in_sign,
        "nakshatra_index": planet.nakshatra_index,
        "nakshatra_name": planet.nakshatra_name,
        "pada": planet.pada,
        "retrograde": False if planet.name in ("Rahu", "Ketu", "Ascendant") else planet.retrograde,
        "speed": planet.speed,
        "dignity": dignity,
        "is_combust": is_combust,
        "chara_karaka": chara_karakas.get(planet.name) if chara_karakas else None,
    }


def _house_cusp_data_to_dict(house_data) -> Dict[str, Any]:
    """Convert a HouseCuspData dataclass instance to a plain dict."""
    return {
        "cusps": house_data.cusps,
        "ascendant": house_data.ascendant,
        "mc": house_data.mc,
        "house_system": house_data.house_system,
        "fallback": house_data.fallback,
    }


def _divisional_charts_to_dict(
    divisional: Dict[str, list]
) -> Dict[str, list]:
    """Serialise the divisional chart output to plain dicts."""
    res = {}
    for chart_name, planets in divisional.items():
        sun = next((p for p in planets if getattr(p, "name", None) == "Sun"), None)
        sun_lon = getattr(sun, "longitude", None) if sun else None
        res[chart_name] = [_planet_data_to_dict(p, None, sun_lon) for p in planets]
    return res


def _build_datetime_from_kundli(kundli: Kundli) -> datetime:
    """
    Construct a naive datetime from the kundli's dateOfBirth and timeOfBirth.

    dateOfBirth is a timezone-aware DateTime (PostgreSQL TIMESTAMPTZ); we take
    only the date portion.  timeOfBirth is a String like "23:36" or "23:36:00".
    The result is the naive **civil (clock) time** as entered — converted to
    UT by ``_civil_to_utc`` using the IANA timezone resolved at the birth
    coordinates.
    """
    dob = kundli.date_of_birth
    tob_str = kundli.time_of_birth.strip()

    # Parse the time string: support "HH:MM" and "HH:MM:SS"
    parts = tob_str.split(":")
    hour = int(parts[0])
    minute = int(parts[1]) if len(parts) > 1 else 0
    second = int(parts[2]) if len(parts) > 2 else 0

    # Use date portion of dateOfBirth + parsed time
    birth_date = dob.date() if hasattr(dob, "date") else dob
    return datetime(birth_date.year, birth_date.month, birth_date.day, hour, minute, second)


def _lmt_to_utc(birth_dt: datetime, longitude: float) -> datetime:
    """
    Convert local mean time at the birth longitude to UTC.

    Kept as a fallback for birthplaces whose IANA timezone cannot be
    resolved (timezonefinder miss).  Converts as:
      UT = LMT − (longitude / 15) hours   (east positive)
    """
    offset_hours = longitude / 15.0
    return birth_dt - timedelta(hours=offset_hours)


_timezonefinder_instance: Optional[Any] = None


def _resolve_timezone(lat: float, lon: float) -> Optional[str]:
    """
    Resolve the IANA timezone name at the birth coordinates.

    Returns None when the lookup fails (missing coordinates, coordinates in
    international waters, or timezonefinder unavailable) — callers fall back
    to LMT in that case.
    """
    global _timezonefinder_instance
    try:
        if _timezonefinder_instance is None:
            from timezonefinder import TimezoneFinder
            _timezonefinder_instance = TimezoneFinder()
        return _timezonefinder_instance.timezone_at(lat=lat, lng=lon)
    except Exception as exc:
        logger.warning("Timezone lookup failed for (%s, %s): %s", lat, lon, exc)
        return None


def _civil_to_utc(birth_dt: datetime, lat: float, lon: float) -> tuple[datetime, Optional[str]]:
    """
    Interpret the birth datetime as **civil (legal/clock) time** at the birth
    place and convert it to UTC.

    Birth times are recorded on certificates as civil time in the local
    political timezone (IST for India, PST/PDT for California, …) — which is
    what users expect to paste.  The timezone is resolved from the birth
    coordinates via timezonefinder and applied through IANA's ``zoneinfo``
    rules, which carry the full historical offset record: e.g. births in
    India before 1955 correctly resolve to Calcutta Time (+5:53:28), and
    births in DST-observing countries get the right seasonal offset.

    Returns ``(utc_naive_datetime, timezone_name)``.  Falls back to LMT
    (``UT = LMT − longitude/15``) only when the timezone cannot be resolved,
    and reports that fallback via the returned timezone name (None).
    """
    tz_name = _resolve_timezone(lat, lon)
    if tz_name is None:
        return _lmt_to_utc(birth_dt, lon), None
    local_dt = birth_dt.replace(tzinfo=ZoneInfo(tz_name))
    utc_dt = local_dt.astimezone(timezone.utc).replace(tzinfo=None)
    return utc_dt, tz_name


def build_chart_payload(
    *,
    kundli_id: str,
    birth_dt: datetime,
    lat: float,
    lon: float,
    house_system: str,
    transit_date: Optional[str],
) -> Dict[str, Any]:
    """
    Compute the full chart payload for a kundli — pure computation.

    This is steps 4-12 of ``generate_chart`` (positions, cusps, divisionals,
    dasha, chalit, KP, transit, serialisation) extracted so alternate
    entry points can compute a chart without a database round-trip or the
    chart cache.  Performs NO database access and NO caching.

    Args:
        kundli_id:    Primary key of the Kundli record (embedded verbatim in
                      the returned payload).
        birth_dt:     Naive **civil (clock) time** as entered — converted to
                      UT here via ``_civil_to_utc``.
        lat:          Birth latitude  (degrees, positive = North).
        lon:          Birth longitude (degrees, positive = East).
        house_system: 'P' (Placidus) or 'W' (Whole Sign).
        transit_date: Optional ISO date string "YYYY-MM-DD" for transit chart.

    Returns:
        Dict containing all chart keys (see ChartResponse schema).
    """
    # ------------------------------------------------------------------
    # Step 4: Julian Day from the civil birth time
    # ------------------------------------------------------------------
    # Birth time is entered as civil (clock) time in the place's political
    # timezone (IST for India); convert to UT before the ephemeris lookup.
    birth_dt_utc, birth_tz = _civil_to_utc(birth_dt, lat, lon)
    jd = get_julian_day(birth_dt_utc, lat, lon)

    # ------------------------------------------------------------------
    # Step 5: Planetary positions with Lahiri ayanamsa
    # ------------------------------------------------------------------
    planets_lahiri = get_planet_positions_with_location(
        jd, swe.SIDM_LAHIRI, lat, lon
    )

    # ------------------------------------------------------------------
    # Step 6: House cusps for requested system
    # ------------------------------------------------------------------
    # Tropical cusps are returned to the caller in the ChartResponse.
    house_cusp_data = get_house_cusps(jd, lat, lon, house_system)

    # Sidereal (Lahiri) Placidus cusps for Chalit chart computation.
    # Chalit compares planet longitudes (sidereal) against house boundaries,
    # so both must be on the same sidereal coordinate system.
    if house_system == "P":
        placidus_cusp_data_sidereal = get_house_cusps_sidereal(
            jd, lat, lon, "P", swe.SIDM_LAHIRI
        )
    else:
        placidus_cusp_data_sidereal = get_house_cusps_sidereal(
            jd, lat, lon, "P", swe.SIDM_LAHIRI
        )

    # ------------------------------------------------------------------
    # Step 7: Divisional charts
    # ------------------------------------------------------------------
    divisional = compute_divisional_charts(planets_lahiri, ayanamsa_offset=0.0)

    # ------------------------------------------------------------------
    # Step 8: Vimshottari Dasha
    # ------------------------------------------------------------------
    # Moon is always at index 1 in PLANET_NAMES_ORDERED
    moon_planet = next(p for p in planets_lahiri if p.name == "Moon")
    dashas = compute_vimshottari_dasha(
        moon_planet.longitude, birth_dt_utc, utc_offset=birth_dt - birth_dt_utc
    )

    # ------------------------------------------------------------------
    # Step 9: Chalit chart
    # ------------------------------------------------------------------
    # Use sidereal Lahiri cusps to match the sidereal planet longitudes in
    # planets_lahiri (Ascendant included).
    chalit = compute_chalit_chart(placidus_cusp_data_sidereal, planets_lahiri)

    # ------------------------------------------------------------------
    # Step 10: KP — recompute with Krishnamurti ayanamsa
    # ------------------------------------------------------------------
    # get_planet_positions_with_location now uses get_house_cusps_sidereal
    # internally, so the Ascendant in planets_kp is already sidereal (KP).
    planets_kp = get_planet_positions_with_location(
        jd, swe.SIDM_KRISHNAMURTI, lat, lon
    )
    # Use sidereal cusps (Krishnamurti ayanamsa) for KP sublord lookups.
    # get_house_cusps() returns tropical longitudes; get_house_cusps_sidereal()
    # applies FLG_SIDEREAL so cusps match the sidereal planet longitudes above.
    kp_cusp_data = get_house_cusps_sidereal(jd, lat, lon, "P", swe.SIDM_KRISHNAMURTI)

    kp_cusps = compute_kp_cusps(kp_cusp_data)
    kp_planet_sublords = compute_kp_planet_sublords(planets_kp)
    kp_significators = compute_kp_significators(kp_cusps, planets_kp, kp_cusp_data)

    # ------------------------------------------------------------------
    # Step 11: Transit positions (optional)
    # ------------------------------------------------------------------
    transit_planets = None
    if transit_date:
        try:
            t_parts = [int(p) for p in transit_date.split("-")]
            transit_dt = datetime(t_parts[0], t_parts[1], t_parts[2], 12, 0, 0)
        except (ValueError, IndexError) as exc:
            raise ValueError(f"Invalid transit_date: {transit_date!r}: {exc}")
        jd_transit = get_julian_day(transit_dt, lat, lon)
        transit_planet_list = get_planet_positions_with_location(
            jd_transit, swe.SIDM_LAHIRI, lat, lon
        )
        transit_sun = next((p for p in transit_planet_list if p.name == "Sun"), None)
        transit_sun_lon = transit_sun.longitude if transit_sun else None
        transit_planets = [_planet_data_to_dict(p, None, transit_sun_lon) for p in transit_planet_list]

    # ------------------------------------------------------------------
    # Step 12: Serialise all results
    # ------------------------------------------------------------------
    # Convert kp_significators int keys to strings for JSON serialisation
    kp_sig_serialised = {str(k): v for k, v in kp_significators.items()}

    # Atmakaraka/Amatyakaraka are a D-1 (Rashi) concept only — computed from
    # the real degree_in_sign values in planets_lahiri, not the synthetic
    # (zeroed) degrees used in divisional_charts["D1"].
    chara_karakas = compute_chara_karakas(planets_lahiri)
    sun_planet = next((p for p in planets_lahiri if p.name == "Sun"), None)
    sun_lon = sun_planet.longitude if sun_planet else None

    # The Ascendant entry is already sidereal (Lahiri); its sign is the same
    # under Placidus and Whole Sign, so one baseline serves both house systems.
    ascendant_planet = next(p for p in planets_lahiri if p.name == "Ascendant")
    natal_baselines = {
        "lagna_sign_id": ascendant_planet.sign_index + 1,
        "lagna_degree": ascendant_planet.degree_in_sign,
        "moon_sign_id": moon_planet.sign_index + 1,
        "moon_degree": moon_planet.degree_in_sign,
    }

    chart_data: Dict[str, Any] = {
        "kundli_id": kundli_id,
        "house_system": house_cusp_data.house_system,
        "calc_version": CALC_VERSION,
        "birth_timezone": birth_tz,
        "natal_baselines": natal_baselines,
        "saturn_periods": compute_saturn_periods(moon_planet.sign_index, birth_dt.date()),
        "jaimini": compute_jaimini(
            planets_lahiri, birth_dt_utc, utc_offset=birth_dt - birth_dt_utc
        ),
        "planets": [_planet_data_to_dict(p, chara_karakas, sun_lon) for p in planets_lahiri],
        "house_cusps": _house_cusp_data_to_dict(house_cusp_data),
        "divisional_charts": _divisional_charts_to_dict(divisional),
        "dashas": dashas,
        "kp_cusps": kp_cusps,
        "kp_planet_sublords": kp_planet_sublords,
        "kp_significators": kp_sig_serialised,
        "chalit": chalit,
    }

    if transit_planets is not None:
        chart_data["transit_planets"] = transit_planets

    # Include fallback warning if Placidus fell back to Whole Sign
    if house_cusp_data.fallback:
        chart_data["warning"] = "placidus_fallback"
        chart_data["actual_house_system"] = "W"

    return chart_data


async def generate_chart(
    kundli_id: str,
    house_system: str,
    transit_date: Optional[str],
    db: AsyncSession,
) -> Dict[str, Any]:
    """
    Generate (or return cached) chart data for a kundli.

    Steps:
    1. Fetch the kundli from the database; raise 404 if not found.
    2. Geocode the place of birth if coordinates are not yet stored; persist them.
    3. Check chart_cache for a matching entry; return cached data if found.
    4. Compute the chart payload via ``build_chart_payload`` (planetary
       positions, house cusps, divisional charts, Vimshottari Dasha, Chalit,
       KP positions/cusps, optional transit positions, serialisation).
    5. Serialise, cache, and return.

    Args:
        kundli_id:    Primary key of the Kundli record.
        house_system: 'P' (Placidus) or 'W' (Whole Sign).
        transit_date: Optional ISO date string "YYYY-MM-DD" for transit chart.
        db:           SQLAlchemy async session.

    Returns:
        Dict containing all chart keys (see ChartResponse schema).

    Raises:
        ValueError: With a 404-style message when the kundli is not found.
    """
    # ------------------------------------------------------------------
    # Step 1: Fetch kundli
    # ------------------------------------------------------------------
    result = await db.execute(select(Kundli).where(Kundli.id == kundli_id))
    kundli = result.scalar_one_or_none()
    if kundli is None:
        raise ValueError(f"Kundli not found: {kundli_id}")

    # ------------------------------------------------------------------
    # Step 2: Geocode if coordinates are missing
    # ------------------------------------------------------------------
    lat = kundli.latitude
    lon = kundli.longitude

    if lat is None or lon is None:
        logger.info("Geocoding place: %s for kundli %s", kundli.place_of_birth, kundli_id)
        try:
            lat, lon, _display = await geocode_place(kundli.place_of_birth)
            kundli.latitude = lat
            kundli.longitude = lon
            await db.commit()
            logger.info("Geocoded %s → (%.4f, %.4f)", kundli.place_of_birth, lat, lon)
        except Exception as exc:
            logger.warning("Geocoding failed for %r: %s", kundli.place_of_birth, exc)
            raise ValueError(
                f"Could not geocode place of birth {kundli.place_of_birth!r}: {exc}"
            )

    # ------------------------------------------------------------------
    # Step 3: Check cache
    # ------------------------------------------------------------------
    transit_key = transit_date or "natal"
    # Cache date: use a fixed sentinel date for natal; parse transit_date for transits.
    if transit_date:
        try:
            cache_dt_parts = [int(p) for p in transit_date.split("-")]
            cache_dt = datetime(cache_dt_parts[0], cache_dt_parts[1], cache_dt_parts[2])
        except (ValueError, IndexError):
            raise ValueError(f"Invalid transit_date format: {transit_date!r}. Expected YYYY-MM-DD.")
    else:
        cache_dt = datetime(1970, 1, 1)  # sentinel for natal chart

    existing_cache = await db.execute(
        select(ChartCache).where(
            and_(
                ChartCache.kundli_id == kundli_id,
                ChartCache.house_system == house_system,
                ChartCache.cache_date == cache_dt,
            )
        )
    )
    cached = existing_cache.scalar_one_or_none()
    if cached is not None:
        cached_data = dict(cached.chart_data)
        if cached_data.get("calc_version") == CALC_VERSION:
            logger.info("Cache hit for kundli %s / %s / %s", kundli_id, house_system, transit_key)
            return cached_data
        logger.info(
            "Stale cache (calc_version %s != %s) for kundli %s / %s / %s — recomputing",
            cached_data.get("calc_version"), CALC_VERSION, kundli_id, house_system, transit_key,
        )

    # ------------------------------------------------------------------
    # Steps 4-12: Compute the chart payload (extracted, pure function)
    # ------------------------------------------------------------------
    # Birth time is entered as civil (clock) time in the place's political
    # timezone (IST for India); build the naive civil datetime from the
    # kundli row, then hand off to build_chart_payload for the computation
    # (civil→UT conversion, positions, cusps, divisionals, dasha, chalit,
    # KP, transit, serialisation).
    birth_dt = _build_datetime_from_kundli(kundli)
    chart_data = build_chart_payload(
        kundli_id=kundli_id,
        birth_dt=birth_dt,
        lat=lat,
        lon=lon,
        house_system=house_system,
        transit_date=transit_date,
    )

    # ------------------------------------------------------------------
    # Step 13: Store in chart_cache
    # ------------------------------------------------------------------
    # A stale row (older calc_version) still occupies the unique
    # (kundli, house_system, cache_date) key, so refresh it in place; a plain
    # INSERT would violate the constraint on every request and the stale row
    # would never be replaced. The write runs in a SAVEPOINT so a failure
    # (e.g. a concurrent request inserting the same key) does not roll back
    # the whole session, which would expire the caller's ORM objects.
    try:
        async with db.begin_nested():
            if cached is not None:
                cached.chart_data = chart_data
            else:
                db.add(
                    ChartCache(
                        id=str(uuid.uuid4()),
                        kundli_id=kundli_id,
                        house_system=house_system,
                        cache_date=cache_dt,
                        chart_data=chart_data,
                    )
                )
        await db.commit()
        logger.info("Cached chart for kundli %s / %s / %s", kundli_id, house_system, transit_key)
    except Exception as exc:
        logger.warning("Failed to cache chart result: %s", exc)

    return chart_data
