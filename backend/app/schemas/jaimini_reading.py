"""
Pydantic schemas for the Jaimini AI life reading (POST /jaimini/reading).

The reading is cast from a saved kundli's Jaimini layer (chara karakas,
rashi drishti, Karakamsa, the running Chara Dasha) plus today's slow-planet
transits, one section per chara karaka.
"""
from __future__ import annotations

from typing import List

from pydantic import BaseModel, Field


class JaiminiReadingRequest(BaseModel):
    """Request body for POST /jaimini/reading."""

    kundli_id: str = Field(..., min_length=1)


class JaiminiReadingSection(BaseModel):
    """One karaka's reading. ``key`` is the karaka abbreviation (AK..DK)."""

    key: str
    title: str
    body: str


class JaiminiReadingCurrentDasha(BaseModel):
    """The Chara Dasha sign the reading was cast against."""

    sign: str
    start_date: str
    end_date: str


class JaiminiReadingResponse(BaseModel):
    """
    Response for POST /jaimini/reading.

    ``degraded`` is true when the AI provider was unavailable or returned
    nothing usable; ``sections`` then holds one explanatory section and the
    quota charge has been refunded.
    """

    sections: List[JaiminiReadingSection]
    degraded: bool
    current_dasha: JaiminiReadingCurrentDasha
    free_questions_remaining: int
    token_balance: int
