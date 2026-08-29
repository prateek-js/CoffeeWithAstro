"""
Pydantic request/response models for the synastry (Ashta Koota) API.
"""
from __future__ import annotations

from typing import Dict, List

from pydantic import BaseModel, Field


class SynastryRequest(BaseModel):
    """Request body for POST /synastry."""

    kundli_id_a: str = Field(..., description="Kundli ID of the first (boy) partner")
    kundli_id_b: str = Field(..., description="Kundli ID of the second (girl) partner")


class FactorBreakdown(BaseModel):
    """Score for one Ashta Koota factor."""

    score: float
    max_score: float
    insight: str


class SynastryResponse(BaseModel):
    """Response for POST /synastry."""

    kundli_id_a: str
    kundli_id_b: str
    moon_a: Dict[str, object]
    moon_b: Dict[str, object]
    breakdown: Dict[str, FactorBreakdown]
    total_score: float
    max_score: float
    percentage: float
