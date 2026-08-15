"""
KP (Krishnamurti Paddhati) computation functions.

Provides:
- get_kp_sublord: map any sidereal longitude to its KP sublord record
- compute_kp_cusps: map each Placidus house cusp to its KP sublord record
- compute_kp_planet_sublords: map each planet's longitude to its KP sublord record
- compute_kp_significators: compute KP significators for all 12 houses

All KP computations expect longitudes computed with Krishnamurti ayanamsa.
Callers are responsible for computing positions with swe.SIDM_KRISHNAMURTI
before passing them here.
"""
from __future__ import annotations

from typing import List

from app.astro.ephemeris import HouseCuspData, PlanetData
from app.astro.kp_table import KP_SUBDIVISIONS

# ---------------------------------------------------------------------------
# Traditional Vedic sign lordship (KP — no outer planet rulership)
# ---------------------------------------------------------------------------

#: Sign index 0–11 → traditional lord (no Uranus/Neptune/Pluto in KP).
#: Aries=Mars, Taurus=Venus, Gemini=Mercury, Cancer=Moon, Leo=Sun, Virgo=Mercury,
#: Libra=Venus, Scorpio=Mars, Sagittarius=Jupiter, Capricorn=Saturn,
#: Aquarius=Saturn, Pisces=Jupiter
_SIGN_LORDS: List[str] = [
    "Mars",     # 0  Aries
    "Venus",    # 1  Taurus
    "Mercury",  # 2  Gemini
    "Moon",     # 3  Cancer
    "Sun",      # 4  Leo
    "Mercury",  # 5  Virgo
    "Venus",    # 6  Libra
    "Mars",     # 7  Scorpio
    "Jupiter",  # 8  Sagittarius
    "Saturn",   # 9  Capricorn
    "Saturn",   # 10 Aquarius
    "Jupiter",  # 11 Pisces
]


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def get_kp_sublord(longitude: float) -> dict:
    """
    Map any sidereal longitude (0–360°) to its KP sublord record.

    The lookup performs a linear scan over :data:`KP_SUBDIVISIONS`; for
    production use a binary search could be used, but the 243-entry table
    is small enough that linear scan is adequate.

    Args:
        longitude: Sidereal longitude in degrees [0, 360).  Values outside
                   this range are normalised via ``% 360``.

    Returns:
        The matching entry from :data:`KP_SUBDIVISIONS` (a dict with keys
        ``nakshatra_index``, ``star_lord``, ``sub_lord``, ``sub_sub_lord``,
        ``start_deg``, ``end_deg``).

    Raises:
        ValueError: If no entry covers the longitude (should not happen for a
                    well-formed table).
    """
    longitude = longitude % 360.0

    for entry in KP_SUBDIVISIONS:
        if entry["start_deg"] <= longitude < entry["end_deg"]:
            return entry

    # Edge case: longitude == 360.0 (after normalisation should be 0.0, but
    # guard against floating-point edge at exactly 360.0 before normalisation).
    # Also handles the case where longitude falls exactly on end_deg of the
    # last entry due to floating-point rounding.
    return KP_SUBDIVISIONS[-1]


def compute_kp_cusps(house_cusps: HouseCuspData) -> List[dict]:
    """
    Map each of the 12 Placidus house cusps to its KP sublord record.

    KP always uses Placidus cusps computed with Krishnamurti ayanamsa.
    Callers must supply :class:`HouseCuspData` computed with Krishnamurti
    ayanamsa and Placidus (``hsys='P'``).

    Args:
        house_cusps: :class:`HouseCuspData` with 12 Placidus cusp longitudes
                     in sidereal degrees (Krishnamurti ayanamsa applied).

    Returns:
        List of 12 dicts, one per house cusp, each containing:
        ``cusp_number`` (1–12), ``cusp_longitude``, ``star_lord``,
        ``sub_lord``, ``sub_sub_lord``.
    """
    result = []
    for i, cusp_lon in enumerate(house_cusps.cusps):
        record = get_kp_sublord(cusp_lon)
        result.append({
            "cusp_number": i + 1,
            "cusp_longitude": cusp_lon,
            "star_lord": record["star_lord"],
            "sub_lord": record["sub_lord"],
            "sub_sub_lord": record["sub_sub_lord"],
        })
    return result


