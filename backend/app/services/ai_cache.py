"""
AI response cache primitives (docs/ai-response-cache-design.md).

Stores the raw text of an AI answer in Postgres, keyed by a hash of the
request, so repeat requests are served from our own database instead of
paying the provider again. ``ai_provider.generate_text`` is the only
caller; it decides WHEN to read or write (feature enabled, answer usable)
and this module does the keying, storage, expiry and de-duplication of
concurrent identical requests.

Safety posture:
  - Every database operation runs in its OWN short session (never the
    request's), so a cache problem cannot roll back or commit the caller's
    work, and it never raises: errors are logged, counted and treated as a
    miss / skipped store.
  - Only the key hash is stored, never the prompts.
  - Expiry is judged by the database clock (UTC), the same clock that
    stamps the rows.
"""
from __future__ import annotations

import asyncio
import hashlib
import json
import logging
from dataclasses import dataclass
from datetime import timedelta
from threading import Lock
from typing import Any, Awaitable, Callable, Dict, Literal, Optional

from sqlalchemy import Interval, delete, func, literal, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert

from app import database
from app.models.ai_response_cache import AiResponseCache

logger = logging.getLogger(__name__)

# Bump only if the stored response format changes; model/prompt edits
# already change the key by themselves.
CACHE_SCHEMA_VERSION = "1"

# Expired rows deleted per successful write (no cron needed to bound growth).
_PURGE_BATCH = 100

Scope = Literal["shared", "user"]


@dataclass(frozen=True)
class CachePolicy:
    """How one call site uses the cache.

    ``scope="shared"`` is only for prompts that hold no per-user free text
    (identical prompt => identical answer for anyone). ``scope="user"``
    isolates answers per user and is deleted with the account.
    ``is_usable`` lets the caller reject an answer its own parser would
    treat as degraded, so a bad generation is never replayed.
    """

    feature: str
    scope: Scope
    user_id: Optional[str] = None
    is_usable: Optional[Callable[[str], bool]] = None

    def __post_init__(self) -> None:
        if self.scope == "user" and not self.user_id:
            raise ValueError("CachePolicy(scope='user') requires a user_id")
        if self.scope == "shared" and self.user_id:
            raise ValueError("CachePolicy(scope='shared') must not carry a user_id")

    @classmethod
    def shared(
        cls, feature: str, is_usable: Optional[Callable[[str], bool]] = None
    ) -> "CachePolicy":
        return cls(feature=feature, scope="shared", is_usable=is_usable)

    @classmethod
    def for_user(
        cls,
        feature: str,
        user_id: str,
        is_usable: Optional[Callable[[str], bool]] = None,
    ) -> "CachePolicy":
        return cls(feature=feature, scope="user", user_id=user_id, is_usable=is_usable)

    @property
    def scope_key(self) -> str:
        return f"user:{self.user_id}" if self.scope == "user" else "shared"


def requires_json_key(name: str) -> Callable[[str], bool]:
    """``CachePolicy.is_usable`` predicate: the answer is a JSON object whose
    ``name`` entry is a non-empty string."""

    def _usable(raw: str) -> bool:
        try:
            value = json.loads(raw).get(name)
        except (AttributeError, json.JSONDecodeError, ValueError):
            return False
        return isinstance(value, str) and bool(value.strip())

    return _usable


