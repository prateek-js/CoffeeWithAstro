"""
FastAPI route handlers for condition-type management.

Routes:
  GET  /condition-types — list all condition types (incl. admin-defined
                           custom types), sorted by name
  POST /condition-types — create a new condition type (ADMIN only)

Condition types are the extensibility mechanism from requirements.md #21:
admins add new leaf condition type definitions from the control panel; they
are surfaced in the rule builder's condition-type dropdown for all users.

Auth dependency (`get_current_user`) is declared before the DB dependency
in every endpoint signature, per the ordering established in Task 11.
"""
from __future__ import annotations

import uuid
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import UserContext, get_current_user
from app.database import get_db
from app.models.condition_type import ConditionType
from app.schemas.condition_type import ConditionTypeCreate, ConditionTypeResponse

router = APIRouter(tags=["condition-types"])

ADMIN_ROLE = "ADMIN"


async def require_admin(
    user: UserContext = Depends(get_current_user),
) -> UserContext:
    """
    Dependency that rejects non-ADMIN callers with 403.

    Declared as a dependency (rather than a manual check inside the handler
    body) so it resolves — and can short-circuit with 403 — before the `db`
    dependency below it in the endpoint signature. This mirrors the
    auth-before-db ordering fix from Task 11: without it, a non-admin's 403
    could be masked by a 500 from get_db() in any environment where the
    database isn't reachable, since get_db() would otherwise be resolved
    first.
    """
    if user.role != ADMIN_ROLE:
        raise HTTPException(status_code=403, detail="Admin role required")
    return user


@router.get("/condition-types", response_model=List[ConditionTypeResponse])
async def get_condition_types(
    user: UserContext = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return all condition types, including admin-defined custom types, sorted by name."""
    result = await db.execute(select(ConditionType).order_by(ConditionType.name))
    return list(result.scalars().all())


@router.post(
    "/condition-types",
    response_model=ConditionTypeResponse,
    status_code=status.HTTP_201_CREATED,
)
async def post_condition_type(
    data: ConditionTypeCreate,
    user: UserContext = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    """Create a new condition type. Restricted to ADMIN role (403 for User)."""
    condition_type = ConditionType(
        id=str(uuid.uuid4()),
        name=data.name,
        slug=data.slug,
        param_schema=data.param_schema,
        created_by=user.user_id,
    )
    db.add(condition_type)
    await db.commit()
    await db.refresh(condition_type)
    return condition_type
