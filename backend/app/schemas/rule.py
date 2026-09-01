"""
Pydantic request/response models for the rule CRUD API.

Rule shape mirrors the SQLAlchemy `Rule` model (app/models/rule.py), which
mirrors the Prisma `Rule` model (frontend/prisma/schema.prisma):
  name, categoryId, conditionTree, sentiment, strength, summary, isAdminRule.

The `condition_tree` field is validated only as a well-formed JSON *object*
at this layer (Dict[str, Any]) — no validation of AND/OR/leaf node shape.
Deeper condition-tree shape validation is out of scope for this task; it
belongs to the rule evaluation engine (Task 14) and/or the rule builder UI.

`tier` and `description` (admin-rule-specific fields from requirements.md
#19a/#30b) are deliberately NOT included here — they are added to the Rule
model in a later schema-migration task (plan.md Task 19), not this one.
"""
from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

Sentiment = Literal["positive", "negative", "neutral"]


class RuleBase(BaseModel):
    """Fields a caller may set when creating or fully specifying a rule."""

    name: str = Field(min_length=1)
    category_id: Optional[str] = None
    condition_tree: Dict[str, Any]
    sentiment: Sentiment
    strength: int = Field(ge=1, le=10)
    summary: str = Field(min_length=1)


class RuleCreate(RuleBase):
    """Request body for POST /rules."""


class RuleUpdate(BaseModel):
    """
    Request body for PATCH /rules/{id}.

    All fields optional; only fields explicitly provided are updated
    (see rule_service.update_rule's use of model_dump(exclude_unset=True)).
    """

    name: Optional[str] = Field(default=None, min_length=1)
    category_id: Optional[str] = None
    condition_tree: Optional[Dict[str, Any]] = None
    sentiment: Optional[Sentiment] = None
    strength: Optional[int] = Field(default=None, ge=1, le=10)
    summary: Optional[str] = Field(default=None, min_length=1)


class RuleResponse(RuleBase):
    """Response shape for all rule endpoints."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    is_admin_rule: bool
    created_at: datetime
    updated_at: datetime


class RuleRedactedResponse(RuleResponse):
    """
    Response shape for GET /rules and GET /rules/{id} with
    `condition_tree` made `Optional` (default `None`) so it can be
    redacted for admin rules when the caller is not an admin — see
    app/routers/rules.py. Mirrors evaluate.py's EvaluatedRuleResponse.
    """

    condition_tree: Optional[Dict[str, Any]] = None
