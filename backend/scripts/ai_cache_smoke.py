#!/usr/bin/env python3
"""
AI cache smoke test — exercises app/services/ai_cache.py against a REAL
Postgres that already has migration 0016_ai_response_cache applied.

The unit tests fake the database; this proves the SQL itself (upsert,
hit counting, expiry on the database clock, purge, delete, and the
users foreign key) works end to end.

Run it against a local or throwaway database, not production. The app
refuses placeholder secrets whenever DATABASE_URL is set, so supply any
non-placeholder values:

    DATABASE_URL=postgresql://user:pass@localhost:5432/db \
    SECRET_KEY=smoke-secret-key-not-for-prod-0123456789 \
    AGENT_TOKEN_SECRET=smoke-agent-secret-not-for-prod-0123456789 \
    CHART_PAYLOAD_KEY=$(python3 -c "import secrets,base64;print(base64.b64encode(secrets.token_bytes(32)).decode())") \
        .venv/bin/python scripts/ai_cache_smoke.py

The table must exist first (prisma migrate deploy, or apply
frontend/prisma/migrations/0016_ai_response_cache/migration.sql, which
needs the users table). Writes only rows whose keys start with "smoke-"
and removes them at the end. Exit code 0 only if every check passes.
Never prints the URL.
"""
from __future__ import annotations

import asyncio
import sys

sys.path.insert(0, str(__import__("pathlib").Path(__file__).resolve().parent.parent))

from sqlalchemy import delete, select  # noqa: E402

from app import database  # noqa: E402
from app.models.ai_response_cache import AiResponseCache  # noqa: E402
from app.services import ai_cache  # noqa: E402
from app.services.ai_cache import CachePolicy  # noqa: E402

_failures = 0


def check(label: str, ok: bool, detail: str = "") -> None:
    global _failures
    if not ok:
        _failures += 1
    print(f"  {'OK  ' if ok else 'FAIL'} {label}{(' — ' + detail) if detail and not ok else ''}")


async def _row(key: str):
    async with database.AsyncSessionLocal() as session:
        return (
            await session.execute(select(AiResponseCache).where(AiResponseCache.key == key))
        ).scalar_one_or_none()


async def main() -> int:
    if database.AsyncSessionLocal is None:
        print("FAIL no_database: DATABASE_URL is not set")
        return 1

    print("ai_cache_smoke — never prints the database URL")
    shared = CachePolicy.shared("smoke")
    key = "smoke-main"

    try:
        check("lookup on an empty key misses", await ai_cache.lookup(key) is None)

        stored = await ai_cache.store(
            key, policy=shared, model="m", response='{"a": 1}', ttl_seconds=60
        )
        check("store succeeds", stored)
        check("lookup returns the stored text", await ai_cache.lookup(key) == '{"a": 1}')
        await ai_cache.lookup(key)
        row = await _row(key)
        check("two hits are counted", row is not None and row.hit_count == 2,
              f"hit_count={getattr(row, 'hit_count', None)}")
        check("last_hit_at is set", row is not None and row.last_hit_at is not None)

        await ai_cache.store(key, policy=shared, model="m", response='{"a": 2}', ttl_seconds=60)
        row = await _row(key)
        check("re-store overwrites the answer and resets hits",
              row is not None and row.response == '{"a": 2}' and row.hit_count == 0)

        expiring = "smoke-expiring"
        await ai_cache.store(expiring, policy=shared, model="m", response="{}", ttl_seconds=1)
        check("fresh short-TTL row is served", await ai_cache.lookup(expiring) == "{}")
        await asyncio.sleep(2.2)
        check("expired row is not served", await ai_cache.lookup(expiring) is None)

        await ai_cache.store("smoke-trigger", policy=shared, model="m", response="{}", ttl_seconds=60)
        check("expired row is purged by the next write", await _row(expiring) is None)

        await ai_cache.invalidate(key)
        check("invalidate removes the row", await _row(key) is None)

        ghost = CachePolicy.for_user("smoke", "smoke-no-such-user")
        ghost_stored = await ai_cache.store(
            "smoke-ghost", policy=ghost, model="m", response="{}", ttl_seconds=60
        )
        check("a user-scoped row for a non-existent user is rejected (FK enforced)",
              ghost_stored is False)
    finally:
        async with database.AsyncSessionLocal() as session:
            await session.execute(
                delete(AiResponseCache).where(AiResponseCache.key.like("smoke-%"))
            )
            await session.commit()

    print("SMOKE OK" if _failures == 0 else f"SMOKE FAILED — {_failures} check(s) failed")
    return 0 if _failures == 0 else 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
