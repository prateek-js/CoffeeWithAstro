import importlib
import os
import uuid
from datetime import datetime, timezone
from typing import Any

import pytest
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from unittest.mock import AsyncMock, Mock

from app.auth import UserContext


async def guard(user: UserContext, db: AsyncMock) -> UserContext:
    from app.services.operator_auth import require_admin
    return await require_admin(user, db)


def row(**changes: Any) -> dict[str, Any]:
    current = {
        "role": "ADMIN",
        "account_kind": "ADMIN_OPERATOR",
        "operator_credentials_version": 0,
        "operator_disabled_at": None,
        "disabled_at": None,
    }
    current.update(changes)
    return current


def database(return_row: dict[str, Any] | None = row()) -> AsyncMock:
    db = AsyncMock(spec=AsyncSession)
    result = Mock()
    result.mappings.return_value.first.return_value = return_row
    db.execute.return_value = result
    return db


@pytest.mark.asyncio
async def test_legacy_admin_and_user_roles_preserve_the_existing_boundary():
    db = database()
    legacy = UserContext(user_id="legacy-admin", role="ADMIN")
    assert (await guard(legacy, db)) == legacy
    assert (await guard(legacy, None)) == legacy
    db.execute.assert_not_awaited()
    with pytest.raises(HTTPException) as denied:
        await guard(UserContext(user_id="ordinary-user", role="USER"), db)
    assert denied.value.status_code == 403
    assert denied.value.detail == "Admin role required"
    db.execute.assert_not_awaited()


@pytest.mark.asyncio
async def test_valid_operator_uses_one_bound_current_identity_query():
    db = database()
    user = UserContext(
        user_id="operator-id", role="ADMIN", account_kind="ADMIN_OPERATOR", credentials_version=0
    )
    assert (await guard(user, db)) == user
    statement = db.execute.await_args.args[0]
    sql = str(statement)
    assert "role" in sql
    assert '"accountKind" = :account_kind' in sql
    assert "WHERE id = :user_id" in sql
    assert '"operatorCredentialsVersion"' in sql
    assert '"operatorDisabledAt"' in sql
    assert "operatorPasswordHash" not in sql
    assert "SELECT" in sql
    assert db.execute.await_args.args[1] == {
        "user_id": "operator-id", "account_kind": "ADMIN_OPERATOR"
    }


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "changes",
    [
        {"operator_disabled_at": datetime(2026, 12, 30, tzinfo=timezone.utc)},
        {"disabled_at": datetime(2026, 12, 30, tzinfo=timezone.utc)},
        {"operator_credentials_version": 1},
        {"role": "USER"},
        {"account_kind": "PERSONAL"},
    ],
)
async def test_live_operator_db_rejects_disabled_and_version_mismatch(changes):
    db = database(row(**changes))
    user = UserContext(
        user_id="operator-id", role="ADMIN", account_kind="ADMIN_OPERATOR", credentials_version=0
    )
    with pytest.raises(HTTPException) as denied:
        await guard(user, db)
    assert denied.value.status_code == 401
    assert denied.value.detail == "Operator credentials invalid"


@pytest.mark.asyncio
async def test_missing_operator_or_credentials_version_cannot_authorize():
    missing = database(None)
    user = UserContext(
        user_id="operator-id", role="ADMIN", account_kind="ADMIN_OPERATOR", credentials_version=0
    )
    with pytest.raises(HTTPException):
        await guard(user, missing)
    malformed = UserContext.model_construct(
        user_id="operator-id", role="ADMIN", account_kind="ADMIN_OPERATOR", credentials_version=None
    )
    malformed_db = database()
    with pytest.raises(HTTPException):
        await guard(malformed, malformed_db)
    malformed_db.execute.assert_not_awaited()


