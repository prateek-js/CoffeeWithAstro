"""
FastAPI route handlers for admin-configurable discount codes (Task D).

Routes (all ADMIN only — codes are never listable/creatable by regular
users; they're applied by *code string* at checkout via
`InitiatePaymentRequest.discount_code`, handled in app/routers/payments.py):
  GET   /admin/discount-codes             — list every code.
  POST  /admin/discount-codes             — create a code.
  PATCH /admin/discount-codes/{code_id}   — partial update.

`require_admin` is a local copy of the pattern in app/routers/admin.py /
categories.py / condition_types.py — there is no shared dependency module
in this codebase.
"""
from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import UserContext
from app.database import get_db
from app.schemas.discount_code import (
    DiscountCodeCreate,
    DiscountCodeResponse,
    DiscountCodeUpdate,
)
from app.services import discount_service

router = APIRouter(tags=["discount-codes"])

ADMIN_ROLE = "ADMIN"


from app.services.operator_auth import require_admin


@router.get("/admin/discount-codes", response_model=List[DiscountCodeResponse])
async def list_codes(
    admin: UserContext = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Every discount code. ADMIN only."""
    return await discount_service.list_all_codes(db)


@router.post(
    "/admin/discount-codes",
    response_model=DiscountCodeResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_code(
    data: DiscountCodeCreate,
    admin: UserContext = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Create a new discount code. ADMIN only."""
    return await discount_service.create_code(db, data)


@router.patch("/admin/discount-codes/{code_id}", response_model=DiscountCodeResponse)
async def update_code(
    code_id: str,
    data: DiscountCodeUpdate,
    admin: UserContext = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Partially update a code (max_redemptions/active/expires_at). ADMIN only."""
    discount = await discount_service.get_code_by_id(db, code_id)
    if discount is None:
        raise HTTPException(status_code=404, detail={"error": "discount_code_not_found"})
    return await discount_service.update_code(db, discount, data)
