"""
Pydantic schemas for the Prediction Engine API (POST /prediction).
"""
from __future__ import annotations

from typing import List, Literal, Optional

from pydantic import BaseModel, Field

from app.services.prediction_service import (
    ENGINE_FREE_LITE,
    ENGINE_PREMIUM_THINKING,
)
from app.services.transit_forecast import IngressEvent


class SadeSatiRemedy(BaseModel):
    """TASK-005 coffee remedy for the active Saturn period."""

    brew_method: str
    bean_origin: str
    mineral_note: str


class SadeSatiAnalysis(BaseModel):
    """TASK-005 Saturn transit weather (Sade Sati / Dhaiya) analysis."""

    status: Literal["sade_sati", "dhaiya", "neutral"]
    phase: str
    house_from_moon: int
    narrative: str
    # TASK-005 extensions:
    phase_key: Optional[str] = None
    phase_number: int = 0
    severity: int = 0
    moon_sign: str = ""
    saturn_sign: str = ""
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    remedy: Optional[SadeSatiRemedy] = None


class PredictionRequest(BaseModel):
    """Request for POST /prediction."""

    kundli_id: str
    category: str = Field(..., min_length=1)
    question: Optional[str] = Field(default=None, max_length=2000)


class PredictionResponse(BaseModel):
    """Response for POST /prediction — real ingresses plus the AI narrative.

    ``engine`` (Task 46) marks which tier/model produced the report:
    "premium_thinking" (PREMIUM tier, thinking model, premium-marked rules)
    or "free_lite" (FREE tier, instant/lite model, free-marked rules).
    """

    kundli_id: str
    category: str
    narrative: str
    ingresses: List[IngressEvent]
    highlights: List[str]
    engine: Literal[ENGINE_PREMIUM_THINKING, ENGINE_FREE_LITE]
    free_questions_remaining: int
    token_balance: int
    sade_sati: Optional[SadeSatiAnalysis] = None
