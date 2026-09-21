"""
Pydantic response models for the Moon Cycle API (GET /daily-brew/moon-cycle).
"""
from __future__ import annotations

from datetime import datetime
from typing import List

from pydantic import BaseModel


class CurrentMoonPhase(BaseModel):
    phase_name: str
    illumination_percent: float
    age_days: float
    paksha: str
    sign: str
    nakshatra: str
    nakshatra_pada: int


class UpcomingMoonPhase(BaseModel):
    phase_name: str
    exact_timestamp: datetime
    sign: str
    ritual_note: str


class MoonCycleResponse(BaseModel):
    date: datetime
    current_phase: CurrentMoonPhase
    upcoming_phases: List[UpcomingMoonPhase]
