"""
Pydantic schemas for the Coffee Cup Reader API (POST /coffee-reading).
"""
from __future__ import annotations

from typing import List, Literal

from pydantic import BaseModel, Field


class SymbolReading(BaseModel):
    """One tasseography symbol detected in the cup image."""

    symbol: str
    meaning: str
    zone: Literal["Rim", "Body", "Base"]


class CoffeeReadingResponse(BaseModel):
    """
    Response for POST /coffee-reading — the detected symbols, an overall
    interpretation, and the updated quota state.

    ``symbols`` and ``summary`` are always populated (even in the degraded
    no-API-key case) so the response shape holds under graceful degradation.
    """

    kundli_id: str
    symbols: List[SymbolReading] = Field(default_factory=list)
    summary: str
    free_questions_remaining: int
    token_balance: int
