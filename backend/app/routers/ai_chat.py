"""
FastAPI route handler for the Barista Chat endpoint.

Route:
  POST /ai/chat — one turn of the AI Chart Assistant ("Barista Chat") for
  a kundli the caller owns, backed by ai_provider + ai_quota (Task 30).
"""
from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import UserContext, get_current_user
from app.database import get_db
from app.models.kundli import Kundli
from app.schemas.ai_chat import ChatRequest, ChatResponse
from app.services.chat_service import get_barista_reply

logger = logging.getLogger(__name__)

router = APIRouter(tags=["ai-chat"])


@router.post("/ai/chat", response_model=ChatResponse)
async def post_ai_chat(
    request: ChatRequest,
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Serve one Barista Chat turn for ``kundli_id``.

    The kundli must exist (404 otherwise) and belong to the requesting user
    (403 otherwise), following the same ownership-check pattern as
    POST /synastry. Quota is enforced (402 quota_exhausted) before the AI
    call; the response carries the updated quota state.
    """
    result = await db.execute(select(Kundli).where(Kundli.id == request.kundli_id))
    kundli = result.scalar_one_or_none()
    if kundli is None:
        raise HTTPException(
            status_code=404, detail=f"Kundli not found: {request.kundli_id}"
        )
    if kundli.user_id != user.user_id:
        raise HTTPException(
            status_code=403,
            detail=f"Kundli {request.kundli_id} does not belong to the requesting user",
        )

    try:
        result = await get_barista_reply(
            kundli_id=request.kundli_id,
            message=request.message,
            conversation_history=(
                [h.model_dump() for h in request.conversation_history]
                if request.conversation_history
                else None
            ),
            user_id=user.user_id,
            db=db,
        )
    except ValueError as exc:
        msg = str(exc)
        if "not found" in msg.lower():
            raise HTTPException(status_code=404, detail=msg)
        raise HTTPException(status_code=422, detail=msg)

    return ChatResponse(
        reply=result["reply"],
        free_questions_remaining=result["free_questions_remaining"],
        token_balance=result["token_balance"],
    )
