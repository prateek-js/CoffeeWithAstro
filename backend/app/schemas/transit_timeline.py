"""
Pydantic response model for the transit timeline access-check API (TASK-035).

Field names are aliased to camelCase (see `app.schemas.subscription`'s
docstring for the established pattern) since the frontend proxy passes
this response through verbatim — a deliberate clone of
`three_d_chart.py`'s schemas, not a shared abstraction.
"""
from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class TransitTimelineAccessResponse(BaseModel):
    """Response body for GET /transit-timeline/access/{kundli_id}."""

    model_config = ConfigDict(populate_by_name=True)

    has_access: bool = Field(alias="hasAccess")
    expires_at: Optional[datetime] = Field(alias="expiresAt")
    price_in_rupees: int = Field(alias="priceInRupees")
    duration_days: int = Field(alias="durationDays")
    is_premium: bool = Field(alias="isPremium")


class TransitTimelineConfigResponse(BaseModel):
    """Response body for the /admin/transit-timeline-config endpoints.

    Plain snake_case, no aliasing — same convention as
    `three_d_chart.py`'s admin schemas, not the camelCase-aliased
    convention above (that one is specific to the frontend-passthrough
    access-check response).
    """

    model_config = ConfigDict(from_attributes=True)

    id: str
    price_in_rupees: int
    duration_days: int
    updated_at: datetime


class TransitTimelineConfigUpdate(BaseModel):
    """Request body for PATCH /admin/transit-timeline-config (ADMIN only)."""

    price_in_rupees: Optional[int] = Field(default=None, ge=0)
    duration_days: Optional[int] = Field(default=None, ge=1)
