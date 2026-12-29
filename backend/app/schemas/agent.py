"""
Pydantic schemas for the public agent API (/agent/v1/*, TASK-053 Phase 3).

Deliberately separate from app.schemas.ai_chat: the agent surface is an
external contract consumed by third-party agents (Claude Desktop, ChatGPT,
MCP clients), so it carries its own stable field set and error shapes.
Response payloads are plain data only — no instructions or markdown
directives embedded — because model output passes through external agent
interpretation (prompt-injection discipline, TASK-053 risks).
"""
from __future__ import annotations

from typing import List, Literal, Optional

from pydantic import BaseModel, Field

from app.schemas.ai_chat import Persona

# Stable machine-readable error codes carried in HTTP error `detail`s:
#   quota_exhausted   402 — the user's free allowance + token balance are spent
#   premium_required  403 — kundli-scoped chat for a non-PREMIUM user
#   cap_reached       429 — the grant's daily credit cap is exhausted
#   rate_limited      429 — too many /agent/v1 requests in the window
# (The app-side "thinking_upgrade_required" cannot occur here: the agent
# chat endpoint accepts instant mode only and rejects "thinking" itself.)


class AgentChatHistoryMessage(BaseModel):
    """One prior turn of the conversation."""

    role: str = Field(..., description='"user" or "assistant"')
    content: str


class AgentChatRequest(BaseModel):
    """Request for POST /agent/v1/chat."""

    message: str = Field(..., min_length=1)
    kundli_id: Optional[str] = None
    conversation_history: Optional[List[AgentChatHistoryMessage]] = None
    persona: Persona = "holistic"
    # Accept the field for shape compatibility with the app's chat API, but
    # the agent surface serves instant mode only — "thinking" is rejected
    # with a clear error before anything is charged.
    mode: Literal["instant", "thinking"] = "instant"


class AgentDailyCap(BaseModel):
    """The grant's daily credit cap state (UTC day)."""

    cap: int
    used: int
    remaining: int
    # ISO date (UTC) the tally counts against; it resets at 00:00 UTC the
    # next day, i.e. the instant this date rolls over.
    day: str
    resets_at_utc: str


class AgentChatResponse(BaseModel):
    """Response for POST /agent/v1/chat."""

    reply: str
    persona: Persona
    mode: Literal["instant"] = "instant"
    free_questions_remaining: int
    token_balance: int
    daily_cap: AgentDailyCap


class AgentChartSummary(BaseModel):
    """One row of GET /agent/v1/charts — no more than the app's list shows."""

    id: str
    name: str
    birth_date: str
    birth_place: str
    chart_ref: Optional[str] = None
