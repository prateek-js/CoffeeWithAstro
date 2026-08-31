"""
Pydantic schemas for the Barista Chat API (POST /ai/chat).
"""
from __future__ import annotations

from typing import List, Optional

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


class ChatResponse(BaseModel):
    """Response for POST /ai/chat — the reply plus updated quota state."""

    reply: str
    free_questions_remaining: int
    token_balance: int
