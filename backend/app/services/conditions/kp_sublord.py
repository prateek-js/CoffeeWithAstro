"""
Leaf condition checker: "KP sublord of house cusp" (also supports a
planet's own KP sublord, since both are KP-sublord lookups against the same
underlying table — app/astro/kp.py::get_kp_sublord).

Params:
    lord      (str)  Expected lord name, e.g. "Mercury".
    lord_type (str)  Optional, default "sub_lord". One of "star_lord",
              "sub_lord", "sub_sub_lord".
    house     (int)  House number, 1-12. Checks chart_data["kp_cusps"].
              Provide exactly one of `house` / `planet`.
    planet    (str)  Planet name. Checks chart_data["kp_planet_sublords"].
              Provide exactly one of `house` / `planet`.

chart_service.py already computes kp_cusps / kp_planet_sublords using the
Krishnamurti-ayanamsa sidereal cusps and planet positions (see
app/astro/kp.py) — no re-computation is needed here, only a lookup against
the already-cached chart_data.
"""
from __future__ import annotations

from typing import Any, Dict, Optional

_VALID_LORD_TYPES = {"star_lord", "sub_lord", "sub_sub_lord"}


def check(params: Dict[str, Any], chart_data: Dict[str, Any]) -> bool:
    lord = params.get("lord")
    lord_type = params.get("lord_type", "sub_lord")
    if lord is None or lord_type not in _VALID_LORD_TYPES:
        return False

    house = params.get("house")
    planet = params.get("planet")

    if house is not None:
        for cusp in chart_data.get("kp_cusps", []):
            if cusp.get("cusp_number") == house:
                return cusp.get(lord_type) == lord
        return False

    if planet is not None:
        for entry in chart_data.get("kp_planet_sublords", []):
            if entry.get("planet") == planet:
                return entry.get(lord_type) == lord
        return False

    return False
