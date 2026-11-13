"""
Pydantic schemas for the Yearly Report (POST /yearly-report).

The report is cast from a saved kundli's deterministic yearly facts
(Vimshottari dasha windows, slow-planet ingresses, Sade Sati phases,
Chara Dasha, Jaimini gochar segments, rules-engine matches) plus an AI
narrative layered on top.

Degraded contract: when the AI provider is unavailable or returns nothing
usable, the endpoint still returns HTTP 200 with ``degraded=True`` — the
deterministic facts and highlight cards are present, but every
``body``/``section``/``synthesis`` field is empty/null and the quota
charge has been refunded. ``degraded=True`` is therefore never a raw
failure: the caller always has the facts to render.
"""
from __future__ import annotations

from typing import List, Literal, Optional

from pydantic import BaseModel, Field


class YearlyReportRequest(BaseModel):
    """Request body for POST /yearly-report."""

    kundli_id: str = Field(..., min_length=1)
    # Calendar year the report is cast for; validated against the kundli's
    # birth year and the current year + 5 in the router (422 before quota).
    year: int
    # True = skip the free stored-report lookup and regenerate (the UI's
    # "Regenerate" button); the fresh report overwrites the stored one.
    regenerate: bool = False


class ReportIdentity(BaseModel):
    """The chart-identity block rendered at the top of every report."""

    rashi: str                     # natal Moon sign
    nakshatra: str
    pada: int
    lagna: str
    atmakaraka_planet: str
    atmakaraka_sign: str


class YearlyHighlight(BaseModel):
    """
    One "Year at a Glance" card. ``title``/``when``/``lens``/``tag``/
    ``driver`` are deterministic (built from the yearly facts, never the
    model); ``body`` is the AI's plain-language paragraph for this card —
    ``None`` when the AI narrative is unavailable (degraded).
    """

    id: str                        # stable "h1".."hN"; the AI keys its bodies on it
    title: str
    when: str                      # ISO date "2026-07-14" or range "2026-03-01 → 2026-08-30"
    lens: Literal["parashari", "jaimini", "both"]
    tag: Literal["strong", "moderate", "watchful"]
    driver: str                    # the astrological fact driving the card
    body: Optional[str] = None


class DashaPeriod(BaseModel):
    """One Vimshottari window overlapping the report year (dates clipped
    to the year for display)."""

    level: Literal["maha", "antar", "pratyantar"]
    lord: str
    start: str
    end: str


class TransitEvent(BaseModel):
    """One slow-planet sign ingress inside the report year."""

    planet: Literal["Jupiter", "Saturn", "Rahu", "Ketu"]
    date: str
    from_sign: str
    to_sign: str
    house_from_lagna: int
    house_from_moon: int


class SadeSatiSpan(BaseModel):
    """Sade Sati status at the year's two ends; ``changed`` marks a
    phase transition inside the year."""

    phase_at_start: str
    phase_at_end: str
    changed: bool


class ReportSection(BaseModel):
    """One titled narrative block within a lens (AI-authored)."""

    key: str
    title: str
    body: str


class ParashariLens(BaseModel):
    """The Parashari lens: dasha periods, ingresses, Sade Sati plus the
    AI's narrative sections (empty when degraded)."""

    periods: List[DashaPeriod]
    transits: List[TransitEvent]
    sade_sati: SadeSatiSpan
    sections: List[ReportSection]


class CharaDashaRow(BaseModel):
    """One Chara Dasha window (Mahadasha or Antardasha) overlapping the
    report year."""

    sign: str
    level: Literal["maha", "antar"]
    start: str
    end: str
    house_from_lagna: int


class GocharTrigger(BaseModel):
    """One Jaimini rashi-drishti trigger: a slow planet occupying or
    aspecting (by sign) a karaka's sign or the running Chara Dasha sign,
    during one transit segment of the year."""

    karaka: str                    # abbreviation AK..DK
    planet: Literal["Jupiter", "Saturn", "Rahu", "Ketu"]
    sign: str                      # the transit segment's sign
    starts_on: str                 # segment start date
    ends_on: str                   # segment end date
    relation: Literal["occupies", "aspects"]
    target: Literal["karaka sign", "dasha sign"]
    kind: Literal["success", "friction"]


class JaiminiLens(BaseModel):
    """The Jaimini lens: Chara Dasha windows, gochar triggers plus the
    AI's narrative sections (empty when degraded)."""

    chara_dasha: List[CharaDashaRow]
    gochar: List[GocharTrigger]
    sections: List[ReportSection]


class Synthesis(BaseModel):
    """The fused "why did this happen" narrative bridging both lenses
    (``None`` when degraded)."""

    body: Optional[str] = None


class RuleMatch(BaseModel):
    """One deterministic rules-engine match rendered for the prompt —
    end-user-visible fields only, never ``condition_tree``."""

    name: str
    sentiment: Optional[str] = None
    strength: Optional[int] = None
    summary: Optional[str] = None


class YearlyReportResponse(BaseModel):
    """Response for POST /yearly-report.

    ``degraded=True`` ⇒ facts + highlight cards are present, every
    ``body``/``sections``/``synthesis`` is empty/null, and the quota
    charge has been refunded (mirrors ``JaiminiReadingResponse``).
    """

    year: int
    framing: Literal["past", "current", "future"]
    identity: ReportIdentity
    highlights: List[YearlyHighlight]
    parashari: ParashariLens
    jaimini: JaiminiLens
    rules_matches: List[RuleMatch]
    synthesis: Optional[Synthesis] = None
    degraded: bool
    engine: Literal["premium_thinking", "free_lite"]
    free_questions_remaining: int
    token_balance: int
