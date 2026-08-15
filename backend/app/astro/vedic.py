"""
Custom Vedic computation layer:
- Divisional charts (varga) D1–D60 for all planets
- Vimshottari Dasha tree to 5 levels
- Chalit chart via Bhava Madhya method
"""
from __future__ import annotations

from datetime import datetime, timedelta
from typing import List

from app.astro.constants import SIGN_NAMES, VARGA_DIVISORS, NAKSHATRA_NAMES
from app.astro.ephemeris import HouseCuspData, PlanetData, _build_planet_data


# ---------------------------------------------------------------------------
# Vimshottari Dasha constants
# ---------------------------------------------------------------------------

VIMSHOTTARI_ORDER: List[str] = [
    "Ketu",
    "Venus",
    "Sun",
    "Moon",
    "Mars",
    "Rahu",
    "Jupiter",
    "Saturn",
    "Mercury",
]

DASHA_YEARS: dict[str, int] = {
    "Ketu": 7,
    "Venus": 20,
    "Sun": 6,
    "Moon": 10,
    "Mars": 7,
    "Rahu": 18,
    "Jupiter": 16,
    "Saturn": 19,
    "Mercury": 17,
}

# Total of one full Vimshottari cycle (years)
TOTAL_DASHA_YEARS: int = sum(DASHA_YEARS.values())  # 120

# Nakshatra span in degrees
_NAKSHATRA_SPAN: float = 360.0 / 27  # 13.333...

# Days per Julian year (used for all date arithmetic)
_DAYS_PER_YEAR: float = 365.25

# Maximum nesting depth for dasha tree
_MAX_DASHA_LEVELS: int = 5


# ---------------------------------------------------------------------------
# 1. Divisional Charts (Varga)
# ---------------------------------------------------------------------------

def compute_divisional_charts(
    planet_positions: List[PlanetData],
    ayanamsa_offset: float,
) -> dict[str, List[PlanetData]]:
    """
    Compute all 15 varga (divisional chart) positions for each planet.

    The varga formula for a planet at sidereal longitude ``lon`` (0–360°):

    1. ``sign_index_d1 = int(lon / 30)``   — sign in D1 (0–11)
    2. ``degree_in_sign = lon % 30``        — degrees within that sign
    3. ``varga_sign = (sign_index_d1 * divisor + int(degree_in_sign / (30 / divisor))) % 12``

    For D1 (divisor=1) the formula reduces to the planet's own sign, so D1
    positions will match the input planet positions exactly.

    Ketu uses its actual longitude (Rahu + 180°) — NOT recomputed from Rahu's
    varga position.  The ``ayanamsa_offset`` parameter is accepted for API
    symmetry but is not applied here; callers must supply sidereal longitudes
    (i.e. ayanamsa already subtracted).

    Args:
        planet_positions: List of :class:`PlanetData` with sidereal longitudes.
        ayanamsa_offset:  Ayanamsa value in degrees (not applied internally —
                          longitudes are expected to already be sidereal).

    Returns:
        Dict mapping chart names ("D1", "D2", …, "D60") to a list of
        :class:`PlanetData`, one entry per input planet in the same order.
    """
    result: dict[str, List[PlanetData]] = {}

    for chart_name, divisor in VARGA_DIVISORS.items():
        varga_planets: List[PlanetData] = []

        for planet in planet_positions:
            lon = planet.longitude  # already sidereal

            # Apply varga formula
            sign_index_d1 = int(lon / 30.0)
            degree_in_sign = lon % 30.0
            varga_sign = (
                sign_index_d1 * divisor + int(degree_in_sign / (30.0 / divisor))
            ) % 12

            # The planet's longitude in the varga chart is set to the start of
            # the varga sign (sign * 30°) plus the fractional position within
            # that navamsa division.  We use the varga sign as the key data
            # point; the intra-sign position is a synthetic representative value.
            varga_lon = varga_sign * 30.0

            varga_planet = _build_planet_data(
                planet.planet_id,
                planet.name,
                varga_lon,
                planet.speed,
            )
            varga_planets.append(varga_planet)

        result[chart_name] = varga_planets

    return result


# ---------------------------------------------------------------------------
# 2. Vimshottari Dasha
# ---------------------------------------------------------------------------