def build_key(
    model: str, system_prompt: str, user_prompt: str, policy: CachePolicy
) -> str:
    """Hex sha256 over an unambiguous encoding of everything that makes two
    requests interchangeable."""
    payload = json.dumps(
        [CACHE_SCHEMA_VERSION, model, policy.scope_key, system_prompt, user_prompt],
        ensure_ascii=False,
        separators=(",", ":"),
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


# ---------------------------------------------------------------------------
# Counters (per process, like the provider failure ledger)
# ---------------------------------------------------------------------------


class _CacheStats:
    def __init__(self) -> None:
        self._lock = Lock()
        self.reset()

    def reset(self) -> None:
        with self._lock:
            self.hits = 0
            self.misses = 0
            self.stores = 0
            self.errors = 0
            self.skipped: Dict[str, int] = {}

    def record(self, name: str) -> None:
        with self._lock:
            setattr(self, name, getattr(self, name) + 1)

    def record_skip(self, reason: str) -> None:
        with self._lock:
            self.skipped[reason] = self.skipped.get(reason, 0) + 1

    def snapshot(self) -> Dict[str, Any]:
        with self._lock:
            return {
                "hits": self.hits,
                "misses": self.misses,
                "stores": self.stores,
                "errors": self.errors,
                "skipped": dict(self.skipped),
            }


cache_stats = _CacheStats()


# ---------------------------------------------------------------------------
# Storage
# ---------------------------------------------------------------------------


def _db_now():
    """Current UTC time as the database sees it (a naive timestamp, which is
    what the Prisma-created TIMESTAMP(3) columns hold)."""
    return func.timezone("UTC", func.now())


def _open_session():
    factory = database.AsyncSessionLocal
    return factory() if factory is not None else None


async def lookup(key: str) -> Optional[str]:
    """The stored answer for ``key`` if present and unexpired, else None.
    Counts the hit on the row. Never raises."""
    session_cm = _open_session()
    if session_cm is None:
        return None
    try:
        async with session_cm as session:
            result = await session.execute(
                update(AiResponseCache)
                .where(AiResponseCache.key == key, AiResponseCache.expires_at > _db_now())
                .values(
                    hit_count=AiResponseCache.hit_count + 1,
                    last_hit_at=_db_now(),
                )
                .returning(AiResponseCache.response)
                .execution_options(synchronize_session=False)
            )
            row = result.first()
            await session.commit()
        return row[0] if row else None
    except Exception:
        cache_stats.record("errors")
        logger.exception("ai_cache: lookup failed — treating as a miss")
        return None


async def store(
    key: str,
    *,
    policy: CachePolicy,
    model: str,
    response: str,
    ttl_seconds: int,
) -> bool:
    """Insert or refresh the answer for ``key``; opportunistically purge a
    small batch of expired rows. Returns True when stored. Never raises."""
    session_cm = _open_session()
    if session_cm is None:
        return False
    try:
        now = _db_now()
        insert_stmt = pg_insert(AiResponseCache).values(
            key=key,
            feature=policy.feature,
            scope=policy.scope,
            user_id=policy.user_id,
            model=model,
            response=response,
            created_at=now,
            expires_at=now + literal(timedelta(seconds=ttl_seconds), Interval),
            hit_count=0,
            last_hit_at=None,
        )
        upsert = insert_stmt.on_conflict_do_update(
            index_elements=[AiResponseCache.key],
            set_={
                "feature": insert_stmt.excluded.feature,
                "scope": insert_stmt.excluded.scope,
                "userId": insert_stmt.excluded.userId,
                "model": insert_stmt.excluded.model,
                "response": insert_stmt.excluded.response,
                "createdAt": insert_stmt.excluded.createdAt,
                "expiresAt": insert_stmt.excluded.expiresAt,
                "hitCount": 0,
                "lastHitAt": None,
            },
        )
        async with session_cm as session:
            await session.execute(upsert)
            await session.execute(
                delete(AiResponseCache)
                .where(
                    AiResponseCache.key.in_(
                        select(AiResponseCache.key)
                        .where(AiResponseCache.expires_at <= _db_now())
                        .limit(_PURGE_BATCH)
                    )
                )
                .execution_options(synchronize_session=False)
            )
            await session.commit()
        return True
    except Exception:
        cache_stats.record("errors")
        logger.exception("ai_cache: store failed — answer served uncached")
        return False


async def invalidate(key: str) -> None:
    """Remove one entry (e.g. a cached answer a caller found unusable)."""
    session_cm = _open_session()
    if session_cm is None:
        return
    try:
        async with session_cm as session:
            await session.execute(
                delete(AiResponseCache)
                .where(AiResponseCache.key == key)
                .execution_options(synchronize_session=False)
            )
            await session.commit()
    except Exception:
        cache_stats.record("errors")
        logger.exception("ai_cache: invalidate failed")


# ---------------------------------------------------------------------------
# Single-flight: concurrent identical requests share one provider call
# ---------------------------------------------------------------------------

_inflight: Dict[str, "asyncio.Future[str]"] = {}


async def run_single_flight(key: str, factory: Callable[[], Awaitable[str]]) -> str:
    """Run ``factory`` once per key at a time within this process; callers
    that arrive while it runs await the same result."""
    existing = _inflight.get(key)
    if existing is not None:
        try:
            return await asyncio.shield(existing)
        except asyncio.CancelledError:
            # The leader was cancelled (not us): do the work ourselves.
            if existing.cancelled():
                return await factory()
            raise

    future: "asyncio.Future[str]" = asyncio.get_running_loop().create_future()
    # Mark any exception as retrieved so an un-awaited leader failure does
    # not log "exception never retrieved".
    future.add_done_callback(lambda f: f.cancelled() or f.exception())
    _inflight[key] = future
    try:
        result = await factory()
    except asyncio.CancelledError:
        future.cancel()
        raise
    except BaseException as exc:
        future.set_exception(exc)
        raise
    else:
        future.set_result(result)
        return result
    finally:
        _inflight.pop(key, None)
