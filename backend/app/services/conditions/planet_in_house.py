"""
Leaf condition checker: "planet in house".

Params:
    planet     (str)  Planet name, e.g. "Mars" (must match a name in
               chart_data["planets"] / chart_data["chalit"]).
    house      (int)  House number, 1-12.
    house_type (str)  Optional. "natal" (default) or "chalit". Selects which
               of chalit's two house fields to compare against — see below.

Coordinate-system note (see chart_service.py / vedic.py::compute_chalit_chart):
    House placement MUST be read from chart_data["chalit"][i]["natal_house"]
    (or ["chalit_house"]), never derived from chart_data["house_cusps"] +
    sign arithmetic — house_cusps is tropical while chalit's house fields are
    already computed on the sidereal (Lahiri) planet longitudes. "natal_house"
    is the classical Whole-Sign house (sign of planet relative to Ascendant's
    sign); "chalit_house" is the Bhava Madhya (quadrant) house. Vedic rule
    conditions conventionally mean the Whole-Sign house unless a rule creator
    explicitly asks for the Chalit variant, hence "natal" is the default.
"""
from __future__ import annotations

from typing import Any, Dict, Optional


def _find_chalit_entry(chart_data: Dict[str, Any], planet_name: str) -> Optional[dict]:
    for entry in chart_data.get("chalit", []):
        if entry.get("planet") == planet_name:
            return entry
    return None


def check(params: Dict[str, Any], chart_data: Dict[str, Any]) -> bool:
    planet_name = params.get("planet")
    house = params.get("house")
    house_type = params.get("house_type", "natal")

    if planet_name is None or house is None:
        return False

    entry = _find_chalit_entry(chart_data, planet_name)
    if entry is None:
        return False

    field = "chalit_house" if house_type == "chalit" else "natal_house"
    return entry.get(field) == house
