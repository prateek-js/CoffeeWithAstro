'''PostgreSQL-backed controls for anonymous place search and overhead calls.

The database clock owns bucket and cache times. Provider reservations and
quota increments are single atomic statements, so independent backend
instances share the same gate. Query/client identities are SHA-256 hashes;
raw queries and IP addresses are never stored by identity fields or logged.
'''
from __future__ import annotations

import hashlib
import ipaddress
import json
import math
import unicodedata
from typing import Literal

from fastapi import Request
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings

_PUBLIC_QUOTA_LIMITS = {"places": 20, "overhead": 180}
_CLIENT_HASH_PREFIX = "public-sky-client-v1:"


class PublicSkyRateLimited(Exception):
    def __init__(self, retry_after_seconds: int):
        self.retry_after_seconds = retry_after_seconds
        super().__init__("Public sky request limit reached; retry later.")


class PublicSkyBusy(Exception):
    def __init__(self, retry_after_seconds: int):
        self.retry_after_seconds = retry_after_seconds
        super().__init__("Public place provider is busy; retry later.")


class PublicSkyStorageUnavailable(Exception):
    """Safe internal signal for concrete database/session operation failures."""

    def __init__(self):
        super().__init__("Public sky storage is temporarily unavailable.")


async def _storage_call(operation, /, *args, **kwargs):
    try:
        return await operation(*args, **kwargs)
    except (SQLAlchemyError, OSError):
        raise PublicSkyStorageUnavailable() from None


def normalize_place_query(query: str) -> str:
    '''Normalize without retaining the caller's original search text.'''
    if not isinstance(query, str):
        raise ValueError("Place query must be text.")
    try:
        normalized = " ".join(unicodedata.normalize("NFKC", query).split()).casefold()
        normalized.encode("utf-8")
    except UnicodeError:
        raise ValueError("Place query must contain valid Unicode.") from None
    if not 2 <= len(normalized) <= 120:
        raise ValueError("Place query must contain 2 to 120 normalized characters.")
    return normalized


def place_query_hash(normalized_query: str) -> str:
    try:
        encoded_query = normalized_query.encode("utf-8")
    except UnicodeError:
        raise ValueError("Place query must contain valid Unicode.") from None
    return hashlib.sha256(encoded_query).hexdigest()


def _canonical_hash(normalized_query: str) -> str:
    canonical = normalize_place_query(normalized_query)
    if canonical != normalized_query:
        raise ValueError("Place cache identity must use a canonical query.")
    return place_query_hash(canonical)


def _client_hash(request: Request):
    direct = request.client.host if request.client is not None else None
    candidate = direct
    hops = settings.PUBLIC_SKY_TRUSTED_PROXY_HOPS
    if hops:
        forwarded = request.headers.get("x-forwarded-for")
        if forwarded is not None:
            entries = [entry.strip() for entry in forwarded.split(",")]
            try:
                parsed = [str(ipaddress.ip_address(entry)) for entry in entries]
            except ValueError:
                parsed = []
            if len(parsed) >= hops:
                candidate = parsed[-hops]
    try:
        identity = str(ipaddress.ip_address(candidate)) if candidate else "unknown"
    except ValueError:
        identity = "unknown"
    return hashlib.sha256(
        (_CLIENT_HASH_PREFIX + identity).encode("ascii")
    ).hexdigest()


_QUOTA_SQL = text(
    '''
    WITH bucket AS (
        SELECT to_timestamp(
            floor(extract(epoch FROM statement_timestamp()) / 600) * 600
        ) AS "windowStart"
    ), expired AS (
        DELETE FROM "sky_public_usage"
        WHERE "expiresAt" <= statement_timestamp()
    ), admitted AS (
        INSERT INTO "sky_public_usage"
            ("key", kind, "windowStart", "requestCount", "expiresAt")
        SELECT :key, :kind, bucket."windowStart", 1,
               bucket."windowStart" + interval '1500 seconds'
        FROM bucket
        ON CONFLICT ("key", kind, "windowStart") DO UPDATE
        SET "requestCount" = "sky_public_usage"."requestCount" + 1,
            "expiresAt" = EXCLUDED."expiresAt"
        WHERE "sky_public_usage"."requestCount" < :limit
        RETURNING "requestCount"
    )
    SELECT (SELECT "requestCount" FROM admitted) AS request_count,
           GREATEST(1, CEIL(extract(epoch FROM (
               bucket."windowStart" + interval '600 seconds'
               - statement_timestamp()
           )))) AS retry_after
    FROM bucket
    '''
)


