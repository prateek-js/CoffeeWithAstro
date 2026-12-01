"""
Pydantic request/response models for the chart API.
"""
from __future__ import annotations

import re
from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field, field_validator


# ---------------------------------------------------------------------------
# Request models
# ---------------------------------------------------------------------------

class ChartRequest(BaseModel):
    """Request body for POST /chart."""

    kundli_id: str
    house_system: Literal["P", "W"] = "P"
    transit_date: Optional[str] = None  # ISO date string e.g. "2024-01-15"


class GeocodeRequest(BaseModel):
    """Request body for POST /geocode."""

    place: str


class MomentChartRequest(BaseModel):
    """Request body for POST /chart/moment (stateless Chart Lab chart).

    ``date`` and ``time`` are strings rather than ``datetime.date`` /
    ``datetime.time`` so the 422 detail can name each field's expected
    format; ``time`` accepts both "HH:MM" and "HH:MM:SS". The (naive, civil)
    date + time pair is interpreted in the IANA timezone resolved at the
    given coordinates — exactly like a saved kundli's birth data.
    """

    date: str            # "YYYY-MM-DD"
    time: str            # "HH:MM" or "HH:MM:SS"
    latitude: float = Field(ge=-90, le=90)    # degrees, positive = North
    longitude: float = Field(ge=-180, le=180)  # degrees, positive = East
    house_system: Literal["P", "W"] = "P"

    @field_validator("date")
    @classmethod
    def _validate_date(cls, v: str) -> str:
        # Strict zero-padded YYYY-MM-DD with a real calendar date
        # (strptime alone would also accept "2026-1-5").
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", v) is None:
            raise ValueError(f"Invalid date {v!r}: expected YYYY-MM-DD")
        try:
            datetime.strptime(v, "%Y-%m-%d")
        except ValueError as exc:
            raise ValueError(f"Invalid date {v!r}: expected YYYY-MM-DD ({exc})") from exc
        return v

    @field_validator("time")
    @classmethod
    def _validate_time(cls, v: str) -> str:
        # Strict zero-padded HH:MM[:SS] — matching the date validator's
        # strictness ("9:5" is rejected exactly like "2026-1-5") — with
        # in-range values: strptime alone would accept "9:5" and reject
        # "25:99" only by luck of its own error semantics.
        match = re.fullmatch(r"(\d{2}):(\d{2})(?::(\d{2}))?", v)
        if match is None:
            raise ValueError(
                f"Invalid time {v!r}: expected HH:MM or HH:MM:SS (24-hour)"
            )
        hour, minute, second = (int(g) if g is not None else 0 for g in match.groups())
        if hour > 23 or minute > 59 or second > 59:
            raise ValueError(
                f"Invalid time {v!r}: expected HH:MM or HH:MM:SS (24-hour)"
            )
        return v


# ---------------------------------------------------------------------------
# Response models
# ---------------------------------------------------------------------------

class GeocodeResponse(BaseModel):
    """Response from POST /geocode."""

    lat: float
    lng: float
    display_name: str


class ChartResponse(BaseModel):
    """
    Unified chart response returned by POST /chart and GET /chart/{kundli_id}.

    All fields are serialisable dicts/lists produced by the astro computation
    modules. The exact shapes are documented in the respective module docstrings.
    """

    kundli_id: str
    house_system: str

    # IANA timezone the birth time was interpreted in (e.g. "Asia/Kolkata");
    # None when the timezone lookup failed and LMT fallback was used.
    birth_timezone: Optional[str] = None

    # Natal Lagna + Moon sign (1-12) and degree-in-sign, cached with the chart
    # so the transit snapshot never recomputes them.
    natal_baselines: Optional[Dict[str, Any]] = None

    # Lifetime Sade Sati cycles + Dhaiya windows from the natal Moon sign
    saturn_periods: Optional[Dict[str, Any]] = None

    # Jaimini layer: 7 chara karakas, rashi drishti, karakamsa, Chara Dasha
    jaimini: Optional[Dict[str, Any]] = None

    # Planetary positions (13 bodies: Sun → Ascendant)
    planets: List[Dict[str, Any]]

    # House cusps + Ascendant + MC
    house_cusps: Dict[str, Any]

    # Divisional charts: {"D1": [...], "D9": [...], ...}
    divisional_charts: Dict[str, List[Dict[str, Any]]]

    # Vimshottari Dasha tree to 5 levels
    dashas: Dict[str, Any]

    # KP cusps: list of 12 dicts
    kp_cusps: List[Dict[str, Any]]

    # KP planet sublords: list of 13 dicts
    kp_planet_sublords: List[Dict[str, Any]]

    # KP significators: {house_number: [planet_names]}
    kp_significators: Dict[str, List[str]]

    # Chalit chart: list of 13 dicts
    chalit: List[Dict[str, Any]]

    # Transit planets (present only when transit_date was provided)
    transit_planets: Optional[List[Dict[str, Any]]] = None

    # Warning present when Placidus fell back to Whole Sign at polar latitude
    warning: Optional[str] = None
    actual_house_system: Optional[str] = None
