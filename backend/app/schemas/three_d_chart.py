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
