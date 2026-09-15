"""
Pydantic request/response models for the credit-pack API (Task G).

Mirrors the SQLAlchemy `CreditPack` model
(app/models/credit_pack.py). Plain snake_case field names, no
aliasing — same convention as `subscription_plan.py`.

`id` is client-supplied at creation (it doubles as the payment
`reference_id`, e.g. "pack-750"); it is immutable after creation, so
`CreditPackUpdate` only exposes the fields an admin can actually change:
label, credits, bonus, price, and active status.
"""
from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class CreditPackCreate(BaseModel):
    """Request body for POST /admin/credit-packs (ADMIN only)."""

    id: str = Field(min_length=1)
    label: str = Field(min_length=1)
    credits: int = Field(ge=1)
    bonus: int = Field(ge=0, default=0)
    price_in_rupees: int = Field(ge=0)
    active: bool = True


class CreditPackUpdate(BaseModel):
    """Request body for PATCH /admin/credit-packs/{id} (ADMIN only)."""

    label: Optional[str] = Field(default=None, min_length=1)
    credits: Optional[int] = Field(default=None, ge=1)
    bonus: Optional[int] = Field(default=None, ge=0)
    price_in_rupees: Optional[int] = Field(default=None, ge=0)
    active: Optional[bool] = None


class CreditPackResponse(BaseModel):
    """Response shape for the credit-pack endpoints."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    label: str
    credits: int
    bonus: int
    price_in_rupees: int
    active: bool
    created_at: datetime
    updated_at: datetime
