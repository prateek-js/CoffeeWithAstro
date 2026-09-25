"""
FastAPI route handler for the Barista Astro AI chat endpoint.

Route:
  POST /ai/chat — one turn of the AI Chart Assistant ("Barista Astro AI",
  Task 42's rebrand of Barista Chat), backed by ai_provider + ai_quota
  (Task 30/42). Supports Instant (default) and Thinking (premium-only)
  modes.

  TASK-023: ``kundli_id`` is optional. When present, the chat is scoped to
  that kundli (the caller must own it) and is hard premium-only regardless
  of mode. When omitted, it's the generic Assistant chat — no ownership
  check, no premium gate, available to FREE users under the shared
  free-question quota.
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
from app.services import subscription_service
from app.services.chat_service import (
    PremiumRequiredError,
    ThinkingUpgradeRequiredError,
    get_barista_reply,
)

logger = logging.getLogger(__name__)

router = APIRouter(tags=["ai-chat"])


@router.post("/ai/chat", response_model=ChatResponse)
async def post_ai_chat(
    request: ChatRequest,
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Serve one Barista Astro AI turn — scoped to ``kundli_id`` if provided,
    or the generic Assistant chat otherwise (TASK-023).

    When ``kundli_id`` is set: the kundli must exist (404 otherwise) and
    belong to the requesting user (403 otherwise), following the same
    ownership-check pattern as POST /synastry — and the chat is hard
    premium-only, gated inside get_barista_reply regardless of mode or
    token balance ({"error": "premium_required"} for non-PREMIUM callers).
    When omitted, no ownership check or premium gate applies.

    Quota is enforced (402 quota_exhausted) before the AI call; the
    response carries the updated quota state plus the mode marker
    (Task 42: "instant" | "thinking").

    Thinking mode is premium-only regardless of token balance (Amendment 7
    requirement 2): a FREE-tier user requesting it gets 403 with
    {"error": "thinking_upgrade_required"} — the clear up-sell signal.
    """
    if request.kundli_id is not None:
        result = await db.execute(select(Kundli).where(Kundli.id == request.kundli_id))
        kundli = result.scalar_one_or_none()
        if kundli is None:
            raise HTTPException(
                status_code=404, detail=f"Kundli not found: {request.kundli_id}"
            )
        if kundli.user_id != user.user_id and not user.is_admin:
            raise HTTPException(
                status_code=403,
                detail=f"Kundli {request.kundli_id} does not belong to the requesting user",
            )

    tier = (
        subscription_service.PREMIUM_TIER
        if user.is_admin
        else await subscription_service.get_subscription_tier(db, user.user_id)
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
            mode=request.mode,
            tier=tier,
            persona=request.persona,
            is_admin=user.is_admin,
        )
    except ThinkingUpgradeRequiredError:
        raise HTTPException(
            status_code=403,
            detail={
                "error": "thinking_upgrade_required",
                "message": (
                    "Thinking mode is a premium feature. Upgrade to PREMIUM "
                    "to use Thinking — even Instant credits you already "
                    "hold do not unlock it."
                ),
            },
        )
    except PremiumRequiredError:
        raise HTTPException(
            status_code=403,
            detail={
                "error": "premium_required",
                "message": (
                    "Chatting about a specific saved birth chart is a "
                    "premium feature. Upgrade to PREMIUM, or try the "
                    "general Assistant chat, which is free."
                ),
            },
        )
    except ValueError as exc:
        msg = str(exc)
        if "not found" in msg.lower():
            raise HTTPException(status_code=404, detail=msg)
        raise HTTPException(status_code=422, detail=msg)

    return ChatResponse(
        reply=result["reply"],
        mode=result["mode"],
        persona=result["persona"],
        free_questions_remaining=result["free_questions_remaining"],
        token_balance=result["token_balance"],
    )
