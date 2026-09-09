"""
Pydantic response model for the Daily Brew API (GET /daily-brew/{kundli_id}).
"""
from __future__ import annotations

from datetime import datetime
from typing import List

from pydantic import BaseModel


class DailyBrewResponse(BaseModel):
    """Response for GET /daily-brew/{kundli_id}."""

    kundli_id: str
    generated_at: datetime

    sun_sign: str
    roast_archetype: str
    flavor_notes: List[str]

    moon_sign: str
    energy_weather: str

    mahadasha_lord: str
    antardasha_lord: str
    planetary_governor: str

    current_hora_planet: str
    current_hora_start: datetime
    current_hora_end: datetime
    hora_is_day: bool
    hora_fallback: bool

    auspicious_planet: str
    auspicious_window_start: datetime
    auspicious_window_end: datetime
    auspicious_window_is_current: bool


class EnergyBarometers(BaseModel):
    focus: int
    creativity: int
    serenity: int
    vitality: int


class PanchangResponse(BaseModel):
    kundli_id: str
    date: datetime
    tithi: str
    tithi_num: int
    nakshatra: str
    nakshatra_num: int
    yoga: str
    yoga_num: int
    current_hora: str
    hora_start: datetime
    hora_end: datetime
    energy_barometers: EnergyBarometers
