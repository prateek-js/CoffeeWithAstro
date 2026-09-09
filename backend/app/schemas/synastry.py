"""
Pydantic request/response models for the synastry (Ashta Koota) API.
"""
from __future__ import annotations

from typing import Dict, List, Optional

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


class DualBlendInfo(BaseModel):
    """TASK-006: the "Dual Blend" coffee synthesis for the pair — partner
    A's solar bean archetype blended with partner B's lunar roast style."""

    bean_archetype: str
    bean_flavor_notes: List[str]
    roast_style: str
    combined_note: str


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
    dual_blend: Optional[DualBlendInfo] = None
