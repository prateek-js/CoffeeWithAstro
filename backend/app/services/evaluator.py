"""
Rule evaluation engine.

Evaluates a rule's `condition_tree` (a nested AND/OR/LEAF JSON structure,
per requirements.md #20 / locked decision #12) against a fully computed
chart (the dict produced by app/services/chart_service.py::generate_chart).

Condition tree node shape
--------------------------
No prior task defines the exact JSON keys for condition_tree nodes (Task 13
validates only that it is a JSON object; the rule builder UI that will
produce these trees is Task 15/16, not yet built). This module is the first
consumer, so it establishes the shape:

    AND / OR node:
        {"type": "AND" | "OR", "children": [<node>, ...]}

    LEAF node:
        {
            "type": "LEAF",
            "conditionType": "<condition_type slug, e.g. 'planet_in_house'>",
            "params": {...}                # checker-specific parameters
        }

An AND node with an empty `children` list evaluates to True (vacuous
truth — the standard convention for `all()` over an empty sequence); an OR
node with an empty `children` list evaluates to False (vacuous falsity —
`any()` over an empty sequence).

Divisional chart substitution
------------------------------
`apply_divisional_chart` implements the plan's acceptance criterion:
"Divisional chart target is applied by substituting the requested varga's
planet positions into the chart_data before evaluation." Divisional
(varga) charts have no independent house-cusp system of their own — varga
house placement is conventionally Whole-Sign relative to the varga
Ascendant's sign — so this function also rebuilds a substitute "chalit"
list (natal_house == chalit_house, both Whole-Sign) from the substituted
planets, so that house-based checkers (planet_in_house, house_lord, the
vedic aspect system) continue to work consistently against the divisional
positions. KP data (kp_cusps / kp_planet_sublords / kp_significators) is
left untouched — KP is a D1-only system in this project (Task 7/8) and
divisional-chart KP is not part of any task's scope.
"""
from __future__ import annotations

import copy
from typing import Any, Dict, List

from app.services.conditions import CONDITION_CHECKERS


def evaluate_tree(node: Dict[str, Any], chart_data: Dict[str, Any]) -> bool:
    """
    Recursively evaluate a condition_tree node against chart_data.

    AND nodes return False as soon as any child fails (via `all()`'s
    short-circuiting); OR nodes return True as soon as any child passes
    (via `any()`'s short-circuiting). LEAF nodes dispatch to the
    condition-specific checker named by `conditionType`.

    Raises:
        ValueError: If the node's `type` is missing/unrecognised, or a LEAF
            node's `conditionType` has no registered checker.
    """
    node_type = node.get("type")

    if node_type == "AND":
        children = node.get("children", [])
        return all(evaluate_tree(child, chart_data) for child in children)

    if node_type == "OR":
        children = node.get("children", [])
        return any(evaluate_tree(child, chart_data) for child in children)

    if node_type == "LEAF":
        condition_type = node.get("conditionType")
        checker = CONDITION_CHECKERS.get(condition_type)
        if checker is None:
            raise ValueError(f"Unknown condition type: {condition_type!r}")
        params = node.get("params", {})
        return bool(checker(params, chart_data))

    raise ValueError(f"Unknown condition tree node type: {node_type!r}")


def evaluate_rule(condition_tree: Dict[str, Any], chart_data: Dict[str, Any]) -> bool:
    """Evaluate a single rule's condition_tree. Thin alias over evaluate_tree."""
    return evaluate_tree(condition_tree, chart_data)


def evaluate_rules(rules: List[Any], chart_data: Dict[str, Any]) -> List[Any]:
    """
    Evaluate every rule's condition_tree against chart_data.

    Args:
        rules:      Objects exposing a `.condition_tree` attribute (the
                    `Rule` ORM model, in practice).
        chart_data: Fully computed chart dict (optionally pre-processed by
                    `apply_divisional_chart`).

    Returns:
        The subset of `rules` whose condition_tree evaluates to True.
        A rule whose tree raises ValueError (malformed tree / unknown
        condition type) is treated as not matched rather than aborting the
        whole evaluation run, since one bad rule should not prevent all
        other rules from being evaluated.
    """
    matched = []
    for rule in rules:
        try:
            if evaluate_tree(rule.condition_tree, chart_data):
                matched.append(rule)
        except ValueError:
            continue
    return matched


def apply_divisional_chart(
    chart_data: Dict[str, Any], divisional_chart: str
) -> Dict[str, Any]:
    """
    Return a copy of chart_data with `planets` substituted by the requested
    varga's positions, and `chalit` rebuilt (Whole-Sign) to match.

    Args:
        chart_data:       Fully computed chart dict.
        divisional_chart: Chart name, e.g. "D9" (must be a key of
                          chart_data["divisional_charts"]).

    Returns:
        A new dict (the input is not mutated) with "planets" and "chalit"
        replaced.

    Raises:
        ValueError: If `divisional_chart` is not a known chart name in
            chart_data["divisional_charts"].
    """
    divisional_charts = chart_data.get("divisional_charts", {})
    if divisional_chart not in divisional_charts:
        valid = list(divisional_charts.keys())
        raise ValueError(
            f"Unknown divisional_chart {divisional_chart!r}. Valid names: {valid}"
        )

    varga_planets = divisional_charts[divisional_chart]

    ascendant = next(
        (p for p in varga_planets if p.get("name") == "Ascendant"), None
    )
    if ascendant is None:
        raise ValueError(
            f"Divisional chart {divisional_chart!r} has no Ascendant entry"
        )
    asc_sign_index = ascendant["sign_index"]

    new_chalit = []
    for planet in varga_planets:
        planet_sign = planet["sign_index"]
        natal_house = ((planet_sign - asc_sign_index) % 12) + 1
        new_chalit.append(
            {
                "planet": planet["name"],
                "natal_house": natal_house,
                "chalit_house": natal_house,
            }
        )

    new_chart_data = copy.deepcopy(chart_data)
    new_chart_data["planets"] = copy.deepcopy(varga_planets)
    new_chart_data["chalit"] = new_chalit
    return new_chart_data