def compute_kp_planet_sublords(planet_positions: List[PlanetData]) -> List[dict]:
    """
    Map each planet's longitude to its KP sublord record.

    Args:
        planet_positions: List of :class:`PlanetData` with sidereal longitudes
                          computed using Krishnamurti ayanamsa.

    Returns:
        List of dicts (one per planet, in input order), each containing:
        ``planet``, ``longitude``, ``star_lord``, ``sub_lord``, ``sub_sub_lord``.
    """
    result = []
    for planet in planet_positions:
        record = get_kp_sublord(planet.longitude)
        result.append({
            "planet": planet.name,
            "longitude": planet.longitude,
            "star_lord": record["star_lord"],
            "sub_lord": record["sub_lord"],
            "sub_sub_lord": record["sub_sub_lord"],
        })
    return result


def compute_kp_significators(
    kp_cusps: List[dict],
    planet_positions: List[PlanetData],
    house_cusps: HouseCuspData,
) -> dict[int, List[str]]:
    """
    Compute KP significators for all 12 houses.

    For each house H the significator list is built in priority order:

    1. Star lords of occupants (planets whose longitude falls inside house H)
    2. Occupants themselves
    3. Star lords of the house owner
    4. House owner

    Duplicates are removed while preserving the priority order.  Empty / None
    entries are excluded.

    The house owner is determined by the sign of house H's cusp using
    traditional Vedic rulership (no Uranus/Neptune/Pluto).

    Args:
        kp_cusps:         List of 12 KP cusp dicts (from
                          :func:`compute_kp_cusps`).
        planet_positions: List of :class:`PlanetData` with sidereal longitudes
                          (Krishnamurti ayanamsa).
        house_cusps:      :class:`HouseCuspData` supplying the 12 cusp
                          longitudes used to determine house ranges.

    Returns:
        Dict mapping house number (1–12) to an ordered list of planet name
        strings.
    """
    cusps = house_cusps.cusps  # 12 cusp longitudes

    # Pre-compute star lords for each planet (from kp_planet_sublords-style lookup)
    planet_star_lords: dict[str, str] = {}
    for planet in planet_positions:
        record = get_kp_sublord(planet.longitude)
        planet_star_lords[planet.name] = record["star_lord"]

    significators: dict[int, List[str]] = {}

    for h in range(12):
        house_number = h + 1
        cusp_start = cusps[h]
        cusp_end = cusps[(h + 1) % 12]

        # --- Occupants: planets within house H's cusp range ---
        occupants: List[str] = []
        for planet in planet_positions:
            if _planet_in_house(planet.longitude, cusp_start, cusp_end):
                occupants.append(planet.name)

        # --- Owner: sign lord of house H's cusp sign ---
        cusp_sign_index = int(cusp_start / 30.0) % 12
        owner = _SIGN_LORDS[cusp_sign_index]

        # --- Star lords of the owner (via KP lookup of each planet named owner) ---
        # The "star lord of owner" means: which nakshatra star lord governs
        # the owner planet's longitude.  We look up the owner planet in
        # planet_positions to find its own star lord.
        owner_star_lord: str | None = planet_star_lords.get(owner)

        # --- Star lords of occupants ---
        occupant_star_lords: List[str] = []
        for occ in occupants:
            sl = planet_star_lords.get(occ)
            if sl:
                occupant_star_lords.append(sl)

        # --- Assemble in priority order, deduplicate ---
        ordered: List[str] = []
        seen: set[str] = set()

        def _add(name: str | None) -> None:
            if name and name not in seen:
                seen.add(name)
                ordered.append(name)

        for sl in occupant_star_lords:
            _add(sl)
        for occ in occupants:
            _add(occ)
        if owner_star_lord:
            _add(owner_star_lord)
        _add(owner)

        significators[house_number] = ordered

    return significators


# ---------------------------------------------------------------------------
# Private helpers
# ---------------------------------------------------------------------------

def _planet_in_house(
    planet_lon: float,
    cusp_start: float,
    cusp_end: float,
) -> bool:
    """
    Return True if ``planet_lon`` falls within the house defined by
    [``cusp_start``, ``cusp_end``), handling 0°/360° wrap-around.
    """
    planet_lon = planet_lon % 360.0
    cusp_start = cusp_start % 360.0
    cusp_end = cusp_end % 360.0

    if cusp_start <= cusp_end:
        return cusp_start <= planet_lon < cusp_end
    else:
        # Range wraps around 0°/360° (e.g. house from 350° to 10°)
        return planet_lon >= cusp_start or planet_lon < cusp_end