async def consume_public_sky_quota(
    db: AsyncSession, request: Request, kind: Literal["places", "overhead"]
) -> None:
    '''Atomically consume one fixed-window slot or expose only retry seconds.'''
    result = await _storage_call(db.execute,
        _QUOTA_SQL,
        {
            "key": _client_hash(request),
            "kind": kind,
            "limit": _PUBLIC_QUOTA_LIMITS[kind],
        },
    )
    row = result.mappings().first()
    if row is not None and row.get("request_count") is not None:
        await _storage_call(db.commit)
        return
    await _storage_call(db.rollback)
    retry = row.get("retry_after") if row is not None else 600
    try:
        seconds = max(1, min(600, math.ceil(float(retry))))
    except (TypeError, ValueError, OverflowError):
        seconds = 600
    raise PublicSkyRateLimited(seconds)


_PROVIDER_SQL = text(
    '''
    WITH reservation AS (
        UPDATE "sky_place_provider_state"
        SET "nextAllowedAt" = GREATEST(statement_timestamp(), "nextAllowedAt")
            + interval '1.1 seconds'
        WHERE id = 1
          AND "nextAllowedAt" <= statement_timestamp() + interval '2 seconds'
        RETURNING GREATEST(0, extract(epoch FROM (
            "nextAllowedAt" - interval '1.1 seconds' - statement_timestamp()
        ))) AS wait_seconds,
            "nextAllowedAt" - interval '1.1 seconds' AS reserved_at
    ), current_state AS (
        SELECT CEIL(GREATEST(0, extract(epoch FROM (
            "nextAllowedAt" - statement_timestamp()
        )))) AS retry_after
        FROM "sky_place_provider_state" WHERE id = 1
    )
    SELECT (SELECT wait_seconds FROM reservation) AS wait_seconds,
           (SELECT retry_after FROM current_state) AS retry_after,
           (SELECT reserved_at FROM reservation) AS reserved_at
    '''
)


async def reserve_place_provider_slot(db: AsyncSession) -> int:
    '''Reserve one shared provider slot; never create an unbounded wait queue.'''
    row = (await _storage_call(db.execute, _PROVIDER_SQL)).mappings().first()
    wait = row.get("wait_seconds") if row is not None else None
    if wait is not None:
        await _storage_call(db.commit)
        try:
            return max(0, min(2, math.ceil(float(wait))))
        except (TypeError, ValueError, OverflowError):
            return 2
    await _storage_call(db.rollback)
    retry = row.get("retry_after") if row is not None else 2
    try:
        seconds = max(1, min(2, math.ceil(float(retry))))
    except (TypeError, ValueError, OverflowError):
        seconds = 2
    raise PublicSkyBusy(seconds)


def _valid_results_shape(value: object) -> bool:
    return isinstance(value, list) and all(isinstance(item, dict) for item in value)


async def read_place_cache(
    db: AsyncSession, normalized_query: str
) -> list[dict[str, object]] | None:
    result = await _storage_call(db.execute,
        text(
            'SELECT results FROM "sky_place_cache" '
            'WHERE "queryHash" = :query_hash '
            'AND "expiresAt" > statement_timestamp() '
        ),
        {"query_hash": _canonical_hash(normalized_query)},
    )
    row = result.mappings().first()
    if row is None:
        return None
    stored = row.get("results")
    if isinstance(stored, str):
        try:
            stored = json.loads(stored)
        except (TypeError, ValueError):
            return None
    return stored if _valid_results_shape(stored) else None


async def write_place_cache(
    db: AsyncSession,
    normalized_query: str,
    candidates: list[dict[str, object]],
) -> None:
    if not _valid_results_shape(candidates):
        raise ValueError("Place cache results must be a list of objects.")
    try:
        payload = json.dumps(candidates, ensure_ascii=False, allow_nan=False)
    except (TypeError, ValueError) as exc:
        raise ValueError("Place cache results must be finite JSON objects.") from exc
    await _storage_call(db.execute,
        text(
            '''
            INSERT INTO "sky_place_cache"
                ("queryHash", results, "createdAt", "expiresAt")
            VALUES (
                :query_hash, CAST(:results AS JSONB),
                statement_timestamp(),
                statement_timestamp() + interval '24 hours'
            )
            ON CONFLICT ("queryHash") DO UPDATE SET
                results = EXCLUDED.results,
                "createdAt" = EXCLUDED."createdAt",
                "expiresAt" = EXCLUDED."expiresAt"
            '''
        ),
        {"query_hash": _canonical_hash(normalized_query), "results": payload},
    )
    await _storage_call(db.execute,
        text(
            'DELETE FROM "sky_place_cache" '
            'WHERE "expiresAt" <= statement_timestamp() '
        )
    )
    await _storage_call(db.commit)
