"""
Pydantic request/response models for the discount-code API (Task D).

Mirrors the SQLAlchemy `DiscountCode` model (app/models/discount_code.py).
Plain snake_case field names, no aliasing.

`discount_value` means different things depending on `discount_type`: a
0-100 percentage for PERCENT, or a whole-rupee amount for FIXED_AMOUNT. The
`@model_validator` below enforces the PERCENT range at the API boundary;
`discount_service.apply_discount` enforces the FIXED_AMOUNT floor-at-zero
rule at apply time (a rupee amount larger than the payment total is valid
input here, just fully absorbed rather than going negative).
"""
from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator

DiscountType = Literal["PERCENT", "FIXED_AMOUNT"]


class DiscountCodeCreate(BaseModel):
    """Request body for POST /admin/discount-codes (ADMIN only)."""

    code: str = Field(min_length=1)
    discount_type: DiscountType
    discount_value: int = Field(gt=0)
    max_redemptions: Optional[int] = Field(default=None, gt=0)
    active: bool = True
    expires_at: Optional[datetime] = None

    @model_validator(mode="after")
    def _validate_percent_range(self) -> "DiscountCodeCreate":
        if self.discount_type == "PERCENT" and not (1 <= self.discount_value <= 100):
            raise ValueError("discount_value must be between 1 and 100 for PERCENT codes")
        return self


class DiscountCodeUpdate(BaseModel):
    """Request body for PATCH /admin/discount-codes/{id} (ADMIN only)."""

    max_redemptions: Optional[int] = Field(default=None, gt=0)
    active: Optional[bool] = None
    expires_at: Optional[datetime] = None


class DiscountCodeResponse(BaseModel):
    """Response shape for the discount-code endpoints."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    code: str
    discount_type: DiscountType
    discount_value: int
    max_redemptions: Optional[int]
    redeemed_count: int
    active: bool
    expires_at: Optional[datetime]
    created_at: datetime
    updated_at: datetime