def compute_vimshottari_dasha(
    moon_longitude: float,
    birth_dt: datetime,
) -> dict:
    """
    Compute the Vimshottari Dasha tree to 5 levels.

    Levels: Mahadasha → Antardasha → Pratyantar → Sukshma → Prana.

    Algorithm:
    1. Derive the nakshatra index from ``moon_longitude``.
    2. The dasha lord for nakshatra ``n`` = ``VIMSHOTTARI_ORDER[n % 9]``.
    3. Compute the balance (remaining fraction) of the first dasha period.
    4. Build the full 120-year sequence, starting from ``birth_dt``.

    Each sub-period proportion:
    ``sub_duration = (sub_lord_years / parent_lord_years) * parent_duration``

    Sub-lords cycle through the 9 lords starting from the parent lord.

    Args:
        moon_longitude: Sidereal Moon longitude in degrees [0, 360).
        birth_dt:       Birth datetime (UTC, timezone-naive or aware).

    Returns:
        Dict ``{"dashas": [...]}`` where each entry has ``lord``, ``start_date``,
        ``end_date``, and ``antardashas`` (the same structure recursively to 5 levels).
    """
    # Normalise datetime to naive UTC
    if birth_dt.tzinfo is not None:
        from datetime import timezone
        birth_dt = birth_dt.astimezone(timezone.utc).replace(tzinfo=None)

    moon_longitude = moon_longitude % 360.0
    nakshatra_index = int(moon_longitude / _NAKSHATRA_SPAN)
    traversed = moon_longitude % _NAKSHATRA_SPAN

    # Fraction of current nakshatra already traversed at birth
    current_lord = VIMSHOTTARI_ORDER[nakshatra_index % 9]
    balance_fraction = 1.0 - (traversed / _NAKSHATRA_SPAN)
    # Balance of first mahadasha in days
    balance_days = (
        balance_fraction * DASHA_YEARS[current_lord] * _DAYS_PER_YEAR
    )

    # Build the sequence of 9 mahadashas starting from current_lord
    lord_start_index = VIMSHOTTARI_ORDER.index(current_lord)
    dashas = []
    current_start = birth_dt

    for i in range(9):
        lord = VIMSHOTTARI_ORDER[(lord_start_index + i) % 9]
        if i == 0:
            duration_days = balance_days
        else:
            duration_days = DASHA_YEARS[lord] * _DAYS_PER_YEAR

        current_end = current_start + timedelta(days=duration_days)
        dasha_entry = _build_dasha_node(
            lord=lord,
            start=current_start,
            end=current_end,
            duration_days=duration_days,
            level=1,
        )
        dashas.append(dasha_entry)
        current_start = current_end

    return {"dashas": dashas}


def _build_dasha_node(
    lord: str,
    start: datetime,
    end: datetime,
    duration_days: float,
    level: int,
) -> dict:
    """
    Recursively build a dasha node with sub-periods down to ``_MAX_DASHA_LEVELS``.

    At level 1 → Mahadasha; 2 → Antardasha; 3 → Pratyantar; 4 → Sukshma;
    5 → Prana (leaf — no further nesting).

    The sub-lord sequence for a given parent lord starts from that same lord and
    cycles through VIMSHOTTARI_ORDER (standard Vimshottari sub-period rule).
    Sub-period proportions: ``(sub_lord_years / TOTAL_DASHA_YEARS) * parent_duration_days``.
    """
    entry: dict = {
        "lord": lord,
        "start_date": start.date().isoformat(),
        "end_date": end.date().isoformat(),
    }

    if level >= _MAX_DASHA_LEVELS:
        return entry

    # Map level to the sub-period key name
    sub_key = {
        1: "antardashas",
        2: "pratyantars",
        3: "suksmas",
        4: "pranas",
    }[level]

    sub_entries = []
    parent_lord_index = VIMSHOTTARI_ORDER.index(lord)
    sub_start = start

    for i in range(9):
        sub_lord = VIMSHOTTARI_ORDER[(parent_lord_index + i) % 9]
        sub_duration_days = (
            DASHA_YEARS[sub_lord] / TOTAL_DASHA_YEARS
        ) * duration_days
        sub_end = sub_start + timedelta(days=sub_duration_days)

        sub_node = _build_dasha_node(
            lord=sub_lord,
            start=sub_start,
            end=sub_end,
            duration_days=sub_duration_days,
            level=level + 1,
        )
        sub_entries.append(sub_node)
        sub_start = sub_end

    entry[sub_key] = sub_entries
    return entry


