"""
Core pyswisseph wrapper providing:
- Julian Day Number conversion from datetime
- Sidereal planetary positions for 13 standard bodies
- House cusp computation for Placidus ('P') and Whole Sign ('W') systems
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from typing import List

import swisseph as swe

from app.astro.constants import (
    NAKSHATRA_NAMES,
    PLANET_IDS,
    PLANET_NAMES_ORDERED,
    SIGN_NAMES,
)

# ---------------------------------------------------------------------------
# Computation flags for sidereal positions
# ---------------------------------------------------------------------------
_SIDEREAL_FLAGS = swe.FLG_SIDEREAL | swe.FLG_SWIEPH | swe.FLG_SPEED

# Each nakshatra spans 13°20' = 13.333... degrees.
# Each pada is 1/4 of that = 3.333... degrees.
_NAKSHATRA_SPAN: float = 360.0 / 27          # 13.333...
_PADA_SPAN: float = _NAKSHATRA_SPAN / 4       # 3.333...


# ---------------------------------------------------------------------------
# Data classes
# ---------------------------------------------------------------------------

@dataclass
class PlanetData:
    """Sidereal position data for a single planet/body."""

    planet_id: int           # pyswisseph body constant (or -1 for Ascendant)
    name: str                # human-readable name
    longitude: float         # sidereal longitude in degrees [0, 360)
    sign_index: int          # zodiac sign index [0, 11]
    sign_name: str           # zodiac sign name
    degree_in_sign: float    # degrees within the sign [0, 30)
    nakshatra_index: int     # nakshatra index [0, 26]
    nakshatra_name: str      # nakshatra name
    pada: int                # nakshatra pada [1, 4]
    retrograde: bool         # True when speed < 0
    speed: float             # apparent daily motion in degrees/day


@dataclass
class HouseCuspData:
    """House cusp positions returned by swe.houses()."""

    cusps: List[float]       # 12 cusp longitudes (house 1 = index 0)
    ascendant: float         # Ascendant longitude (= cusps[0] for most systems)
    mc: float                # Midheaven longitude
    house_system: str        # actual system used ('P' or 'W')
    fallback: bool = False   # True when Placidus was requested but fell back to 'W'


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def get_julian_day(dt: datetime, lat: float, lon: float) -> float:  # noqa: ARG001
    """
    Convert a UTC datetime to a Julian Day Number.

    The ``lat`` and ``lon`` parameters are accepted for API symmetry with
    downstream callers (some implementations apply longitude-based LMT
    corrections here) but are not used: ``swe.julday`` works in UT and the
    caller is responsible for supplying a UTC-normalised datetime.

    Args:
        dt:  UTC datetime (timezone-aware or timezone-naive; treated as UTC).
        lat: Geographic latitude  (degrees, positive = North).
        lon: Geographic longitude (degrees, positive = East).

    Returns:
        Julian Day Number as a float.
    """
    # Normalise to UTC if timezone-aware.
    if dt.tzinfo is not None:
        dt = dt.astimezone(timezone.utc).replace(tzinfo=None)

    # swe.julday expects the fractional hour in UT.
    hour_ut = dt.hour + dt.minute / 60.0 + dt.second / 3600.0
    return swe.julday(dt.year, dt.month, dt.day, hour_ut)


def get_planet_positions(jd: float, ayanamsa_mode: int) -> List[PlanetData]:
    """
    Compute sidereal positions for 13 standard bodies.

    Bodies: Sun, Moon, Mercury, Venus, Mars, Jupiter, Saturn, Rahu, Ketu,
    Uranus, Neptune, Pluto, Ascendant.  Rahu uses the True Node; Ketu is
    Rahu + 180°.  **The Ascendant entry is a placeholder** with
    ``longitude=0.0`` and ``planet_id=-1``; this function has no access to
    geographic coordinates.  Callers that need a real Ascendant must use
    :func:`get_planet_positions_with_location` instead.

    The ayanamsa mode is applied via ``swe.set_sid_mode(ayanamsa_mode)``
    before every calculation so that callers can mix Lahiri and Krishnamurti
    modes safely.

    Args:
        jd:           Julian Day Number (UT).
        ayanamsa_mode: pyswisseph ayanamsa constant, e.g. ``swe.SIDM_LAHIRI``
                       or ``swe.SIDM_KRISHNAMURTI``.

    Returns:
        List of 13 :class:`PlanetData` instances in the canonical order
        defined by :data:`PLANET_NAMES_ORDERED`.
    """
    swe.set_sid_mode(ayanamsa_mode)

    results: List[PlanetData] = []

    # --- Planets with direct pyswisseph body IDs (excluding Ketu and Ascendant) ---
    direct_planets = [
        name for name in PLANET_NAMES_ORDERED
        if name not in ("Ketu", "Ascendant")
    ]

    for name in direct_planets:
        body_id = PLANET_IDS[name]
        data, _retval = swe.calc_ut(jd, body_id, _SIDEREAL_FLAGS)
        longitude = data[0] % 360.0
        speed = data[3]
        results.append(_build_planet_data(body_id, name, longitude, speed))
        # --- Ketu: inserted immediately after Rahu to match PLANET_NAMES_ORDERED ---
        # Ketu is the lunar south node: always exactly 180° opposite Rahu.
        # It inherits Rahu's speed (True Node is always retrograde; the same
        # motion applies to both nodes by definition).
        if name == "Rahu":
            ketu_lon = (longitude + 180.0) % 360.0
            results.append(_build_planet_data(-2, "Ketu", ketu_lon, speed))

    # --- Ascendant: from swe.houses() ---
    # We use a placeholder lat/lon = 0/0 when called without location context;
    # however get_planet_positions is not location-aware by design.  The
    # Ascendant in this function is computed in get_house_cusps() and exposed
    # there.  Here we need a value: we derive it from a zero-lat/lon houses
    # call so the entry exists in the 13-body list.
    #
    # NOTE: In practice, callers that need a location-accurate Ascendant
    # should obtain it from get_house_cusps() and overwrite/supplement the
    # entry returned here.  This matches the pattern used by the chart service.
    #
    # We set the Ascendant longitude to 0 with a special planet_id of -1 and
    # leave it up to the caller to populate the correct value.  To keep the
    # function self-contained for testing, we perform a dummy houses() call.
    asc_lon = 0.0  # default; overridden by chart service with real lat/lon
    results.append(_build_planet_data(-1, "Ascendant", asc_lon, 0.0))

    return results


def get_planet_positions_with_location(
    jd: float,
    ayanamsa_mode: int,
    lat: float,
    lon: float,
) -> List[PlanetData]:
    """
    Compute sidereal positions for 13 bodies, including a location-accurate
    Ascendant.

    This is the preferred function when geographic coordinates are available.
    It delegates to :func:`get_planet_positions` then replaces the Ascendant
    entry with the sidereal longitude computed by :func:`get_house_cusps_sidereal`
    when an ayanamsa mode is given, ensuring the Ascendant is on the same
    coordinate system as all other planet longitudes.

    Args:
        jd:            Julian Day Number (UT).
        ayanamsa_mode: pyswisseph ayanamsa constant.
        lat:           Geographic latitude  (degrees, positive = North).
        lon:           Geographic longitude (degrees, positive = East).

    Returns:
        List of 13 :class:`PlanetData` instances.
    """
    planets = get_planet_positions(jd, ayanamsa_mode)
    # Use the sidereal variant so the Ascendant longitude is on the same
    # coordinate system as the planet longitudes (sidereal, ayanamsa_mode).
    house_data = get_house_cusps_sidereal(jd, lat, lon, "P", ayanamsa_mode)

    # Replace the placeholder Ascendant with the real sidereal value.
    for i, p in enumerate(planets):
        if p.name == "Ascendant":
            planets[i] = _build_planet_data(-1, "Ascendant", house_data.ascendant, 0.0)
            break

    return planets


def get_house_cusps(
    jd: float,
    lat: float,
    lon: float,
    hsys: str,
) -> HouseCuspData:
    """
    Compute 12 house cusps, Ascendant, and MC.

    Supports Placidus (``hsys='P'``) and Whole Sign (``hsys='W'``).  When
    Placidus is requested but the latitude is above 66° (polar zone where
    Placidus fails), the function silently falls back to Whole Sign and sets
    ``fallback=True`` on the returned :class:`HouseCuspData`.

    Args:
        jd:   Julian Day Number (UT).
        lat:  Geographic latitude  (degrees, positive = North).
        lon:  Geographic longitude (degrees, positive = East).
        hsys: House system code: ``'P'`` (Placidus) or ``'W'`` (Whole Sign).

    Returns:
        :class:`HouseCuspData` with 12 cusps and Ascendant + MC.
    """
    fallback = False
    actual_hsys = hsys.upper()

    if actual_hsys == "P" and abs(lat) > 66:
        # Polar latitude — Placidus is undefined; fall back to Whole Sign.
        actual_hsys = "W"
        fallback = True

    if actual_hsys == "P":
        try:
            raw_cusps, ascmc = swe.houses(jd, lat, lon, b"P")
        except Exception:
            # pyswisseph raises an error for some near-polar cases even below
            # 66°; catch and fall back gracefully.
            raw_cusps, ascmc = swe.houses(jd, lat, lon, b"W")
            actual_hsys = "W"
            fallback = True
    else:
        raw_cusps, ascmc = swe.houses(jd, lat, lon, b"W")

    # swe.houses() returns a 12-tuple for cusps (house 1 = index 0).
    cusps = list(raw_cusps)
    ascendant = ascmc[0]
    mc = ascmc[1]

    return HouseCuspData(
        cusps=cusps,
        ascendant=ascendant,
        mc=mc,
        house_system=actual_hsys,
        fallback=fallback,
    )


def get_house_cusps_sidereal(
    jd: float,
    lat: float,
    lon: float,
    hsys: str,
    ayanamsa_mode: int,
) -> HouseCuspData:
    """
    Compute 12 house cusps, Ascendant, and MC in **sidereal** (ayanamsa-adjusted)
    longitudes.

    Like :func:`get_house_cusps` but uses ``swe.houses_ex`` with
    ``swe.FLG_SIDEREAL`` so that the returned longitudes are already offset by
    the ayanamsa.  This is required for KP sublord lookups where cusp longitudes
    must be sidereal (Krishnamurti ayanamsa), not tropical.

    ``swe.set_sid_mode(ayanamsa_mode)`` must be called before this function (or
    will be called here).  The same polar-latitude Placidus → Whole Sign fallback
    logic as :func:`get_house_cusps` is applied.

    Args:
        jd:            Julian Day Number (UT).
        lat:           Geographic latitude  (degrees, positive = North).
        lon:           Geographic longitude (degrees, positive = East).
        hsys:          House system code: ``'P'`` (Placidus) or ``'W'`` (Whole Sign).
        ayanamsa_mode: pyswisseph ayanamsa constant, e.g. ``swe.SIDM_KRISHNAMURTI``.

    Returns:
        :class:`HouseCuspData` with 12 sidereal cusps and sidereal Ascendant + MC.
    """
    swe.set_sid_mode(ayanamsa_mode)

    fallback = False
    actual_hsys = hsys.upper()

    if actual_hsys == "P" and abs(lat) > 66:
        # Polar latitude — Placidus is undefined; fall back to Whole Sign.
        actual_hsys = "W"
        fallback = True

    if actual_hsys == "P":
        try:
            raw_cusps, ascmc = swe.houses_ex(jd, lat, lon, b"P", swe.FLG_SIDEREAL)
        except Exception:
            # pyswisseph raises an error for some near-polar cases even below
            # 66°; catch and fall back gracefully.
            raw_cusps, ascmc = swe.houses_ex(jd, lat, lon, b"W", swe.FLG_SIDEREAL)
            actual_hsys = "W"
            fallback = True
    else:
        raw_cusps, ascmc = swe.houses_ex(jd, lat, lon, b"W", swe.FLG_SIDEREAL)

    # swe.houses_ex() returns a 12-tuple for cusps (house 1 = index 0).
    cusps = list(raw_cusps)
    ascendant = ascmc[0]
    mc = ascmc[1]

    return HouseCuspData(
        cusps=cusps,
        ascendant=ascendant,
        mc=mc,
        house_system=actual_hsys,
        fallback=fallback,
    )


# ---------------------------------------------------------------------------
# Private helpers
# ---------------------------------------------------------------------------

def _build_planet_data(
    planet_id: int,
    name: str,
    longitude: float,
    speed: float,
) -> PlanetData:
    """
    Construct a :class:`PlanetData` from a sidereal longitude and speed.

    Computes sign index/name, degree within sign, nakshatra index/name, and
    pada.  Retrograde is determined by ``speed < 0``.
    """
    longitude = longitude % 360.0

    sign_index = int(longitude / 30)
    sign_name = SIGN_NAMES[sign_index]
    degree_in_sign = longitude - sign_index * 30.0

    # Nakshatra index and residual degree via swe.split_deg.
    # SPLIT_DEG_NAKSHATRA returns (deg, min, sec, secfr, nakshatra_index).
    deg, mn, sec, _secfr, nakshatra_index = swe.split_deg(
        longitude, swe.SPLIT_DEG_NAKSHATRA
    )
    nakshatra_index = int(nakshatra_index)
    nakshatra_name = NAKSHATRA_NAMES[nakshatra_index]

    # Degrees within the nakshatra (0 – 13.333°).
    deg_in_nakshatra = deg + mn / 60.0 + sec / 3600.0

    # Pada: 1–4 within the nakshatra span.
    pada = int(deg_in_nakshatra / _PADA_SPAN) + 1
    pada = max(1, min(4, pada))

    return PlanetData(
        planet_id=planet_id,
        name=name,
        longitude=longitude,
        sign_index=sign_index,
        sign_name=sign_name,
        degree_in_sign=degree_in_sign,
        nakshatra_index=nakshatra_index,
        nakshatra_name=nakshatra_name,
        pada=pada,
        retrograde=(speed < 0.0) if name not in ("Rahu", "Ketu", "Ascendant") else False,
        speed=speed,
    )
