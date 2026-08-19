"""
Leaf condition checker: "KP significators".

Params:
    house  (int)  House number, 1-12.
    planet (str)  Planet name, e.g. "Jupiter".

Passes if `planet` appears anywhere in chart_data["kp_significators"][house]
(a list of planet-name strings computed by
app/astro/kp.py::compute_kp_significators, in priority order: star lords of
occupants, occupants, star lord of the house owner, house owner).

chart_data["kp_significators"] keys are strings (JSON-serialised house
numbers — see chart_service.py's `kp_sig_serialised`), so `house` is coerced
to str for the lookup.
"""
from __future__ import annotations

from typing import Any, Dict


def check(params: Dict[str, Any], chart_data: Dict[str, Any]) -> bool:
    house = params.get("house")
    planet = params.get("planet")
    if house is None or planet is None:
        return False

    significators = chart_data.get("kp_significators", {})
    house_significators = significators.get(str(house), [])
    return planet in house_significators
