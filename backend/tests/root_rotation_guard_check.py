"""Live root-token revocation check invoked by the opt-in Node PostgreSQL harness.

Tokens are read only from stdin, never from argv, files, or output. Only bounded
outcome strings are returned. This is not collected as a pytest test module.
"""

import asyncio
import json
import os
import sys

from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.auth import get_current_user
from app.services.operator_auth import require_admin


async def main() -> None:
    test_url = os.environ.get("TEST_OPERATOR_DATABASE_URL", "")
    if not test_url.startswith(
        "postgresql://postgres:postgres@127.0.0.1:55432/cwa_operator_test_"
    ):
        raise AssertionError("Refusing non-disposable operator test database")
    checks = json.load(sys.stdin)
    tokens = checks.get("tokens")
    if not isinstance(tokens, list) or len(tokens) != 2 or not all(
        isinstance(token, str) and token for token in tokens
    ):
        raise AssertionError("Expected exactly two generated test tokens")

    engine = create_async_engine(
        test_url.replace("postgresql://", "postgresql+asyncpg://", 1)
    )
    try:
        sessions = async_sessionmaker(
            engine, class_=AsyncSession, expire_on_commit=False
        )
        outcomes = []
        async with sessions() as session:
            for token in tokens:
                try:
                    user = await get_current_user(
                        credentials=HTTPAuthorizationCredentials(
                            scheme="Bearer", credentials=token
                        )
                    )
                    await require_admin(user, session)
                    outcomes.append("authorized")
                except HTTPException as exc:
                    outcomes.append(str(exc.status_code))
        print(json.dumps({"previous_revision": outcomes[0], "current_revision": outcomes[1]}))
    finally:
        await engine.dispose()


asyncio.run(main())
