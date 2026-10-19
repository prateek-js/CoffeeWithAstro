"""
Custom Vedic computation layer:
- Divisional charts (varga) D1–D60 for all planets (classical Parashari rules)
- Vimshottari Dasha tree to 5 levels
- Chalit chart via Bhava Madhya method
"""
from __future__ import annotations

from datetime import datetime, timedelta
from typing import Callable, List

from app.astro.constants import NAKSHATRA_NAMES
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
# 1. Divisional Charts (Varga) — classical Parashari rules
# ---------------------------------------------------------------------------
#
# Each varga maps a planet's sidereal longitude to a varga sign.  The input
# convention throughout: sign_index_d1 = int(lon / 30)  (0 = Aries … 11 =
# Pisces), degree_in_sign = lon % 30.  Formulas below follow B.V. Raman /
# Parashara's standard definitions; D9 (the identity-equivalent navamsa
# formula) and D1 are kept for the complete chart set.

# D2 Hora: 0–15° of an odd sign → Leo (4), 15–30° → Cancer (3);
#          even sign reversed: 0–15° → Cancer, 15–30° → Leo.
def _varga_d2(sign_index: int, degree_in_sign: float) -> int:
    if sign_index % 2 == 0:  # odd sign (Aries, Gemini, …; index even)
        return 4 if degree_in_sign < 15.0 else 3
    return 3 if degree_in_sign < 15.0 else 4


# D3 Drekkana: 3 decanates of 10°; decan 0 → same sign, decan 1 → 5th from
# it, decan 2 → 9th from it.
def _varga_d3(sign_index: int, degree_in_sign: float) -> int:
    decan = int(degree_in_sign / 10.0)
    return (sign_index + [0, 4, 8][decan]) % 12


# D4 Chaturthamsa: 4 parts of 7.5°; part 0 → same sign, 1 → 4th, 2 → 7th,
# 3 → 10th from it.
def _varga_d4(sign_index: int, degree_in_sign: float) -> int:
    part = int(degree_in_sign / 7.5)
    return (sign_index + part * 3) % 12


# D7 Saptamsa: 7 parts of 30/7°.  Odd sign: part 0 → same sign, then
# consecutive.  Even sign: part 0 → 7th from the sign, then consecutive.
def _varga_d7(sign_index: int, degree_in_sign: float) -> int:
    part = int(degree_in_sign / (30.0 / 7.0))
    if sign_index % 2 == 0:
        return (sign_index + part) % 12
    return (sign_index + 6 + part) % 12


# D9 Navamsa: (sign*9 + part) % 12 — equivalent to the classical rule that
# navamsa 0 of every movable sign starts in the same sign, fixed signs
# start in the 9th, dual in the 5th.
def _varga_d9(sign_index: int, degree_in_sign: float) -> int:
    part = int(degree_in_sign / (30.0 / 9.0))
    return (sign_index * 9 + part) % 12


# D10 Dasamsa: 10 parts of 3°.  Odd sign: count from the same sign; even
# sign: count from the 9th from it.
def _varga_d10(sign_index: int, degree_in_sign: float) -> int:
    part = int(degree_in_sign / 3.0)
    if sign_index % 2 == 0:
        return (sign_index + part) % 12
    return (sign_index + 8 + part) % 12


# D12 Dwadasamsa: 12 parts of 2.5°, counted from the sign itself.
def _varga_d12(sign_index: int, degree_in_sign: float) -> int:
    part = int(degree_in_sign / 2.5)
    return (sign_index + part) % 12


# D16 Shodasamsa: 16 parts of 1.875°.  Movable signs count from Aries,
# fixed from Leo, dual from Sagittarius.
def _varga_d16(sign_index: int, degree_in_sign: float) -> int:
    part = int(degree_in_sign / 1.875)
    start = [0, 4, 8][sign_index % 3]
    return (start + part) % 12


# D20 Vimsamsa: 20 parts of 1.5°.  Movable → Aries, fixed → Sagittarius,
# dual → Leo.
def _varga_d20(sign_index: int, degree_in_sign: float) -> int:
    part = int(degree_in_sign / 1.5)
    start = [0, 8, 4][sign_index % 3]
    return (start + part) % 12


# D24 Chaturvimsamsa: 24 parts of 1.25°.  Odd signs from Leo, even from
# Cancer.
def _varga_d24(sign_index: int, degree_in_sign: float) -> int:
    part = int(degree_in_sign / 1.25)
    start = 4 if sign_index % 2 == 0 else 3
    return (start + part) % 12


# D30 Trimsamsa: unequal parts.  Odd sign: Mars 0–5, Saturn 5–10, Jupiter
# 10–18, Mercury 18–25, Venus 25–30.  Even sign: Venus 0–5, Mercury 5–12,
# Jupiter 12–20, Saturn 20–25, Mars 25–30.  Lords map to signs:
# Mars→Aries, Saturn→Aquarius, Jupiter→Sagittarius, Mercury→Gemini,
# Venus→Libra.
_D30_ODD_BOUNDS = [5.0, 10.0, 18.0, 25.0, 30.0]
_D30_EVEN_BOUNDS = [5.0, 12.0, 20.0, 25.0, 30.0]
_D30_ODD_SIGNS = [0, 9, 8, 2, 6]      # Mars Aries, Saturn Aquarius, Jupiter Sag, Mercury Gemini, Venus Libra
_D30_EVEN_SIGNS = [6, 2, 8, 9, 0]     # Venus, Mercury, Jupiter, Saturn, Mars


def _varga_d30(sign_index: int, degree_in_sign: float) -> int:
    if sign_index % 2 == 0:
        bounds, signs = _D30_ODD_BOUNDS, _D30_ODD_SIGNS
    else:
        bounds, signs = _D30_EVEN_BOUNDS, _D30_EVEN_SIGNS
    for bound, sign in zip(bounds, signs):
        if degree_in_sign < bound:
            return sign
    return signs[-1]


