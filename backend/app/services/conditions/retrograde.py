"""
Leaf condition checker: "retrograde planet".

Params:
    planet     (str)   Planet name, e.g. "Saturn".
    retrograde (bool)  Optional, default True. When True, the condition
               passes if the planet IS retrograde; when False, passes if
               the planet is direct (not retrograde). This lets a rule
               creator also express "planet is NOT retrograde" with the
               same condition type.

Reads chart_data["planets"]["retrograde"] (already computed as
speed < 0 in app/astro/ephemeris.py::_build_planet_data).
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

    expected = params.get("retrograde", True)
    return bool(planet.get("retrograde")) == bool(expected)
