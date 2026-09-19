"""
FastAPI route handler for rule evaluation.

Routes:
  POST /evaluate — evaluate all rules visible to the caller against a
                   kundli's chart, return only the matched rules grouped
                   by category and sorted by strength descending.

Auth dependency (`get_current_user`) is declared before the DB dependency
in the endpoint signature, per the ordering established in Task 11.

No dedicated schemas/evaluate.py module exists (not listed among this
task's files to create) — the small request model is defined locally here,
mirroring the pattern already used in app/routers/categories.py for
CategoryCreate/CategoryResponse.

`condition_tree` redaction (fix iteration 1, review finding: Critical #1):
  requirements.md #19a: "The condition tree of admin rules is never exposed
  to end users — only name, description, tier, sentiment, strength, and
  summary are visible." Task 13's `RuleResponse` schema (app/schemas/rule.py)
  always includes `condition_tree` with no notion of caller identity, so
  reusing it verbatim here leaked every matched admin rule's full tree to
  any authenticated non-admin caller — this is precisely the "results"
  surface #19a is meant to protect (requirements.md #24/#25).

  Fixed locally to this endpoint (not by changing Task 13's `RuleResponse`):
  `EvaluatedRuleResponse` below is a `RuleResponse` subclass with
  `condition_tree` made `Optional` (default `None`), and `_serialize_rule`
  nulls it out iff `rule.is_admin_rule` and the caller is not an admin.
  A non-admin's own user rule (`is_admin_rule=False`) always keeps its
  tree — #19a only restricts *admin* rules, and only from *end users*, not
  from an owner viewing their own rule or from an admin viewing any rule.

  Scope decision: this is Option A (endpoint-local fix) rather than Option B
  (changing `RuleResponse` itself). `GET /rules` (Task 13, already approved)
  reuses the same `RuleResponse` and has the identical latent leak for any
  admin rule it returns — this is a known, explicitly-flagged follow-up, not
  a silent deferral; see task-14-summary.md's Fix Iteration 1 section.
"""
from __future__ import annotations

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import UserContext, get_current_user
from app.database import get_db
from app.models.category import Category
from app.models.kundli import Kundli
from app.schemas.rule import RuleResponse
from app.services import rule_service
from app.services.chart_service import generate_chart
from app.services.evaluator import apply_divisional_chart, evaluate_rules
from app.services.rule_service import ADMIN_ROLE

router = APIRouter(tags=["evaluate"])


class EvaluateRequest(BaseModel):
    """Request body for POST /evaluate."""

    kundli_id: str
    house_system: str = Field(default="P", pattern="^[PW]$")
    divisional_chart: Optional[str] = None


class EvaluatedRuleResponse(RuleResponse):
    """
    Response shape for a single matched rule returned by POST /evaluate.

    Identical to Task 13's `RuleResponse` except `condition_tree` is
    `Optional` (default `None`) so it can be redacted for admin rules when
    the caller is not an admin — see this module's docstring.
    """

    condition_tree: Optional[Dict[str, Any]] = None


def _serialize_rule(rule: Any, user: UserContext) -> EvaluatedRuleResponse:
    """
    Build the caller-visible response for one matched rule, redacting
    `condition_tree` when `rule` is an admin rule and `user` is not an
    admin (requirements.md #19a).
    """
    data = RuleResponse.model_validate(rule).model_dump()
    if rule.is_admin_rule and user.role != ADMIN_ROLE:
        data["condition_tree"] = None
    return EvaluatedRuleResponse(**data)


_UNCATEGORIZED = "Uncategorized"


@router.post("/evaluate", response_model=Dict[str, List[EvaluatedRuleResponse]])
async def post_evaluate(
    request: EvaluateRequest,
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Evaluate every rule visible to the caller against the kundli's chart.

    Steps:
      1. Generate (or fetch cached) chart data for the kundli.
      2. If `divisional_chart` is given, substitute that varga's planet
         positions into chart_data before evaluation.
      3. Fetch the rules visible to the caller (rule_service.list_rules —
         own rules + all admin rules for a non-admin, all rules for an
         admin; the same scoping Task 13 established for GET /rules).
      4. Evaluate each rule's condition_tree; keep only the matches.
      5. Group matches by category name, sort each group by strength
         descending with user rules ahead of admin rules on a strength
         tie.

    Returns 404 if the kundli does not exist.
    Returns 403 if the kundli belongs to another user.
    Returns 422 for validation errors (invalid house_system, unknown
    divisional_chart name, or a malformed condition_tree top-level shape).
    """
    # Ownership check (same 404-before-403 convention as POST /chart and
    # GET /chart/{id} in chart.py): resolve the kundli first so a caller
    # can neither generate/cache another user's chart nor receive matched
    # rules derived from their natal data. Runs before generate_chart and
    # before any rule evaluation.
    result = await db.execute(select(Kundli).where(Kundli.id == request.kundli_id))
    kundli = result.scalar_one_or_none()
    if kundli is None:
        raise HTTPException(
            status_code=404, detail=f"Kundli not found: {request.kundli_id}"
        )
    if kundli.user_id != user.user_id and not user.is_admin:
        raise HTTPException(
            status_code=403,
            detail=(
                f"Kundli {request.kundli_id} does not belong to the requesting user"
            ),
        )

    try:
        chart_data = await generate_chart(
            kundli_id=request.kundli_id,
            house_system=request.house_system,
            transit_date=None,
            db=db,
        )
    except ValueError as exc:
        msg = str(exc)
        if "not found" in msg.lower():
            raise HTTPException(status_code=404, detail=msg)
        raise HTTPException(status_code=422, detail=msg)

    if request.divisional_chart:
        try:
            chart_data = apply_divisional_chart(chart_data, request.divisional_chart)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc))

    rules = await rule_service.list_rules(db, user)
    matched_rules = evaluate_rules(rules, chart_data)

    category_names = await _resolve_category_names(db, matched_rules)

    grouped: Dict[str, List] = {}
    for rule in matched_rules:
        category_name = category_names.get(rule.category_id, _UNCATEGORIZED)
        grouped.setdefault(category_name, []).append(rule)

    for category_name, category_rules in grouped.items():
        category_rules.sort(key=lambda r: (-r.strength, r.is_admin_rule))

    return {
        category_name: [_serialize_rule(rule, user) for rule in category_rules]
        for category_name, category_rules in grouped.items()
    }


async def _resolve_category_names(db: AsyncSession, rules: List) -> Dict[str, str]:
    """Map each distinct non-null category_id among `rules` to its name."""
    category_ids = {rule.category_id for rule in rules if rule.category_id is not None}
    if not category_ids:
        return {}

    result = await db.execute(select(Category).where(Category.id.in_(category_ids)))
    categories = result.scalars().all()
    return {category.id: category.name for category in categories}
