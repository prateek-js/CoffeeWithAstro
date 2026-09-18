"""
Pydantic response model for the 3D chart access-check API (TASK-014).

Field names are aliased to camelCase (see `app.schemas.subscription`'s
docstring for the established pattern) since the frontend proxy passes
this response through verbatim.
"""
from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class ThreeDChartAccessResponse(BaseModel):
    """Response body for GET /three-d-chart/access/{kundli_id}."""

    model_config = ConfigDict(populate_by_name=True)

    has_access: bool = Field(alias="hasAccess")
    expires_at: Optional[datetime] = Field(alias="expiresAt")
    price_in_rupees: int = Field(alias="priceInRupees")
    duration_days: int = Field(alias="durationDays")
    is_premium: bool = Field(alias="isPremium")


class ThreeDChartConfigResponse(BaseModel):
    """Response body for the /admin/three-d-chart-config endpoints (TASK-015).

    Plain snake_case, no aliasing — same convention as `credit_pack.py`'s
    admin CRUD schemas, not the camelCase-aliased convention above (that one
    is specific to the frontend-passthrough access-check response).
    """

    model_config = ConfigDict(from_attributes=True)

    id: str
    price_in_rupees: int
    duration_days: int
    updated_at: datetime


class ThreeDChartConfigUpdate(BaseModel):
    """Request body for PATCH /admin/three-d-chart-config (ADMIN only)."""

    price_in_rupees: Optional[int] = Field(default=None, ge=0)
    duration_days: Optional[int] = Field(default=None, ge=1)
