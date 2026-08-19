"""
Leaf condition checker: "planet state" (exalted / debilitated / own sign /
combust).

Params:
    planet (str)  Planet name, e.g. "Mars".
    state  (str)  One of "exalted", "debilitated", "own_sign", "combust".

Reads chart_data["planets"] (sidereal / Lahiri longitudes).

Classical Vedic exaltation (uccha), debilitation (neecha), and own-sign
(swakshetra) tables — standard astrological constants, not project-specific,
so they are kept local to this checker rather than added to
app/astro/constants.py (which is outside this task's file list). Rahu/Ketu
exaltation and debilitation follow one common convention (Rahu exalted in
Gemini / debilitated in Sagittarius, Ketu the reverse); Rahu/Ketu have no
own sign in classical Vedic astrology.

Sign indices: 0=Aries, 1=Taurus, ..., 11=Pisces (see app/astro/constants.py).
"""
from __future__ import annotations

from typing import Any, Dict, List, Optional

# Exaltation sign index per planet.
_EXALTATION_SIGN: Dict[str, int] = {
    "Sun": 0,        # Aries
    "Moon": 1,       # Taurus
    "Mars": 9,       # Capricorn
    "Mercury": 5,    # Virgo
    "Jupiter": 3,    # Cancer
    "Venus": 11,     # Pisces
    "Saturn": 6,     # Libra
    "Rahu": 2,       # Gemini (common convention)
    "Ketu": 8,       # Sagittarius
}

# Debilitation sign index per planet (opposite of exaltation).
_DEBILITATION_SIGN: Dict[str, int] = {
    "Sun": 6,        # Libra
    "Moon": 7,       # Scorpio
    "Mars": 3,       # Cancer
    "Mercury": 11,   # Pisces
    "Jupiter": 9,    # Capricorn
    "Venus": 5,      # Virgo
    "Saturn": 0,     # Aries
    "Rahu": 8,       # Sagittarius
    "Ketu": 2,       # Gemini
}

# Own sign(s) per planet (swakshetra). Rahu/Ketu have none classically.
_OWN_SIGNS: Dict[str, List[int]] = {
    "Sun": [4],           # Leo
    "Moon": [3],          # Cancer
    "Mars": [0, 7],        # Aries, Scorpio
    "Mercury": [2, 5],      # Gemini, Virgo
    "Jupiter": [8, 11],     # Sagittarius, Pisces
    "Venus": [1, 6],        # Taurus, Libra
    "Saturn": [9, 10],      # Capricorn, Aquarius
}

# Orb (degrees) within which a planet is considered combust (too close to the Sun).
_COMBUST_ORB: float = 8.0


def _find_planet(chart_data: Dict[str, Any], planet_name: str) -> Optional[dict]:
    for p in chart_data.get("planets", []):
        if p.get("name") == planet_name:
            return p
    return None


def _angular_separation(lon1: float, lon2: float) -> float:
    """Smallest angular separation between two longitudes, in [0, 180]."""
    diff = abs(lon1 - lon2) % 360.0
    return min(diff, 360.0 - diff)


def check(params: Dict[str, Any], chart_data: Dict[str, Any]) -> bool:
    planet_name = params.get("planet")
    state = params.get("state")
    if planet_name is None or state is None:
        return False

    planet = _find_planet(chart_data, planet_name)
    if planet is None:
        return False

    sign_index = planet.get("sign_index")

    if state == "exalted":
        return _EXALTATION_SIGN.get(planet_name) == sign_index

    if state == "debilitated":
        return _DEBILITATION_SIGN.get(planet_name) == sign_index

    if state == "own_sign":
        return sign_index in _OWN_SIGNS.get(planet_name, [])

    if state == "combust":
        if planet_name == "Sun":
            return False  # the Sun cannot be combust with itself
        sun = _find_planet(chart_data, "Sun")
        if sun is None:
            return False
        return _angular_separation(planet["longitude"], sun["longitude"]) <= _COMBUST_ORB

    return False
