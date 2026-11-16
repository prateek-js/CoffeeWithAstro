"""Pydantic request/response models for the consultation-package admin API."""
from __future__ import annotations

from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field, StrictInt, field_validator

_Text = Field(min_length=1)


def _clean_includes(values: Optional[List[str]]) -> Optional[List[str]]:
    if values is None:
        return None
    cleaned = [value.strip() for value in values]
    return [value for value in cleaned if value]


class ConsultationPackageCreate(BaseModel):
    """Request body for POST /admin/consultation-packages (ADMIN only)."""

    model_config = ConfigDict(str_strip_whitespace=True)

    title: str = _Text
    price_inr: StrictInt = Field(ge=0)
    duration: str = _Text
    scope: str = _Text
    summary: str = _Text
    includes: List[str] = Field(default_factory=list)

    _clean_includes = field_validator("includes")(_clean_includes)


class ConsultationPackageUpdate(BaseModel):
    """Request body for PATCH /admin/consultation-packages/{id} (ADMIN only)."""

    model_config = ConfigDict(str_strip_whitespace=True)

    title: Optional[str] = Field(default=None, min_length=1)
    price_inr: Optional[StrictInt] = Field(default=None, ge=0)
    duration: Optional[str] = Field(default=None, min_length=1)
    scope: Optional[str] = Field(default=None, min_length=1)
    summary: Optional[str] = Field(default=None, min_length=1)
    includes: Optional[List[str]] = None

    _clean_includes = field_validator("includes")(_clean_includes)


class ConsultationPackageOrder(BaseModel):
    """Request body for PUT /admin/consultation-packages/order."""

    ids: List[str]


class ConsultationPackageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    price_inr: int
    sort_order: int
    duration: str
    scope: str
    summary: str
    includes: List[str]
    created_at: datetime
    updated_at: datetime
