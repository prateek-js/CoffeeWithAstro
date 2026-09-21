"""
Pydantic request/response models for the subscription-plan API (Task D).

Mirrors the SQLAlchemy `SubscriptionPlan` model
(app/models/subscription_plan.py). Plain snake_case field names, no
aliasing — `subscription.py`'s camelCase exception does not apply here.

`slug` and `cadence` are immutable after creation (no plan-migration logic
exists), so `SubscriptionPlanUpdate` only exposes the fields an admin can
actually change: display name, price, and active status.
"""
from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, computed_field

PlanCadence = Literal["MONTHLY", "QUARTERLY", "YEARLY"]


class SubscriptionPlanCreate(BaseModel):
    """Request body for POST /admin/subscription-plans (ADMIN only)."""

    slug: str = Field(min_length=1)
    name: str = Field(min_length=1)
    cadence: PlanCadence
    duration_days: int = Field(gt=0)
    price_in_rupees: int = Field(ge=0)
    active: bool = True


class SubscriptionPlanUpdate(BaseModel):
    """Request body for PATCH /admin/subscription-plans/{id} (ADMIN only)."""

    name: Optional[str] = Field(default=None, min_length=1)
    price_in_rupees: Optional[int] = Field(default=None, ge=0)
    active: Optional[bool] = None


class SubscriptionPlanResponse(BaseModel):
    """Response shape for the subscription-plan endpoints."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    slug: str
    name: str
    cadence: PlanCadence
    duration_days: int
    price_in_rupees: int
    active: bool
    created_at: datetime
    updated_at: datetime

    @computed_field
    @property
    def credits(self) -> int:
        from app.services.subscription_plan_service import DEFAULT_PLAN_CREDITS
        cadence_str = str(self.cadence).upper()
        return DEFAULT_PLAN_CREDITS.get(cadence_str, max(100, self.duration_days * 3))