# ---------------------------------------------------------------------------
# 3. Chalit Chart (Bhava Madhya method)
# ---------------------------------------------------------------------------

def compute_chalit_chart(
    house_cusps: HouseCuspData,
    planet_positions: List[PlanetData],
) -> List[dict]:
    """
    Compute Chalit chart positions using the Bhava Madhya method.

    Algorithm:
    1. Compute 12 Bhava Madhya (house centre) longitudes as the midpoint
       between consecutive house cusps (handling 0°/360° wrap-around).
    2. Divide the zodiac into 12 bhava ranges: bhava ``i`` spans from the
       midpoint of bhava ``i-1`` and bhava ``i`` to the midpoint of bhava ``i``
       and bhava ``(i+1) % 12``.
    3. For each planet, determine which bhava range its longitude falls in.

    The natal house number is derived from the planet's sign position in D1
    using the Whole Sign convention (sign of planet relative to Ascendant sign).

    Args:
        house_cusps:      :class:`HouseCuspData` from Placidus or any system.
        planet_positions: List of :class:`PlanetData` with sidereal longitudes.

    Returns:
        List of dicts ``{"planet": name, "natal_house": n, "chalit_house": m}``
        for each planet (1-indexed houses).
    """
    cusps = house_cusps.cusps  # 12 cusp longitudes [0, 360)

    # --- Step 1: Compute 12 Bhava Madhya (midpoints between consecutive cusps) ---
    bhava_madhya = []
    for i in range(12):
        c1 = cusps[i]
        c2 = cusps[(i + 1) % 12]
        mid = _midpoint_longitude(c1, c2)
        bhava_madhya.append(mid)

    # --- Step 2: Compute bhava boundary longitudes ---
    # Bhava i spans from boundary[i] to boundary[(i+1) % 12]
    # boundary[i] = midpoint between bhava_madhya[i-1] and bhava_madhya[i]
    bhava_boundaries = []
    for i in range(12):
        prev_bm = bhava_madhya[(i - 1) % 12]
        curr_bm = bhava_madhya[i]
        boundary = _midpoint_longitude(prev_bm, curr_bm)
        bhava_boundaries.append(boundary)

    # Ascendant sign for natal house calculation
    asc_sign = int(house_cusps.ascendant / 30.0)

    result = []
    for planet in planet_positions:
        lon = planet.longitude

        # Natal house: Whole Sign relative to Ascendant
        planet_sign = int(lon / 30.0)
        natal_house = ((planet_sign - asc_sign) % 12) + 1

        # Chalit house: find which bhava boundary range contains this longitude
        chalit_house = _find_bhava(lon, bhava_boundaries)

        result.append({
            "planet": planet.name,
            "natal_house": natal_house,
            "chalit_house": chalit_house,
        })

    return result


# ---------------------------------------------------------------------------
# Private helpers
# ---------------------------------------------------------------------------

def _midpoint_longitude(a: float, b: float) -> float:
    """
    Compute the midpoint longitude between ``a`` and ``b`` on the 0–360° circle.

    Handles the 0°/360° wrap-around (e.g. midpoint of 350° and 10° = 0°).
    """
    # Ensure b is "after" a in the forward direction
    diff = (b - a) % 360.0
    mid = (a + diff / 2.0) % 360.0
    return mid


def _find_bhava(lon: float, bhava_boundaries: List[float]) -> int:
    """
    Determine which bhava (1-indexed) the longitude ``lon`` falls in.

    Each bhava ``i`` (0-indexed) spans from ``bhava_boundaries[i]`` to
    ``bhava_boundaries[(i+1) % 12]`` moving forward on the 360° circle.

    Returns:
        Bhava number (1–12).
    """
    lon = lon % 360.0

    for i in range(12):
        start = bhava_boundaries[i]
        end = bhava_boundaries[(i + 1) % 12]

        if start <= end:
            # Normal (non-wrapping) range
            if start <= lon < end:
                return i + 1
        else:
            # Range wraps around 0°/360°
            if lon >= start or lon < end:
                return i + 1

    # Fallback: assign to bhava 1 (should not normally occur)
    return 1
