"""
Leaf condition checker: "planet in nakshatra pada".

Params:
    planet (str)  Planet name, e.g. "Moon".
    pada   (int)  Nakshatra pada, 1-4.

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
    pada = params.get("pada")
    if planet_name is None or pada is None:
        return False

    planet = _find_planet(chart_data, planet_name)
    if planet is None:
        return False

    return planet.get("pada") == pada
