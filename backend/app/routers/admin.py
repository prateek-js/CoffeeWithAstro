"""
FastAPI route handler for admin subscription management (Task 24) and
the AI provider status probe (Gemini key integration, 2026-11-12).

Routes:
  PATCH /admin/users/{user_id}/subscription — set a user's subscription
                                                tier (ADMIN only).
  GET   /admin/ai-status                    — Gemini provider health
                                              snapshot (ADMIN only).

Auth dependency (`get_current_user`) is declared before the DB dependency
in the endpoint signature, per the ordering established in Task 11 (see
the identical `require_admin` rationale in app/routers/categories.py).

There is no backend `User` model — `users` is a table owned by the
Next.js/Prisma side (see frontend/prisma/schema.prisma). `user_id` here is
treated as an opaque foreign key, exactly like
app/models/subscription.py's own `Subscription.user_id` column (a bare
string FK to "users.id", not an ORM relationship) — this endpoint does not
validate the target user exists before writing a Subscription row for
them; the frontend admin page only ever passes ids it already listed via
Prisma.

A caller's Subscription row may not exist yet (see
app/services/subscription_service.py's docstring for why — the row is
normally created by Auth.js's `signIn` event, which could race an admin's
tier change for a brand-new user). This endpoint upserts rather than
requiring a pre-existing row.

The ai-status endpoint deliberately exposes NO key material (only a
boolean) and is NOT part of /health — the public health check must not
reveal provider configuration. Its counters are per-process and reset on
restart (see ai_provider._FailureLedger).
"""
from __future__ import annotations

import uuid
from typing import Any, Dict, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai_quota_config import get_free_questions_limit
from app.auth import UserContext, get_current_user
from app.database import get_db
from app.models.subscription import Subscription
from app.schemas.subscription import SubscriptionResponse
from app.services import subscription_service
from app.services.ai_provider import get_ai_status

router = APIRouter(tags=["admin"])

ADMIN_ROLE = "ADMIN"


class SubscriptionTierUpdate(BaseModel):
    """Request body for PATCH /admin/users/{user_id}/subscription."""

    tier: Literal["FREE", "PREMIUM"]


async def require_admin(
    user: UserContext = Depends(get_current_user),
) -> UserContext:
    """Dependency that rejects non-ADMIN callers with 403."""
    if user.role != ADMIN_ROLE:
        raise HTTPException(status_code=403, detail="Admin role required")
    return user


@router.patch(
    "/admin/users/{user_id}/subscription", response_model=SubscriptionResponse
)
async def update_user_subscription(
    user_id: str,
    data: SubscriptionTierUpdate,
    admin: UserContext = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Set a user's subscription tier. ADMIN only; upserts the row."""
    subscription = await subscription_service.get_subscription(db, user_id)

    if subscription is None:
        # Explicit 0s: mapped_column(default=...) only applies at INSERT,
        # but the response below reads these attributes before a flush.
        subscription = Subscription(
            id=str(uuid.uuid4()),
            user_id=user_id,
            tier=data.tier,
            token_balance=0,
            free_questions_used=0,
        )
        db.add(subscription)
    else:
        subscription.tier = data.tier

    await db.commit()
    await db.refresh(subscription)

    return SubscriptionResponse(
        tier=subscription.tier,
        token_balance=subscription.token_balance,
        free_questions_used=subscription.free_questions_used,
        free_questions_limit=get_free_questions_limit(),
    )


@router.get("/admin/ai-status", response_model=None)
async def get_admin_ai_status(
    admin: UserContext = Depends(require_admin),
) -> Dict[str, Any]:
    """
    Gemini provider health snapshot for operators. ADMIN only.

    Returns whether GEMINI_API_KEY is configured (boolean only — never any
    key material), the configured model ids, and the per-process failure
    ledger (counts by reason, last success, last failure with its reason
    and a truncated detail). A missing key, a revoked key, a retired model
    id and a rate limit report as different reasons, so a silent
    degradation becomes diagnosable from one call.

    Note: counters live in one process's memory; they reset on restart and
    multiple workers each keep their own snapshot (declared in the payload
    as ``per_process: true``).
    """
    return get_ai_status()