# D40 Khavedamsa: 40 parts of 0.75°.  Odd signs from Aries, even from
# Libra.
def _varga_d40(sign_index: int, degree_in_sign: float) -> int:
    part = int(degree_in_sign / 0.75)
    start = 0 if sign_index % 2 == 0 else 6
    return (start + part) % 12


# D45 Akshavedamsa: 45 parts of 30/45°.  Movable → Aries, fixed → Leo,
# dual → Sagittarius.
def _varga_d45(sign_index: int, degree_in_sign: float) -> int:
    part = int(degree_in_sign / (30.0 / 45.0))
    start = [0, 4, 8][sign_index % 3]
    return (start + part) % 12


# D60 Shashtiamsa: 60 parts of 0.5°.  Count from the sign itself: part n →
# (sign + n) % 12.
def _varga_d60(sign_index: int, degree_in_sign: float) -> int:
    part = int(degree_in_sign / 0.5)
    return (sign_index + part) % 12


# Chart name → (rule, divisor).  The divisor is retained for the response
# metadata; the rule fully determines the varga sign.
_VARGA_RULES: dict[str, Callable[[int, float], int]] = {
    "D1": lambda s, d: s,  # identity: Rasi chart
    "D2": _varga_d2,
    "D3": _varga_d3,
    "D4": _varga_d4,
    "D7": _varga_d7,
    "D9": _varga_d9,
    "D10": _varga_d10,
    "D12": _varga_d12,
    "D16": _varga_d16,
    "D20": _varga_d20,
    "D24": _varga_d24,
    "D30": _varga_d30,
    "D40": _varga_d40,
    "D45": _varga_d45,
    "D60": _varga_d60,
}


def compute_divisional_charts(
    planet_positions: List[PlanetData],
    ayanamsa_offset: float,
) -> dict[str, List[PlanetData]]:
    """
    Compute all 15 varga (divisional chart) positions for each planet using
    the classical Parashari rules (see the ``_varga_d*`` functions above).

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

    for chart_name, rule in _VARGA_RULES.items():
        varga_planets: List[PlanetData] = []

        for planet in planet_positions:
            lon = planet.longitude % 360.0  # already sidereal
            sign_index_d1 = int(lon / 30.0)
            degree_in_sign = lon % 30.0

            varga_sign = rule(sign_index_d1, degree_in_sign) % 12

            # The varga sign is the key data point; the longitude is set to
            # the start of the varga sign as a synthetic representative value.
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
    utc_offset: timedelta = timedelta(0),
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

    The birth (balance) Mahadasha is laid out at its FULL length starting from
    its theoretical start (before birth) and then clipped at birth, so its
    sub-periods keep their true lengths — the first one is the only one
    truncated. (Squeezing all nine into the balance would shift every
    boundary in that Mahadasha.)

    Args:
        moon_longitude: Sidereal Moon longitude in degrees [0, 360).
        birth_dt:       Birth datetime (UTC, timezone-naive or aware).
        utc_offset:     Birth place's UTC offset; period boundaries are reported
                        as calendar dates in that local time rather than UTC.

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

    current_lord = VIMSHOTTARI_ORDER[nakshatra_index % 9]
    # Elapsed part of the birth mahadasha: the dasha began this long before birth.
    first_full_days = DASHA_YEARS[current_lord] * _DAYS_PER_YEAR
    elapsed_days = (traversed / _NAKSHATRA_SPAN) * first_full_days

    # Build the sequence of 9 mahadashas starting from current_lord
    lord_start_index = VIMSHOTTARI_ORDER.index(current_lord)
    dashas = []
    current_start = birth_dt - timedelta(days=elapsed_days)

    for i in range(9):
        lord = VIMSHOTTARI_ORDER[(lord_start_index + i) % 9]
        duration_days = DASHA_YEARS[lord] * _DAYS_PER_YEAR

        current_end = current_start + timedelta(days=duration_days)
        dasha_entry = _build_dasha_node(
            lord=lord,
            start=current_start,
            end=current_end,
            duration_days=duration_days,
            level=1,
            clip_start=birth_dt if i == 0 else None,
            utc_offset=utc_offset,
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
    clip_start: datetime | None = None,
    utc_offset: timedelta = timedelta(0),
) -> dict:
    """
    Recursively build a dasha node with sub-periods down to ``_MAX_DASHA_LEVELS``.

    At level 1 → Mahadasha; 2 → Antardasha; 3 → Pratyantar; 4 → Sukshma;
    5 → Prana (leaf — no further nesting).

    The sub-lord sequence for a given parent lord starts from that same lord and
    cycles through VIMSHOTTARI_ORDER (standard Vimshottari sub-period rule).
    Sub-period proportions: ``(sub_lord_years / TOTAL_DASHA_YEARS) * parent_duration_days``.

    ``start``/``duration_days`` always describe the node's full theoretical
    span. When ``clip_start`` is set (birth), sub-periods ending at or before
    it are dropped and the node's reported start is raised to it.
    """
    shown_start = max(start, clip_start) if clip_start is not None else start
    entry: dict = {
        "lord": lord,
        "start_date": (shown_start + utc_offset).date().isoformat(),
        "end_date": (end + utc_offset).date().isoformat(),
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

        if clip_start is None or sub_end > clip_start:
            sub_entries.append(
                _build_dasha_node(
                    lord=sub_lord,
                    start=sub_start,
                    end=sub_end,
                    duration_days=sub_duration_days,
                    level=level + 1,
                    clip_start=clip_start,
                    utc_offset=utc_offset,
                )
            )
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
