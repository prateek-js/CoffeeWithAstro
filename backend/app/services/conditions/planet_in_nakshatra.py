"""
Leaf condition checker: "planet in nakshatra".

Params:
    planet     (str)            Planet name, e.g. "Moon".
    nakshatra  (str, optional)  Nakshatra name, e.g. "Pushya"
               (case-insensitive).
    nakshatra_index (int, optional)  Nakshatra index [0, 26]. One of
               `nakshatra` / `nakshatra_index` must be provided; `nakshatra`
               takes precedence if both are given.

Reads chart_data["planets"] (sidereal / Lahiri longitudes).
"""
from __future__ import annotations

from typing import Any, Dict, Optional


def _find_planet(chart_data: Dict[str, Any], planet_name: str) -> Optional[dict]:
    for p in chart_data.get("planets", []):
        if p.get("name") == planet_name:
            return p
    return None


def check(params: Dict[str, Any], chart_data: Dict[str, Any]) -> bool:
    planet_name = params.get("planet")
    if planet_name is None:
        return False

    planet = _find_planet(chart_data, planet_name)
    if planet is None:
        return False

    nakshatra = params.get("nakshatra")
    if nakshatra is not None:
        return str(planet.get("nakshatra_name", "")).lower() == str(nakshatra).lower()

    nakshatra_index = params.get("nakshatra_index")
    if nakshatra_index is not None:
        return planet.get("nakshatra_index") == nakshatra_index

    return False
