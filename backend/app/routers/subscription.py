"""
FastAPI route handler for the current user's subscription.

Routes:
  GET /subscription/me — return the authenticated caller's subscription
                          tier, token balance, and free-question usage.
  POST /subscription/purchase-pack — simulated credit-pack purchase:
                          validates the pack id against the
                          admin-configurable `credit_packs` table (Task G)
                          and credits the pack's amount + bonus to
                          `tokenBalance` atomically (row-locked like the
                          quota helper). Kept as the mobile app's instant
                          simulated-buy path; the web app uses the
                          checkout flow (`POST /payments/initiate` +
                          `/checkout/{id}` polling) instead.

Auth dependency (`get_current_user`) is declared before the DB dependency
in the endpoint signature, per the ordering established in Task 11.

A caller with no Subscription row yet (e.g. a race with the Auth.js
`signIn` auto-creation, or a caller that predates this feature) gets a
default FREE/0/0 response rather than a 404 — see
`app.services.subscription_service`'s module docstring for why a missing
row is treated as "not yet upgraded" rather than an error. The purchase
endpoint, by contrast, is strictly fail-closed: a row-less caller cannot
buy (402), mirroring the quota helper's posture.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import UserContext, get_current_user
from app.ai_quota_config import get_free_questions_limit
from app.database import get_db
from app.schemas.subscription import SubscriptionResponse
from app.services import credit_pack_service, subscription_service

router = APIRouter(tags=["subscription"])


class PurchasePackRequest(BaseModel):
    """Request body for POST /subscription/purchase-pack."""

    pack_id: str = Field(..., min_length=1)


class PurchasePackResponse(BaseModel):
    """Response body for POST /subscription/purchase-pack."""

    pack_id: str
    credits_added: int  # pack base + bonus
    new_token_balance: int
    simulated: bool = True


@router.get("/subscription/me", response_model=SubscriptionResponse)
async def get_my_subscription(
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return the authenticated caller's subscription tier and usage."""
    if user.is_admin:
        return SubscriptionResponse(
            tier=subscription_service.PREMIUM_TIER,
            token_balance=999999,
            free_questions_used=0,
            free_questions_limit=get_free_questions_limit(),
        )

    subscription = await subscription_service.get_subscription(db, user.user_id)
    if subscription is None:
        return SubscriptionResponse(
            tier=subscription_service.FREE_TIER,
            token_balance=0,
            free_questions_used=0,
            free_questions_limit=get_free_questions_limit(),
        )

    return SubscriptionResponse(
        tier=subscription.tier,
        token_balance=subscription.token_balance,
        free_questions_used=subscription.free_questions_used,
        free_questions_limit=get_free_questions_limit(),
    )


@router.post("/subscription/purchase-pack", response_model=PurchasePackResponse)
async def purchase_pack(
    request: PurchasePackRequest,
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Simulated credit-pack purchase (Task 42; catalog DB-backed since
    Task G).

    Validates `pack_id` against the admin-configurable `credit_packs`
    table (422 for unknown or deactivated packs), then credits the pack's
    base amount + bonus to the caller's `tokenBalance` atomically: the
    Subscription row is read with SELECT ... FOR UPDATE (the same
    row-lock discipline as the quota helper) so concurrent purchases for
    the same user serialize and cannot lose credits.

    This is a clearly-labeled SIMULATED checkout — no payment provider is
    contacted and no real money moves; real payments are Task 43. The web
    app buys through the checkout flow instead; this endpoint remains the
    mobile app's instant-buy path.
    """
    pack = await credit_pack_service.get_pack_by_id(db, request.pack_id)
    if pack is None:
        raise HTTPException(
            status_code=422,
            detail={
                "error": "unknown_pack",
                "message": f"Unknown credit pack: {request.pack_id!r}.",
            },
        )

    subscription = await subscription_service.get_subscription(
        db, user.user_id, for_update=True
    )
    if subscription is None:
        # Fail closed — same posture as the quota helper: a row-less user
        # (signIn auto-creation failed) cannot buy credits into a
        # non-existent row.
        raise HTTPException(
            status_code=402,
            detail={"error": "subscription_missing"},
        )

    total = credit_pack_service.total_credits(pack)
    subscription.token_balance += total
    await db.commit()

    return PurchasePackResponse(
        pack_id=pack.id,
        credits_added=total,
        new_token_balance=subscription.token_balance,
    )
