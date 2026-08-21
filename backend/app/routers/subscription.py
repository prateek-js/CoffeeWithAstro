"""
FastAPI route handler for the current user's subscription.

Routes:
  GET /subscription/me — return the authenticated caller's subscription
                          tier, token balance, and free-question usage.

Auth dependency (`get_current_user`) is declared before the DB dependency
in the endpoint signature, per the ordering established in Task 11.

A caller with no Subscription row yet (e.g. a race with the Auth.js
`signIn` auto-creation, or a caller that predates this feature) gets a
default FREE/0/0 response rather than a 404 — see
`app.services.subscription_service`'s module docstring for why a missing
row is treated as "not yet upgraded" rather than an error.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import UserContext, get_current_user
from app.database import get_db
from app.schemas.subscription import SubscriptionResponse
from app.services import subscription_service

router = APIRouter(tags=["subscription"])


@router.get("/subscription/me", response_model=SubscriptionResponse)
async def get_my_subscription(
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return the authenticated caller's subscription tier and usage."""
    subscription = await subscription_service.get_subscription(db, user.user_id)
    if subscription is None:
        return SubscriptionResponse(
            tier=subscription_service.FREE_TIER,
            token_balance=0,
            free_questions_used=0,
        )

    return SubscriptionResponse(
        tier=subscription.tier,
        token_balance=subscription.token_balance,
        free_questions_used=subscription.free_questions_used,
    )
