"""
Business logic for rule CRUD and admin-vs-user visibility scoping.

Visibility rules (requirements.md #25, plan.md Task 13 acceptance criteria):
  - A non-admin User sees their own rules + all admin rules.
  - An Admin sees every rule in the system.

Modification rules (plan.md Task 13 acceptance criteria):
  - Admin rules (is_admin_rule=True) are editable/deletable only by users
    with the ADMIN role (any admin — not restricted to the specific admin
    who created it; requirements.md #25: "editable/deletable only by
    admins").
  - User rules (is_admin_rule=False) are editable/deletable only by their
    owner (requirements.md #25: "private to their creator").

This module deliberately does not validate condition_tree shape (AND/OR/leaf
node structure) — that is out of scope for Task 13 (CRUD only); rule
evaluation is Task 14.

Existence-leak design decision (fix iteration 1, review finding #2):
  `get_rule_for_user` (used by GET /rules/{id}) and `_assert_can_modify`
  (used by PATCH/DELETE /rules/{id}) both now raise 403 — not 404 — for a
  rule that exists but is not visible/permitted to the caller. An earlier
  version had GET return 404 for that case specifically to avoid leaking
  the existence of another user's private rule. That protection never
  actually held: plan.md's Task 13 acceptance criteria explicitly require
  PATCH/DELETE to return 403 for the identical "exists, not mine" scenario,
  so a caller could always distinguish "doesn't exist" (404) from "exists
  but private" (403) simply by issuing a PATCH/DELETE instead of a GET.
  Since the PATCH/DELETE 403 is a fixed AC and cannot change, GET is made
  consistent with them instead — 404 only means "no such rule id"; 403
  means "that rule id exists but you can't access it" — across all three
  /rules/{id} routes.

Tier gating (Task 20, plan.md acceptance criteria for GET /rules and
POST /evaluate):
  Admin rules marked `tier=PREMIUM` are additionally excluded from
  `list_rules`'s result unless the caller's own subscription tier is also
  PREMIUM (`subscription_service.get_subscription_tier` — a caller with no
  Subscription row yet is treated as FREE). This is applied uniformly
  regardless of the caller's `role`: the plan's acceptance criterion reads
  "returns premium admin rules only when user.subscription.tier ==
  PREMIUM" with no role exception, and there is currently no write path
  (RuleCreate/RuleUpdate) that lets any caller — admin or otherwise — set
  `tier=PREMIUM` on a rule via this API, so this cannot yet lock an admin
  out of a rule they created through the app itself.
"""
from __future__ import annotations

import uuid
from typing import List

from fastapi import HTTPException
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import UserContext
from app.models.rule import Rule
from app.schemas.rule import RuleCreate, RuleUpdate
from app.services import subscription_service

ADMIN_ROLE = "ADMIN"


async def create_rule(db: AsyncSession, user: UserContext, data: RuleCreate) -> Rule:
    """
    Create a rule owned by the authenticated user.

    is_admin_rule is set True iff the creating user has the ADMIN role
    (plan.md Task 13 acceptance criterion).
    """
    rule = Rule(
        id=str(uuid.uuid4()),
        user_id=user.user_id,
        name=data.name,
        category_id=data.category_id,
        condition_tree=data.condition_tree,
        sentiment=data.sentiment,
        strength=data.strength,
        summary=data.summary,
        is_admin_rule=(user.role == ADMIN_ROLE),
    )
    db.add(rule)
    await db.commit()
    await db.refresh(rule)
    return rule


async def list_rules(db: AsyncSession, user: UserContext) -> List[Rule]:
    """
    Return the rules visible to this user.

    Admin: all rules. Non-admin User: own rules + all admin rules.

    Additionally excludes any admin rule with tier=PREMIUM unless the
    caller's subscription tier is itself PREMIUM — see this module's
    docstring "Tier gating" note.
    """
    if user.role == ADMIN_ROLE:
        stmt = select(Rule)
    else:
        stmt = select(Rule).where(
            or_(Rule.user_id == user.user_id, Rule.is_admin_rule.is_(True))
        )

    result = await db.execute(stmt.order_by(Rule.created_at.desc()))
    rules = list(result.scalars().all())

    tier = (
        subscription_service.PREMIUM_TIER
        if user.role == ADMIN_ROLE
        else await subscription_service.get_subscription_tier(db, user.user_id)
    )
    if tier != subscription_service.PREMIUM_TIER:
        rules = [
            rule
            for rule in rules
            if not (
                rule.is_admin_rule and rule.tier == subscription_service.PREMIUM_TIER
            )
        ]

    return rules


async def get_rule_for_user(db: AsyncSession, user: UserContext, rule_id: str) -> Rule:
    """
    Return a single rule if it exists and is visible to this user.

    Raises 404 if no rule with this id exists at all. Raises 403 if the
    rule exists but is not visible to the requester (a private rule
    belonging to someone else) — see the module docstring's "Existence-leak
    design decision" note for why this deliberately matches the 403 that
    PATCH/DELETE already return for the same scenario, rather than 404.
    """
    rule = await _get_rule_or_404(db, rule_id)
    if not _is_visible(rule, user):
        raise HTTPException(status_code=403, detail="You do not have access to this rule")
    return rule


async def update_rule(
    db: AsyncSession, user: UserContext, rule_id: str, data: RuleUpdate
) -> Rule:
    """
    Apply a partial update to a rule.

    Raises 404 if the rule does not exist, 403 if the user is not permitted
    to modify it (see module docstring for the ownership rules).
    """
    rule = await _get_rule_or_404(db, rule_id)
    _assert_can_modify(rule, user)

    updates = data.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(rule, field, value)

    await db.commit()
    await db.refresh(rule)
    return rule


async def delete_rule(db: AsyncSession, user: UserContext, rule_id: str) -> None:
    """
    Delete a rule.

    Raises 404 if the rule does not exist, 403 if the user is not permitted
    to delete it (see module docstring for the ownership rules).
    """
    rule = await _get_rule_or_404(db, rule_id)
    _assert_can_modify(rule, user)
    await db.delete(rule)
    await db.commit()


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

async def _get_rule_or_404(db: AsyncSession, rule_id: str) -> Rule:
    result = await db.execute(select(Rule).where(Rule.id == rule_id))
    rule = result.scalar_one_or_none()
    if rule is None:
        raise HTTPException(status_code=404, detail=f"Rule not found: {rule_id}")
    return rule


def _is_visible(rule: Rule, user: UserContext) -> bool:
    if user.role == ADMIN_ROLE:
        return True
    return rule.user_id == user.user_id or rule.is_admin_rule


def _assert_can_modify(rule: Rule, user: UserContext) -> None:
    if rule.is_admin_rule:
        if user.role != ADMIN_ROLE:
            raise HTTPException(
                status_code=403, detail="Only admins can modify admin rules"
            )
    else:
        if rule.user_id != user.user_id:
            raise HTTPException(
                status_code=403, detail="You do not own this rule"
            )
