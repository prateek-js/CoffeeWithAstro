"""
Leaf condition checker: "house lord placement".

Params:
    house           (int)  House number, 1-12, whose ruling sign lord is
                    being checked.
    placed_in_house (int)  House number, 1-12, where that lord planet must
                    currently be placed for the condition to pass.

Determines the sign occupying `house` via the Whole-Sign convention relative
to the sidereal Ascendant (chart_data["planets"]'s "Ascendant" entry, which
is already sidereal per get_planet_positions_with_location — see the
coordinate-system note in planet_in_house.py), looks up that sign's
traditional ruling planet, then checks that planet's own house placement via
chart_data["chalit"]["natal_house"] (sidereal-consistent, never derived from
house_cusps + sign math).

Traditional Vedic sign rulership uses only the 7 classical planets (no
Uranus/Neptune/Pluto, no Rahu/Ketu as sign lords) — the same convention as
app/astro/kp.py's _SIGN_LORDS table. Duplicated here (rather than imported)
because it is a private module-level constant in kp.py and this is a
distinct, non-KP-specific use of the same static astrological fact.
"""
from __future__ import annotations

from typing import Any, Dict, List, Optional

# Sign index [0-11] -> traditional ruling planet.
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


def _find_planet(chart_data: Dict[str, Any], planet_name: str) -> Optional[dict]:
    for p in chart_data.get("planets", []):
        if p.get("name") == planet_name:
            return p
    return None


def _find_chalit_entry(chart_data: Dict[str, Any], planet_name: str) -> Optional[dict]:
    for entry in chart_data.get("chalit", []):
        if entry.get("planet") == planet_name:
            return entry
    return None


def check(params: Dict[str, Any], chart_data: Dict[str, Any]) -> bool:
    house = params.get("house")
    placed_in_house = params.get("placed_in_house")
    if house is None or placed_in_house is None:
        return False

    ascendant = _find_planet(chart_data, "Ascendant")
    if ascendant is None:
        return False

    asc_sign_index = ascendant.get("sign_index")
    if asc_sign_index is None:
        return False

    house_sign_index = (asc_sign_index + (house - 1)) % 12
    lord = _SIGN_LORDS[house_sign_index]

    lord_entry = _find_chalit_entry(chart_data, lord)
    if lord_entry is None:
        return False

    return lord_entry.get("natal_house") == placed_in_house
