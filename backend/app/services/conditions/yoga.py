"""
Leaf condition checker: "specific yoga present".

Per requirements.md #22 (locked decision #5) and plan.md Task 14's scope:
yoga conditions are a manual assertion only. The rule creator specifies that
a named yoga (e.g. "Gajakesari Yoga") is present as a condition; the engine
does not auto-detect or validate named yogas against the chart. This checker
therefore always returns True when it is reached during tree evaluation —
the engine trusts the rule creator's assertion.

Params:
    yogaName (str, optional)  Free-text name of the yoga, for display/audit
              purposes only. Not validated or used in the boolean result.
"""
from __future__ import annotations

from typing import Any, Dict


def check(params: Dict[str, Any], chart_data: Dict[str, Any]) -> bool:  # noqa: ARG001
    return True
