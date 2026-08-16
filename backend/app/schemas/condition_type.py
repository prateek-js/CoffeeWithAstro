"""
Pydantic request/response models for the condition-type API.

Mirrors the SQLAlchemy `ConditionType` model (app/models/condition_type.py):
  name, slug, paramSchema (JSONB), createdAt, createdBy.

Condition types are the extensibility mechanism described in
requirements.md #21: admins can define new leaf condition types from the
control panel; `param_schema` describes the parameter inputs the rule
builder UI should render for that condition type. Its shape is not
validated beyond being a JSON object — the schema-of-a-schema is left to
the rule builder / admin UI, not this backend layer.
"""
from __future__ import annotations

from datetime import datetime
from typing import Any, Dict

from pydantic import BaseModel, ConfigDict, Field


class ConditionTypeCreate(BaseModel):
    """Request body for POST /condition-types (ADMIN only)."""

    name: str = Field(min_length=1)
    slug: str = Field(min_length=1)
    param_schema: Dict[str, Any]


class ConditionTypeResponse(BaseModel):
    """Response shape for GET/POST /condition-types."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    slug: str
    param_schema: Dict[str, Any]
    created_at: datetime
    created_by: str
