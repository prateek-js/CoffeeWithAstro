"""
Pydantic schemas for the Prediction Engine API (POST /prediction).
"""
from __future__ import annotations

from typing import List, Optional

from pydantic import BaseModel, Field

from app.services.transit_forecast import IngressEvent


class PredictionRequest(BaseModel):
    """Request for POST /prediction."""

    kundli_id: str
    category: str = Field(..., min_length=1)
    question: Optional[str] = Field(default=None, max_length=2000)


class PredictionResponse(BaseModel):
    """Response for POST /prediction — real ingresses plus the AI narrative."""

    kundli_id: str
    category: str
    narrative: str
    ingresses: List[IngressEvent]
    highlights: List[str]
    free_questions_remaining: int
    token_balance: int
