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
                          `/checkout/{id}` polling) instead. TASK-036:
                          gated behind SIMULATED_PURCHASES_ENABLED —
                          403 by default.
  POST /subscription/purchase-plan — simulated subscription-plan
                          purchase (TASK-029): the same instant-buy
                          convention as purchase-pack, but for the
                          admin-configurable `subscription_plans` table
                          (Task D) instead of credit packs. Validates the
                          plan `slug`, sets `tier = PREMIUM`, credits the
                          plan's included Astro Credits, and extends
                          `expires_at` by `plan.duration_days` (stacking
                          on top of any existing future expiry, so a
                          renewal purchased before the current term ends
                          doesn't lose the remaining days). Same
                          SIMULATED_PURCHASES_ENABLED gate.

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

from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import UserContext, get_current_user
from app.ai_quota_config import get_free_questions_limit
from app.database import get_db
from app.purchase_gate_config import simulated_purchases_enabled
from app.schemas.subscription import SubscriptionResponse
from app.services import credit_pack_service, subscription_plan_service, subscription_service

router = APIRouter(tags=["subscription"])


def _require_simulated_purchases_enabled() -> None:
    """TASK-036 guard shared by both SIMULATED instant-buy endpoints:
    they grant real tier/credits with no payment provider, so they are
    dead unless SIMULATED_PURCHASES_ENABLED opts them back in (the
    checkout flow /payments/initiate is unaffected). Fail-closed: unset
    or misspelled env means blocked. Checked before any lookup so a
    blocked caller learns the endpoint's state without probing it."""
    if not simulated_purchases_enabled():
        raise HTTPException(
            status_code=403,
            detail={
                "error": "simulated_purchases_disabled",
                "message": (
                    "Simulated instant-buy is disabled. Purchases run "
                    "through the checkout flow: POST /payments/initiate "
                    "then poll GET /payments/{id}/status."
                ),
            },
        )


class PurchasePackRequest(BaseModel):
    """Request body for POST /subscription/purchase-pack."""

    pack_id: str = Field(..., min_length=1)


class PurchasePackResponse(BaseModel):
    """Response body for POST /subscription/purchase-pack."""

    pack_id: str
    credits_added: int  # pack base + bonus
    new_token_balance: int
    simulated: bool = True


class PurchasePlanRequest(BaseModel):
    """Request body for POST /subscription/purchase-plan."""

    slug: str = Field(..., min_length=1)


class PurchasePlanResponse(BaseModel):
    """Response body for POST /subscription/purchase-plan."""

    slug: str
    tier: str
    credits_added: int
    new_token_balance: int
    expires_at: Optional[datetime]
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
    mobile app's instant-buy path — but only while SIMULATED_PURCHASES_ENABLED
    opts it in (TASK-036: it is dead by default, since it grants real
    credits for free).
    """
    _require_simulated_purchases_enabled()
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


@router.post("/subscription/purchase-plan", response_model=PurchasePlanResponse)
async def purchase_plan(
    request: PurchasePlanRequest,
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Simulated subscription-plan purchase (TASK-029) — mobile's instant-buy
    counterpart to `purchase_pack`, for plans instead of credit packs.

    Validates `slug` against the admin-configurable `subscription_plans`
    table (422 for unknown or deactivated plans), then, on the same
    row-locked Subscription read as `purchase_pack`: promotes the caller
    to PREMIUM, credits the plan's included Astro Credits
    (`subscription_plan_service.get_plan_credits`), and extends
    `expires_at` by `plan.duration_days` — stacked on top of any existing
    future expiry (rather than reset to `now + duration_days`) so a
    renewal bought before the current term lapses doesn't discard the
    remaining days.

    Clearly-labeled SIMULATED — no payment provider is contacted. The web
    app buys plans through the real checkout flow instead; this endpoint
    is mobile-only, mirroring `purchase_pack`'s existing convention —
    and gated by the same SIMULATED_PURCHASES_ENABLED flag (TASK-036),
    off by default.
    """
    _require_simulated_purchases_enabled()
    plan = await subscription_plan_service.get_plan_by_slug(db, request.slug)
    if plan is None:
        raise HTTPException(
            status_code=422,
            detail={
                "error": "unknown_plan",
                "message": f"Unknown subscription plan: {request.slug!r}.",
            },
        )

    subscription = await subscription_service.get_subscription(
        db, user.user_id, for_update=True
    )
    if subscription is None:
        # Fail closed — same posture as purchase_pack: a row-less user
        # cannot buy into a non-existent row.
        raise HTTPException(
            status_code=402,
            detail={"error": "subscription_missing"},
        )

    credits_added = subscription_plan_service.get_plan_credits(plan)
    subscription.tier = subscription_service.PREMIUM_TIER
    subscription.token_balance += credits_added

    now = datetime.now(timezone.utc)
    base = subscription.expires_at if subscription.expires_at and subscription.expires_at > now else now
    subscription.expires_at = base + timedelta(days=plan.duration_days)

    await db.commit()

    return PurchasePlanResponse(
        slug=plan.slug,
        tier=subscription.tier,
        credits_added=credits_added,
        new_token_balance=subscription.token_balance,
        expires_at=subscription.expires_at,
    )
