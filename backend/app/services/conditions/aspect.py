"""
Leaf condition checker: "aspect between two planets".

Params:
    planet1      (str)  First planet name.
    planet2      (str)  Second planet name.
    aspectSystem (str)  "vedic" or "western".
    aspectType   (str, optional, western only)  One of "conjunction",
                 "sextile", "square", "trine", "opposition". When omitted,
                 the condition passes if ANY of the five western aspect
                 types matches within its orb.

--- Vedic (graha drishti) ---

Implements all 7 graha drishti special aspects, computed from natal house
position (chalit's sidereal-consistent "natal_house" field — see the
coordinate-system note in planet_in_house.py; NEVER derive house from
house_cusps + sign math):

  - Universal 7th-house aspect: every planet aspects the house 7 places
    from its own natal house (all planets).
  - Mars: additionally aspects the 4th and 8th houses from its own position.
  - Jupiter: additionally aspects the 5th and 9th houses from its own position.
  - Saturn: additionally aspects the 3rd and 10th houses from its own position.

"planet1 aspects planet2" is evaluated as: does planet1's aspect (from its
own natal house) reach the house planet2 currently occupies?

--- Western (degree-based orb) ---

Aspect types and orbs (angular separation between the two planets'
longitudes, smallest arc, [0, 180]):

  - conjunction: 0°   ± 10°
  - sextile:     60°  ± 6°
  - square:      90°  ± 8°
  - trine:       120° ± 8°
  - opposition:  180° ± 10°
"""
from __future__ import annotations

from typing import Any, Dict, Optional

# (target angle in degrees, orb in degrees)
_WESTERN_ASPECTS: Dict[str, tuple] = {
    "conjunction": (0.0, 10.0),
    "sextile": (60.0, 6.0),
    "square": (90.0, 8.0),
    "trine": (120.0, 8.0),
    "opposition": (180.0, 10.0),
}

# House-count differences (0-indexed, i.e. (target_house - source_house) % 12)
# that constitute the universal 7th aspect plus each planet's special aspects.
_UNIVERSAL_ASPECT_DIFF = 6  # 7th house from self

_SPECIAL_ASPECT_DIFFS: Dict[str, set] = {
    "Mars": {3, 7},      # 4th and 8th houses from self
    "Jupiter": {4, 8},   # 5th and 9th houses from self
    "Saturn": {2, 9},    # 3rd and 10th houses from self
}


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


def _angular_separation(lon1: float, lon2: float) -> float:
    """Smallest angular separation between two longitudes, in [0, 180]."""
    diff = abs(lon1 - lon2) % 360.0
    return min(diff, 360.0 - diff)


def _check_vedic(planet1: str, planet2: str, chart_data: Dict[str, Any]) -> bool:
    entry1 = _find_chalit_entry(chart_data, planet1)
    entry2 = _find_chalit_entry(chart_data, planet2)
    if entry1 is None or entry2 is None:
        return False

    house1 = entry1.get("natal_house")
    house2 = entry2.get("natal_house")
    if house1 is None or house2 is None:
        return False

    diff = (house2 - house1) % 12

    if diff == _UNIVERSAL_ASPECT_DIFF:
        return True

    special_diffs = _SPECIAL_ASPECT_DIFFS.get(planet1)
    if special_diffs and diff in special_diffs:
        return True

    return False


def _check_western(
    planet1: str,
    planet2: str,
    aspect_type: Optional[str],
    chart_data: Dict[str, Any],
) -> bool:
    p1 = _find_planet(chart_data, planet1)
    p2 = _find_planet(chart_data, planet2)
    if p1 is None or p2 is None:
        return False

    separation = _angular_separation(p1["longitude"], p2["longitude"])

    if aspect_type is not None:
        target = _WESTERN_ASPECTS.get(aspect_type)
        if target is None:
            return False
        angle, orb = target
        return abs(separation - angle) <= orb

    # No specific aspect type requested: pass if ANY aspect type matches.
    for angle, orb in _WESTERN_ASPECTS.values():
        if abs(separation - angle) <= orb:
            return True
    return False


def check(params: Dict[str, Any], chart_data: Dict[str, Any]) -> bool:
    planet1 = params.get("planet1")
    planet2 = params.get("planet2")
    aspect_system = params.get("aspectSystem")

    if planet1 is None or planet2 is None or aspect_system is None:
        return False

    if aspect_system == "vedic":
        return _check_vedic(planet1, planet2, chart_data)

    if aspect_system == "western":
        return _check_western(planet1, planet2, params.get("aspectType"), chart_data)

    return False