@pytest.mark.asyncio
async def test_provider_failure_is_generic_and_fails_closed():
    db = database()
    db.execute.side_effect = SQLAlchemyError("test-only provider failure")
    user = UserContext(
        user_id="operator-id", role="ADMIN", account_kind="ADMIN_OPERATOR", credentials_version=0
    )
    with pytest.raises(HTTPException) as unavailable:
        await guard(user, db)
    assert unavailable.value.status_code == 503
    assert unavailable.value.detail == "Operator validation unavailable"


def test_every_privileged_router_uses_the_shared_live_operator_guard():
    shared = importlib.import_module("app.services.operator_auth").require_admin
    for name in [
        "admin", "condition_types", "discount_codes", "transit_timeline",
        "subscription_plans", "credit_packs", "categories", "three_d_chart",
    ]:
        router = importlib.import_module(f"app.routers.{name}")
        assert router.require_admin is shared, name


@pytest.mark.asyncio
async def test_live_operator_db_disable_and_reenable_require_current_state():
    raw_url = os.environ.get("TEST_OPERATOR_DATABASE_URL")
    if raw_url is None:
        pytest.skip("Set TEST_OPERATOR_DATABASE_URL to the disposable local PostgreSQL operator fixture")
    if not raw_url.startswith("postgresql://postgres:postgres@127.0.0.1:55432/cwa_operator_test_"):
        raise AssertionError("Refusing non-disposable operator test database")
    async_url = raw_url.replace("postgresql://", "postgresql+asyncpg://", 1)
    engine = create_async_engine(async_url)
    sessions = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    user_id = f"task82_py_{uuid.uuid4().hex}"
    async with sessions() as session:
        try:
            await session.execute(
                text(
                    'INSERT INTO users (id, email, role, "accountKind", "operatorLogin", "operatorDisabledAt") '
                    'VALUES (:id, :email, :role, :kind, :login, NULL)'
                ),
                {
                    "id": user_id, "email": f"{user_id}@operators.invalid",
                    "role": "ADMIN", "kind": "ADMIN_OPERATOR", "login": f"{user_id}_login",
                },
            )
            await session.commit()
            context = UserContext(
                user_id=user_id, role="ADMIN", account_kind="ADMIN_OPERATOR", credentials_version=0
            )
            assert (await guard(context, session)).user_id == user_id

            await session.execute(
                text('UPDATE users SET "disabledAt" = CURRENT_TIMESTAMP WHERE id = :id'),
                {"id": user_id},
            )
            await session.commit()
            with pytest.raises(HTTPException) as generally_disabled:
                await guard(context, session)
            assert generally_disabled.value.status_code == 401

            await session.execute(
                text('UPDATE users SET "disabledAt" = NULL WHERE id = :id'),
                {"id": user_id},
            )
            await session.commit()
            assert (await guard(context, session)).user_id == user_id

            await session.execute(
                text(
                    'UPDATE users SET "operatorDisabledAt" = CURRENT_TIMESTAMP, '
                    '"operatorCredentialsVersion" = "operatorCredentialsVersion" + 1 WHERE id = :id'
                ),
                {"id": user_id},
            )
            await session.commit()
            current = UserContext(
                user_id=user_id, role="ADMIN", account_kind="ADMIN_OPERATOR", credentials_version=1
            )
            with pytest.raises(HTTPException) as disabled:
                await guard(current, session)
            assert disabled.value.status_code == 401

            await session.execute(
                text('UPDATE users SET "operatorDisabledAt" = NULL WHERE id = :id'),
                {"id": user_id},
            )
            await session.commit()
            with pytest.raises(HTTPException):
                await guard(context, session)
            assert (await guard(current, session)).user_id == user_id

            await session.execute(
                text('UPDATE users SET role = :role WHERE id = :id'),
                {"id": user_id, "role": "USER"},
            )
            await session.commit()
            with pytest.raises(HTTPException):
                await guard(current, session)
        finally:
            await session.rollback()
            await session.execute(text("DELETE FROM users WHERE id = :id"), {"id": user_id})
            await session.commit()
    await engine.dispose()
