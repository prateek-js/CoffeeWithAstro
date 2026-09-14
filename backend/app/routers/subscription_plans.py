"""
FastAPI route handlers for the subscription-plan catalog (Task D).

Routes:
  GET    /subscription/plans                 — public, active plans only,
                                                 no auth (backs the public
                                                 /pricing marketing page).
  GET    /admin/subscription-plans            — ADMIN only, every plan.
  POST   /admin/subscription-plans            — ADMIN only, create a plan.
  PATCH  /admin/subscription-plans/{plan_id}  — ADMIN only, partial update.

`require_admin` is a local copy of the pattern in app/routers/admin.py /
categories.py / condition_types.py — there is no shared dependency module
in this codebase.
"""
from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import UserContext, get_current_user
from app.database import get_db
from app.schemas.subscription_plan import (
    SubscriptionPlanCreate,
    SubscriptionPlanResponse,
    SubscriptionPlanUpdate,
)
from app.services import subscription_plan_service

router = APIRouter(tags=["subscription-plans"])

ADMIN_ROLE = "ADMIN"


async def require_admin(
    user: UserContext = Depends(get_current_user),
) -> UserContext:
    """Dependency that rejects non-ADMIN callers with 403."""
    if user.role != ADMIN_ROLE:
        raise HTTPException(status_code=403, detail="Admin role required")
    return user


@router.get("/subscription/plans", response_model=List[SubscriptionPlanResponse])
async def list_public_plans(db: AsyncSession = Depends(get_db)):
    """Active plans only — no auth, backs the public /pricing page."""
    return await subscription_plan_service.list_active_plans(db)


@router.get(
    "/admin/subscription-plans", response_model=List[SubscriptionPlanResponse]
)
async def list_admin_plans(
    admin: UserContext = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Every plan, active or not. ADMIN only."""
    return await subscription_plan_service.list_all_plans(db)


@router.post(
    "/admin/subscription-plans",
    response_model=SubscriptionPlanResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_plan(
    data: SubscriptionPlanCreate,
    admin: UserContext = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Create a new subscription plan. ADMIN only."""
    return await subscription_plan_service.create_plan(db, data)


@router.patch(
    "/admin/subscription-plans/{plan_id}", response_model=SubscriptionPlanResponse
)
async def update_plan(
    plan_id: str,
    data: SubscriptionPlanUpdate,
    admin: UserContext = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Partially update a plan (name/price/active). ADMIN only."""
    plan = await subscription_plan_service.get_plan_by_id(db, plan_id)
    if plan is None:
        raise HTTPException(status_code=404, detail={"error": "plan_not_found"})
    return await subscription_plan_service.update_plan(db, plan, data)
