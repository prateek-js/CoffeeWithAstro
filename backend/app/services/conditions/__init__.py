"""
Registry mapping condition_type slugs to their leaf checker functions.

Each checker module exposes a single `check(params: dict, chart_data: dict)
-> bool` function. `CONDITION_CHECKERS` is consumed by
app/services/evaluator.py when dispatching a LEAF condition-tree node.

The slugs here match the initial 11 condition types from requirements.md
#20 (locked decision #12): planet in house, planet in sign, planet in
nakshatra, planet in nakshatra pada, planet state, retrograde planet,
aspect between two planets, house lord placement, KP sublord of house
cusp/planet, KP significators, specific yoga present. Admin-added custom
condition types (requirements.md #21) are out of scope for this registry —
they are stored/surfaced by the condition_types API (Task 13) but are not
yet backed by a checker implementation; see evaluator.py's handling of an
unknown conditionType.
"""
from __future__ import annotations

from typing import Any, Callable, Dict

from app.services.conditions import (
    aspect,
    house_lord,
    kp_significator,
    kp_sublord,
    planet_in_house,
    planet_in_nakshatra,
    planet_in_pada,
    planet_in_sign,
    planet_state,
    retrograde,
    yoga,
)

ConditionChecker = Callable[[Dict[str, Any], Dict[str, Any]], bool]

CONDITION_CHECKERS: Dict[str, ConditionChecker] = {
    "planet_in_house": planet_in_house.check,
    "planet_in_sign": planet_in_sign.check,
    "planet_in_nakshatra": planet_in_nakshatra.check,
    "planet_in_pada": planet_in_pada.check,
    "planet_state": planet_state.check,
    "retrograde": retrograde.check,
    "aspect": aspect.check,
    "house_lord": house_lord.check,
    "kp_sublord": kp_sublord.check,
    "kp_significator": kp_significator.check,
    "yoga": yoga.check,
}
