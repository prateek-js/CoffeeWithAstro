"""
FastAPI route handlers for category management.

Routes:
  GET  /categories — list all categories
  POST /categories — create a new category (ADMIN only)

Categories are the rule grouping tags described in requirements.md #19/#20:
career, marriage, health, finance, children, spirituality, and admin-defined
others. Admin-manageable per requirements.md #10 (context.md decisions).

No dedicated schemas/category.py module exists (not listed among this
task's files to create) — the request/response Pydantic models are small
enough to define locally here, mirroring the SQLAlchemy Category model
(app/models/category.py): id, name, slug, created_at.

Auth dependency (`get_current_user`) is declared before the DB dependency
in every endpoint signature, per the ordering established in Task 11.
"""
from __future__ import annotations

import uuid
from datetime import datetime
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import UserContext, get_current_user
from app.database import get_db
from app.models.category import Category

router = APIRouter(tags=["categories"])

ADMIN_ROLE = "ADMIN"


class CategoryCreate(BaseModel):
    """Request body for POST /categories (ADMIN only)."""

    name: str = Field(min_length=1)
    slug: str = Field(min_length=1)


class CategoryResponse(BaseModel):
    """Response shape for GET/POST /categories."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    slug: str
    created_at: datetime


async def require_admin(
    user: UserContext = Depends(get_current_user),
) -> UserContext:
    """
    Dependency that rejects non-ADMIN callers with 403.

    Declared as a dependency (rather than a manual check inside the handler
    body) so it resolves — and can short-circuit with 403 — before the `db`
    dependency below it in the endpoint signature. See the identical
    rationale in app/routers/condition_types.py::require_admin.
    """
    if user.role != ADMIN_ROLE:
        raise HTTPException(status_code=403, detail="Admin role required")
    return user


@router.get("/categories", response_model=List[CategoryResponse])
async def get_categories(
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return all categories."""
    result = await db.execute(select(Category).order_by(Category.name))
    return list(result.scalars().all())


@router.post(
    "/categories", response_model=CategoryResponse, status_code=status.HTTP_201_CREATED
)
async def post_category(
    data: CategoryCreate,
    user: UserContext = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Create a new category. Restricted to ADMIN role (403 for User)."""
    category = Category(
        id=str(uuid.uuid4()),
        name=data.name,
        slug=data.slug,
    )
    db.add(category)
    await db.commit()
    await db.refresh(category)
    return category
