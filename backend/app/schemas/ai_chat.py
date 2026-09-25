"""
Pydantic schemas for the Barista Astro AI chat API (POST /ai/chat).

Task 42: adds the `mode` field — "instant" (default, the direct-Gemini
behavior available to free users after their allowance via purchased
tokens) or "thinking" (premium-only, rules-context-augmented). Responses
carry the mode marker back so clients can render which engine answered.

TASK-007: adds the independent `persona` axis — "holistic" (default),
"vedic_kundli", or "coffee_alchemy". Persona changes the system-prompt
framing (tone/focus); mode changes reasoning depth. Both apply
simultaneously and are echoed back.

TASK-023: `kundli_id` is now optional. Set it for the birth-chart-scoped
Barista chat (hard premium-only). Omit it for the generic Assistant chat,
which has no chart and stays available to FREE users under the shared
free-question quota.
"""
from __future__ import annotations

from typing import List, Literal, Optional

from pydantic import BaseModel, Field

Persona = Literal["holistic", "vedic_kundli", "coffee_alchemy"]


class ChatHistoryMessage(BaseModel):
    """One prior turn of the conversation."""

    role: str = Field(..., description='"user" or "assistant"')
    content: str


class ChatRequest(BaseModel):
    """Request for POST /ai/chat."""

    kundli_id: Optional[str] = None
    message: str = Field(..., min_length=1)
    conversation_history: Optional[List[ChatHistoryMessage]] = None
    mode: Literal["instant", "thinking"] = "instant"
    persona: Persona = "holistic"


class ChatResponse(BaseModel):
    """Response for POST /ai/chat — reply, mode marker, updated quota state."""

    reply: str
    mode: Literal["instant", "thinking"]
    persona: Persona
    free_questions_remaining: int
    token_balance: int
