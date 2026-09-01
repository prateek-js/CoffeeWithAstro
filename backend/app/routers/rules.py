"""
FastAPI route handlers for rule CRUD.

Routes:
  POST   /rules          — create a rule owned by the authenticated user
  GET    /rules          — list rules visible to the authenticated user
  GET    /rules/{id}     — fetch a single rule
  PATCH  /rules/{id}     — partially update a rule
  DELETE /rules/{id}     — delete a rule

Visibility/ownership rules are implemented in app.services.rule_service —
see that module's docstring for the exact scoping and permission logic.

Auth dependency (`get_current_user`) is declared before the DB dependency
in every endpoint signature, per the ordering established in Task 11: this
guarantees an unauthenticated/invalid request is rejected with a clean 401
before FastAPI ever resolves `get_db` (which raises 500 if DATABASE_URL is
not configured).
"""
from __future__ import annotations

from typing import Any, List

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import UserContext, get_current_user
from app.database import get_db
from app.schemas.rule import (
    RuleCreate,
    RuleRedactedResponse,
    RuleResponse,
    RuleUpdate,
)
from app.services import rule_service
from app.services.rule_service import ADMIN_ROLE

router = APIRouter(tags=["rules"])


@router.post("/rules", response_model=RuleResponse, status_code=status.HTTP_201_CREATED)
async def post_rule(
    data: RuleCreate,
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Create a rule owned by the authenticated user."""
    return await rule_service.create_rule(db, user, data)


def _redact(rule: Any, user: UserContext) -> RuleRedactedResponse:
    """
    Build the caller-visible response for one rule, nulling `condition_tree`
    when the rule is an admin rule and the caller is not an admin
    (requirements.md #19a) — the same pattern POST /evaluate uses via
    evaluate._serialize_rule.
    """
    data = RuleResponse.model_validate(rule).model_dump()
    if rule.is_admin_rule and user.role != ADMIN_ROLE:
        data["condition_tree"] = None
    return RuleRedactedResponse(**data)


@router.get("/rules", response_model=List[RuleRedactedResponse])
async def get_rules(
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    List rules visible to the authenticated user.

    Non-admin User: own rules + all admin rules.
    Admin: every rule in the system.

    `condition_tree` is redacted (null) for admin rules when the caller
    is not an ADMIN — see this module's `_redact`.
    """
    rules = await rule_service.list_rules(db, user)
    return [_redact(rule, user) for rule in rules]


@router.get("/rules/{rule_id}", response_model=RuleRedactedResponse)
async def get_rule(
    rule_id: str,
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Fetch a single rule.

    Returns 404 if no rule with this id exists. Returns 403 if the rule
    exists but is not visible to the requester (e.g. another user's private
    rule) — see rule_service's module docstring "Existence-leak design
    decision" note for why this deliberately matches the 403 that
    PATCH/DELETE return for the identical scenario, instead of using 404.

    `condition_tree` is redacted (null) for admin rules when the caller
    is not an ADMIN — see this module's `_redact`.
    """
    return _redact(await rule_service.get_rule_for_user(db, user, rule_id), user)


@router.patch("/rules/{rule_id}", response_model=RuleResponse)
async def patch_rule(
    rule_id: str,
    data: RuleUpdate,
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Partially update a rule.

    Returns 404 if the rule does not exist. Returns 403 if the user is not
    the rule owner (user rules) or not an Admin (admin rules).
    """
    return await rule_service.update_rule(db, user, rule_id, data)


@router.delete("/rules/{rule_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_rule(
    rule_id: str,
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Delete a rule.

    Returns 404 if the rule does not exist. Returns 403 if the user is not
    the rule owner (user rules) or not an Admin (admin rules).
    """
    await rule_service.delete_rule(db, user, rule_id)
