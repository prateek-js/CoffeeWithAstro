"""Live database validation for managed administrative operators.

The `users` table is owned by Prisma and intentionally has no SQLAlchemy
mapping. This dependency performs one bound current-row read only for tokens
explicitly marked as ADMIN_OPERATOR. Legacy website/mobile admin tokens keep
their established role-based behavior.
"""

import logging
from collections.abc import AsyncGenerator

from fastapi import Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import ADMIN_ROLE, UserContext, get_current_user
from app.database import get_db


logger = logging.getLogger(__name__)
ADMIN_OPERATOR_KIND = "ADMIN_OPERATOR"
OPERATOR_QUERY = text(
    'SELECT role, "accountKind" AS account_kind, '
    '"operatorCredentialsVersion" AS operator_credentials_version, '
    '"operatorDisabledAt" AS operator_disabled_at, '
    '"disabledAt" AS disabled_at '
    'FROM users WHERE id = :user_id AND "accountKind" = :account_kind'
)


def _invalid_operator() -> HTTPException:
    return HTTPException(status_code=401, detail="Operator credentials invalid")


async def operator_database(
    user: UserContext = Depends(get_current_user),
) -> AsyncGenerator[AsyncSession | None, None]:
    """Open a session only for managed operators, not legacy ADMIN role tokens."""
    if user.role != ADMIN_ROLE or user.account_kind != ADMIN_OPERATOR_KIND:
        yield None
        return
    try:
        async for session in get_db():
            yield session
    except (RuntimeError, SQLAlchemyError):
        logger.error("operator_validation_unavailable", exc_info=False)
        raise HTTPException(
            status_code=503,
            detail="Operator validation unavailable",
        ) from None


async def require_admin(
    user: UserContext = Depends(get_current_user),
    db: AsyncSession | None = Depends(operator_database),
) -> UserContext:
    """Require ADMIN plus current live operator state for managed tokens."""
    if user.role != ADMIN_ROLE:
        raise HTTPException(status_code=403, detail="Admin role required")
    if user.account_kind != ADMIN_OPERATOR_KIND:
        return user
    if type(user.credentials_version) is not int or user.credentials_version < 0:
        raise _invalid_operator()

    if db is None:
        raise HTTPException(status_code=503, detail="Operator validation unavailable")
    try:
        result = await db.execute(
            OPERATOR_QUERY,
            {"user_id": user.user_id, "account_kind": ADMIN_OPERATOR_KIND},
        )
    except SQLAlchemyError:
        logger.error("operator_validation_unavailable", exc_info=False)
        raise HTTPException(
            status_code=503,
            detail="Operator validation unavailable",
        ) from None

    current = result.mappings().first()
    if (
        not current
        or current.get("account_kind") != ADMIN_OPERATOR_KIND
        or current.get("role") != ADMIN_ROLE
        or current.get("operator_disabled_at") is not None
        or current.get("disabled_at") is not None
        or type(current.get("operator_credentials_version")) is not int
        or current.get("operator_credentials_version") != user.credentials_version
    ):
        raise _invalid_operator()
    return user
