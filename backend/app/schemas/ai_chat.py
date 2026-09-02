"""
Pydantic schemas for the Barista Astro AI chat API (POST /ai/chat).

Task 42: adds the `mode` field — "instant" (default, the direct-Gemini
behavior available to free users after their allowance via purchased
tokens) or "thinking" (premium-only, rules-context-augmented). Responses
carry the mode marker back so clients can render which engine answered.
"""
from __future__ import annotations

from typing import List, Literal, Optional

from pydantic import BaseModel, Field


class ChatHistoryMessage(BaseModel):
    """One prior turn of the conversation."""

    role: str = Field(..., description='"user" or "assistant"')
    content: str


class ChatRequest(BaseModel):
    """Request for POST /ai/chat."""

    kundli_id: str
    message: str = Field(..., min_length=1)
    conversation_history: Optional[List[ChatHistoryMessage]] = None
    mode: Literal["instant", "thinking"] = "instant"


class ChatResponse(BaseModel):
    """Response for POST /ai/chat — reply, mode marker, updated quota state."""

    reply: str
    mode: Literal["instant", "thinking"]
    free_questions_remaining: int
    token_balance: int
