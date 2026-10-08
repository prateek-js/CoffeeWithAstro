"""
Pydantic models for GET /transit-snapshot/{kundli_id} (decrypted payload shape).
"""
from __future__ import annotations

from typing import Dict, List, Literal, Optional

from pydantic import BaseModel


class SnapshotBaselines(BaseModel):
    lagna_sign_id: int  # 1 = Aries ... 12 = Pisces
    moon_sign_id: int
    lagna_degree: float
    moon_degree: float


class SnapshotDasha(BaseModel):
    maha_lord: Optional[str] = None
    antar_lord: Optional[str] = None


class SnapshotVedha(BaseModel):
    is_blocked: bool
    vedha_house: Optional[int] = None
    blocked_by: List[str]


class SnapshotInterpretation(BaseModel):
    lagna_favorable: bool
    moon_favorable: bool
    conflict: Optional[Literal["bittersweet", "resilience"]] = None


class SnapshotTransit(BaseModel):
    current_sign_id: int
    house_from_lagna: int
    house_from_moon: int
    is_retrograde: bool
    longitude: float
    degree_in_sign: float
    bav_score: Optional[int] = None  # None for Rahu/Ketu (no BAV)
    vedha: SnapshotVedha
    dasha_role: Optional[Literal["maha", "antar"]] = None
    interpretation: SnapshotInterpretation


class TransitSnapshotResponse(BaseModel):
    timestamp: int
    baselines: SnapshotBaselines
    dasha: SnapshotDasha
    transits: Dict[str, SnapshotTransit]
