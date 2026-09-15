"""
FastAPI route handlers for the credit-pack catalog (Task G).

Routes:
  GET    /subscription/credit-packs        — public, active packs only,
                                                 no auth (backs the web
                                                 token-purchase modal and
                                                 the mobile pack sheet).
  GET    /admin/credit-packs               — ADMIN only, every pack.
  POST   /admin/credit-packs               — ADMIN only, create a pack.
  PATCH  /admin/credit-packs/{pack_id}     — ADMIN only, partial update.

`require_admin` is a local copy of the pattern in app/routers/admin.py /
subscription_plans.py — there is no shared dependency module in this
codebase.
"""
from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import UserContext, get_current_user
from app.database import get_db
from app.schemas.credit_pack import (
    CreditPackCreate,
    CreditPackResponse,
    CreditPackUpdate,
)
from app.services import credit_pack_service

router = APIRouter(tags=["credit-packs"])

ADMIN_ROLE = "ADMIN"


async def require_admin(
    user: UserContext = Depends(get_current_user),
) -> UserContext:
    """Dependency that rejects non-ADMIN callers with 403."""
    if user.role != ADMIN_ROLE:
        raise HTTPException(status_code=403, detail="Admin role required")
    return user


@router.get(
    "/subscription/credit-packs", response_model=List[CreditPackResponse]
)
async def list_public_packs(db: AsyncSession = Depends(get_db)):
    """Active packs only — no auth, backs the token-purchase surfaces."""
    return await credit_pack_service.list_active_packs(db)


@router.get("/admin/credit-packs", response_model=List[CreditPackResponse])
async def list_admin_packs(
    admin: UserContext = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Every pack, active or not. ADMIN only."""
    return await credit_pack_service.list_all_packs(db)


@router.post(
    "/admin/credit-packs",
    response_model=CreditPackResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_pack(
    data: CreditPackCreate,
    admin: UserContext = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Create a new credit pack. ADMIN only. 409 if the id already exists."""
    existing = await credit_pack_service.get_pack_by_id(db, data.id, only_active=False)
    if existing is not None:
        raise HTTPException(
            status_code=409,
            detail={"error": "pack_id_taken"},
        )
    return await credit_pack_service.create_pack(db, data)


@router.patch("/admin/credit-packs/{pack_id}", response_model=CreditPackResponse)
async def update_pack(
    pack_id: str,
    data: CreditPackUpdate,
    admin: UserContext = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Partially update a pack (label/credits/bonus/price/active). ADMIN only."""
    pack = await credit_pack_service.get_pack_by_id(db, pack_id, only_active=False)
    if pack is None:
        raise HTTPException(status_code=404, detail={"error": "pack_not_found"})
    return await credit_pack_service.update_pack(db, pack, data)
