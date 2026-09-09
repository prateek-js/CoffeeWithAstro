"""
Pydantic schemas for the AI Dream Interpreter (TASK-010, Swapna Prasna).

POST /dream/interpret interprets a dream against the Yama of Night it
occurred in — a Prasna reading cast for the dream *moment* (date, time,
place), optionally enriched with the dreamer's natal chart facts when a
kundli_id is supplied.
"""
from __future__ import annotations

from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, Field

# Reference-site context modifiers (vedastro.org/AIDreamInterpreter.html):
# flags that shift how prophetic / how disturbed a dream is read as.
DREAMER_ROLES = ("ordinary", "scholar_priest", "ruler_leader")

DREAMER_ROLE = Literal["ordinary", "scholar_priest", "ruler_leader"]


class DreamInterpretRequest(BaseModel):
    """Request body for POST /dream/interpret."""

    dream_text: str = Field(..., min_length=20)
    dream_datetime: datetime
    location: str = Field(..., min_length=1)
    # Optional kundli enrichment: when given, natal Moon + current dasha
    # are computed (they come free with the chart) and attached to the
    # prompt. Ownership enforced like every other kundli-bound endpoint.
    kundli_id: Optional[str] = None
    daytime_dream: bool = False
    recalled_late: bool = False
    after_nightmare: bool = False
    sick: bool = False
    dreamer_role: DREAMER_ROLE = "ordinary"


class DreamYamaInfo(BaseModel):
    """The Yama of Night context resolved for the dream instant."""

    yama_number: int  # 0 when is_daytime
    yama_name: str
    night_start: datetime
    night_end: datetime
    yama_start: datetime
    yama_end: datetime
    is_daytime: bool
    fallback: bool = False


class DreamInterpretResponse(BaseModel):
    """
    Response for POST /dream/interpret.

    ``interpretation`` is always populated (even under the degraded
    no-API-key fallback) so the response shape holds.
    """

    yama: DreamYamaInfo
    interpretation: str
    omens: List[str] = Field(default_factory=list)
    remedy: Optional[str] = None
    kundli_enriched: bool = False
    free_questions_remaining: int
    token_balance: int
