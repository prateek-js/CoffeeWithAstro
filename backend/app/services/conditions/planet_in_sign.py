"""
Leaf condition checker: "planet in sign".

Params:
    planet (str)            Planet name, e.g. "Venus".
    sign   (str, optional)  Sign name, e.g. "Libra" (case-insensitive).
    sign_index (int, optional)  Sign index [0, 11] (0 = Aries). One of
               `sign` / `sign_index` must be provided; `sign` takes
               precedence if both are given.

Reads chart_data["planets"] (sidereal / Lahiri longitudes — see
chart_service.py), which is the coordinate system planet.sign_index /
planet.sign_name are already computed in, so no additional coordinate
conversion is required here.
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

    sign = params.get("sign")
    if sign is not None:
        return str(planet.get("sign_name", "")).lower() == str(sign).lower()

    sign_index = params.get("sign_index")
    if sign_index is not None:
        return planet.get("sign_index") == sign_index

    return False
