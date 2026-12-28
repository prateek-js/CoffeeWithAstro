"""Public local-sky storage, provider gate and anonymous quota tests.

Normal tests are offline. Real PostgreSQL tests run only when
TEST_PUBLIC_SKY_DATABASE_URL explicitly names a loopback, migrated test DB.
"""
from __future__ import annotations

import asyncio
import hashlib
import ipaddress
import json
import math
import os
from datetime import timedelta
from typing import Any
from unittest.mock import AsyncMock

import asyncpg
import pytest
import pytest_asyncio
from fastapi import Request
from pydantic import ValidationError
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.config import Settings
from app.models.sky_public import SkyPlaceCache, SkyPlaceProviderState, SkyPublicUsage
from app.services.local_sky_places import search_public_places
from app.services.local_sky_public import (
    PublicSkyBusy,
    PublicSkyRateLimited,
    PublicSkyStorageUnavailable,
    consume_public_sky_quota,
    normalize_place_query,
    place_query_hash,
    read_place_cache,
    reserve_place_provider_slot,
    write_place_cache,
)


class _Result:
    def __init__(self, row: dict[str, Any] | None = None):
        self._row = row

    def mappings(self):
        return self

    def first(self):
        return self._row


class _Db:
    def __init__(self, rows: list[dict[str, Any] | None] | None = None):
        self.rows = list(rows or [])
        self.executed: list[tuple[str, dict[str, Any]]] = []
        self.commits = 0
        self.rollbacks = 0

    async def execute(self, statement, params=None):
        self.executed.append((str(statement), dict(params or {})))
        return _Result(self.rows.pop(0) if self.rows else None)

    async def commit(self):
        self.commits += 1

    async def rollback(self):
        self.rollbacks += 1


def _request(
    peer: str | None = "203.0.113.10", forwarded: str | None = None
) -> Request:
    headers = []
    if forwarded is not None:
        headers.append((b"x-forwarded-for", forwarded.encode()))
    return Request(
        {
            "type": "http",
            "method": "POST",
            "path": "/sky/test",
            "headers": headers,
            "client": (peer, 12345) if peer is not None else None,
            "server": ("127.0.0.1", 8000),
            "scheme": "http",
        }
    )


class TestNormalization:
    def test_nfkc_strip_collapse_and_case_fold(self):
        assert normalize_place_query("  ＢEngaluru,   KA  ") == "bengaluru, ka"
        assert normalize_place_query("  BEngaluru,   KA  ") == "bengaluru, ka"

    @pytest.mark.parametrize("query", ["", " ", "x", " x "])
    def test_rejects_less_than_two_normalized_characters(self, query):
        with pytest.raises(ValueError) as exc_info:
            normalize_place_query(query)
        if query.strip():
            assert query not in str(exc_info.value)

    def test_rejects_over_120_normalized_characters(self):
        with pytest.raises(ValueError):
            normalize_place_query("x" * 121)
        assert normalize_place_query("x" * 120) == "x" * 120

    @pytest.mark.parametrize(
        ("query", "accepted"),
        [("a\u0085", False), ("\uFEFFa", True), ("ß" * 120, False)],
    )
    def test_python_whitespace_and_casefold_remain_canonical(self, query, accepted):
        if accepted:
            assert normalize_place_query(query) == query
        else:
            with pytest.raises(ValueError):
                normalize_place_query(query)

    @pytest.mark.parametrize("query", ["\ud800ab", "ab\udc00", "a\ud800\ud800b"])
    def test_rejects_lone_surrogates_as_safe_value_errors(self, query):
        with pytest.raises(ValueError) as exc_info:
            normalize_place_query(query)
        assert query not in str(exc_info.value)
        with pytest.raises(ValueError):
            place_query_hash(query)

    def test_hash_is_lowercase_sha256_and_query_specific(self):
        normalized = "bengaluru, ka"
        assert place_query_hash(normalized) == hashlib.sha256(
            normalized.encode()
        ).hexdigest()
        assert len(place_query_hash(normalized)) == 64
        assert place_query_hash(normalized) != place_query_hash("london, uk")


class TestModelsAndSettings:
    def test_three_prisma_mirror_models_are_registered(self):
        assert SkyPlaceProviderState.__tablename__ == "sky_place_provider_state"
        assert SkyPlaceCache.__tablename__ == "sky_place_cache"
        assert SkyPublicUsage.__tablename__ == "sky_public_usage"
        assert SkyPlaceCache.__table__.c.results.type.__class__.__name__ == "JSONB"
        assert SkyPublicUsage.__table__.c.key.type.length == 64

    def test_proxy_trust_defaults_to_zero_and_is_bounded(self):
        assert Settings.model_fields["PUBLIC_SKY_TRUSTED_PROXY_HOPS"].default == 0
        for valid in (0, 5):
            assert Settings(PUBLIC_SKY_TRUSTED_PROXY_HOPS=valid).PUBLIC_SKY_TRUSTED_PROXY_HOPS == valid
        for invalid in (-1, 6):
            with pytest.raises(ValidationError):
                Settings(PUBLIC_SKY_TRUSTED_PROXY_HOPS=invalid)


class TestClientQuotaIdentity:
    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        "forwarded",
        [None, "198.51.100.99", "not-an-ip", "198.51.100.99, 192.0.2.1"],
    )
    async def test_default_ignores_forwarded_header(
        self, monkeypatch, forwarded
    ):
        from app.config import settings

        monkeypatch.setattr(settings, "PUBLIC_SKY_TRUSTED_PROXY_HOPS", 0)
        db = _Db([{"request_count": 1}])
        await consume_public_sky_quota(db, _request(forwarded=forwarded), "places")
        expected = hashlib.sha256(b"public-sky-client-v1:203.0.113.10").hexdigest()
        assert db.executed[0][1]["key"] == expected
        assert "198.51.100.99" not in json.dumps(db.executed[0][1])

    @pytest.mark.asyncio
    async def test_valid_configured_hop_uses_rightmost_trusted_client(self, monkeypatch):
        from app.config import settings

        monkeypatch.setattr(settings, "PUBLIC_SKY_TRUSTED_PROXY_HOPS", 1)
        db = _Db([{"request_count": 1}])
        await consume_public_sky_quota(
            db,
            _request(forwarded="198.51.100.7, 192.0.2.20"),
            "places",
        )
        expected = hashlib.sha256(b"public-sky-client-v1:192.0.2.20").hexdigest()
        assert db.executed[0][1]["key"] == expected

    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        "forwarded",
        ["not-an-ip", "198.51.100.7, not-an-ip", "", "198.51.100.7:1234"],
    )
    async def test_invalid_forwarded_header_falls_back_to_direct_peer(
        self, monkeypatch, forwarded
    ):
        from app.config import settings

        monkeypatch.setattr(settings, "PUBLIC_SKY_TRUSTED_PROXY_HOPS", 2)
        db = _Db([{"request_count": 1}])
        await consume_public_sky_quota(
            db, _request(forwarded=forwarded), "places"
        )
        expected = hashlib.sha256(b"public-sky-client-v1:203.0.113.10").hexdigest()
        assert db.executed[0][1]["key"] == expected

    @pytest.mark.asyncio
    async def test_missing_or_invalid_peer_uses_one_global_fallback(self):
        first = _Db([{"request_count": 1}])
        second = _Db([{"request_count": 1}])
        await consume_public_sky_quota(first, _request(peer=None), "overhead")
        await consume_public_sky_quota(second, _request(peer="garbage"), "overhead")
        assert first.executed[0][1]["key"] == second.executed[0][1]["key"]
        raw_params = json.dumps([first.executed[0][1], second.executed[0][1]])
        assert "garbage" not in raw_params


class TestQuotas:
    @pytest.mark.asyncio
    @pytest.mark.parametrize("kind,limit", [("places", 20), ("overhead", 180)])
    async def test_atomic_increment_admits_through_exact_limit(self, kind, limit):
        for count in range(1, limit + 1):
            db = _Db([{"request_count": count}])
            await consume_public_sky_quota(db, _request(), kind)
            assert db.executed[0][1]["limit"] == limit
            assert db.commits == 1

    @pytest.mark.asyncio
    async def test_rate_limit_has_boundary_retry_and_safe_message(self):
        db = _Db([{"request_count": None, "retry_after": 37.1}])
        with pytest.raises(PublicSkyRateLimited) as exc_info:
            await consume_public_sky_quota(db, _request(), "places")
        assert exc_info.value.retry_after_seconds == 38
        assert "203.0.113.10" not in str(exc_info.value)
        assert "bengaluru" not in str(exc_info.value)
        assert db.rollbacks == 1

    @pytest.mark.asyncio
    async def test_queries_use_db_time_fixed_ten_minute_buckets_and_short_expiry(self):
        db = _Db([{"request_count": 1}])
        await consume_public_sky_quota(db, _request(), "places")
        sql = db.executed[0][0]
        params = db.executed[0][1]
        assert "statement_timestamp()" in sql
        assert "600" in sql
        assert "1500" in sql  # 600-second bucket plus at most 15-minute retention
        assert "ON CONFLICT" in sql
        assert 'RETURNING "requestCount"' in sql
        assert 'DELETE FROM "sky_public_usage"' in sql
        assert params["kind"] == "places"

    @pytest.mark.asyncio
    async def test_kind_is_part_of_the_atomic_bucket_identity(self):
        places = _Db([{"request_count": 20}])
        overhead = _Db([{"request_count": 1}])
        await consume_public_sky_quota(places, _request(), "places")
        await consume_public_sky_quota(overhead, _request(), "overhead")
        assert places.executed[0][1]["kind"] == "places"
        assert overhead.executed[0][1]["kind"] == "overhead"
        assert places.executed[0][1]["key"] == overhead.executed[0][1]["key"]


class TestProviderGate:
    @pytest.mark.asyncio
    async def test_atomic_reservation_uses_statement_time_1_1_seconds_and_two_second_bound(self):
        db = _Db([{"wait_seconds": 1.1, "retry_after": None}])
        assert await reserve_place_provider_slot(db) == 2
        sql = db.executed[0][0]
        assert "GREATEST" in sql
        assert "statement_timestamp()" in sql
        assert "1.1 seconds" in sql
        assert "2 seconds" in sql
        assert "UPDATE" in sql and "RETURNING" in sql
        assert db.commits == 1

    @pytest.mark.asyncio
    @pytest.mark.parametrize("wait_seconds,expected", [(0, 0), (0.01, 1), (1.1, 2), (2, 2)])
    async def test_wait_is_integer_bounded_zero_to_two(self, wait_seconds, expected):
        db = _Db([{"wait_seconds": wait_seconds, "retry_after": None}])
        assert await reserve_place_provider_slot(db) == expected

    @pytest.mark.asyncio
    async def test_far_future_reservation_fails_fast_without_commit(self):
        db = _Db([{"wait_seconds": None, "retry_after": 2.01}])
        with pytest.raises(PublicSkyBusy) as exc_info:
            await reserve_place_provider_slot(db)
        assert exc_info.value.retry_after_seconds == 2
        assert db.commits == 0
        assert db.rollbacks == 1

    @pytest.mark.asyncio
    async def test_uncached_database_read_failure_never_reaches_provider(self, monkeypatch):
        import app.services.local_sky_places as place_service

        db = _Db()
        db.execute = AsyncMock(side_effect=SQLAlchemyError("private database detail"))
        provider = AsyncMock()
        monkeypatch.setattr(place_service, "_nominatim_search", provider)
        with pytest.raises(PublicSkyStorageUnavailable):
            await search_public_places(db, "valid place")
        provider.assert_not_awaited()


class TestPlaceCache:
    @pytest.mark.asyncio
    async def test_read_returns_only_list_of_object_results_and_hashes_identity(self):
        candidates = [{"label": "Example", "lat": 1.0}]
        db = _Db([{"results": candidates}])
        assert await read_place_cache(db, "bengaluru, ka") == candidates
        sql, params = db.executed[0]
        assert "statement_timestamp()" in sql
        assert "expiresAt" in sql
        assert params["query_hash"] == place_query_hash("bengaluru, ka")
        assert "bengaluru" not in json.dumps(params)

    @pytest.mark.asyncio
    @pytest.mark.parametrize("stored", [None, {}, [1], ["raw"], [{"ok": 1}, 2]])
    async def test_read_rejects_invalid_shape(self, stored):
        row = None if stored is None else {"results": stored}
        assert await read_place_cache(_Db([row]), "valid place") is None

    @pytest.mark.asyncio
    async def test_expired_read_miss_is_none(self):
        assert await read_place_cache(_Db([None]), "valid place") is None

    @pytest.mark.asyncio
    async def test_write_upserts_by_hash_with_db_time_24_hour_ttl_and_purges(self):
        db = _Db()
        candidates = [{"label": "Example", "lat": 1.0}]
        await write_place_cache(db, "bengaluru, ka", candidates)
        assert len(db.executed) == 2
        upsert_sql, params = db.executed[0]
        purge_sql, _ = db.executed[1]
        assert "ON CONFLICT" in upsert_sql
        assert "statement_timestamp()" in upsert_sql
        assert "24 hours" in upsert_sql
        assert 'DELETE FROM "sky_place_cache"' in purge_sql
        assert params["query_hash"] == place_query_hash("bengaluru, ka")
        assert "bengaluru" not in json.dumps(params)
        assert db.commits == 1

    @pytest.mark.asyncio
    async def test_write_rejects_noncanonical_query_and_invalid_candidates(self):
        with pytest.raises(ValueError):
            await write_place_cache(_Db(), "Bengaluru", [])
        with pytest.raises(ValueError):
            await write_place_cache(_Db(), "valid place", ["not-an-object"])


class TestStorageFailures:
    @staticmethod
    def _assert_typed_and_safe(exc_info, secret):
        assert isinstance(exc_info.value, PublicSkyStorageUnavailable)
        assert secret not in str(exc_info.value)

    @pytest.mark.asyncio
    async def test_quota_execute_failure_is_typed_and_safe(self):
        secret = "private quota database detail"
        db = _Db()
        db.execute = AsyncMock(side_effect=SQLAlchemyError(secret))
        with pytest.raises(Exception) as exc_info:
            await consume_public_sky_quota(db, _request(), "places")
        self._assert_typed_and_safe(exc_info, secret)
        assert db.commits == 0

    @pytest.mark.asyncio
    async def test_provider_gate_execute_failure_is_typed_and_safe(self):
        secret = "private provider gate detail"
        db = _Db()
        db.execute = AsyncMock(side_effect=SQLAlchemyError(secret))
        with pytest.raises(Exception) as exc_info:
            await reserve_place_provider_slot(db)
        self._assert_typed_and_safe(exc_info, secret)
        assert db.commits == 0

    @pytest.mark.asyncio
    async def test_cache_read_execute_failure_is_typed_and_safe(self):
        secret = "private cache read detail"
        db = _Db()
        db.execute = AsyncMock(side_effect=SQLAlchemyError(secret))
        with pytest.raises(Exception) as exc_info:
            await read_place_cache(db, "bengaluru, ka")
        self._assert_typed_and_safe(exc_info, secret)

    @pytest.mark.asyncio
    async def test_cache_write_execute_failure_is_typed_and_safe(self):
        secret = "private cache write detail"
        db = _Db()
        db.execute = AsyncMock(side_effect=SQLAlchemyError(secret))
        with pytest.raises(Exception) as exc_info:
            await write_place_cache(db, "bengaluru, ka", [])
        self._assert_typed_and_safe(exc_info, secret)
        assert db.commits == 0

    @pytest.mark.asyncio
    @pytest.mark.parametrize("operation", ["quota", "reserve", "write"])
    async def test_commit_failure_is_typed_and_safe(self, operation):
        secret = f"private {operation} commit detail"
        if operation == "quota":
            db = _Db([{"request_count": 1}])
        elif operation == "reserve":
            db = _Db([{"wait_seconds": 0}])
        else:
            db = _Db()
        db.commit = AsyncMock(side_effect=SQLAlchemyError(secret))
        with pytest.raises(Exception) as exc_info:
            if operation == "quota":
                await consume_public_sky_quota(db, _request(), "places")
            elif operation == "reserve":
                await reserve_place_provider_slot(db)
            else:
                await write_place_cache(db, "bengaluru, ka", [])
        self._assert_typed_and_safe(exc_info, secret)

    @pytest.mark.asyncio
    async def test_rate_limit_rollback_failure_is_typed_not_a_quota_response(self):
        secret = "private quota rollback detail"
        db = _Db([{"request_count": None, "retry_after": 30}])
        db.rollback = AsyncMock(side_effect=SQLAlchemyError(secret))
        with pytest.raises(Exception) as exc_info:
            await consume_public_sky_quota(db, _request(), "places")
        self._assert_typed_and_safe(exc_info, secret)


# ---------------------------------------------------------------------------
# Opt-in real PostgreSQL verification. Ordinary pytest never creates an engine.
# ---------------------------------------------------------------------------


class _ReservationSession:
    """Delegate to a real session while recording RETURNING reservation times."""

    def __init__(self, session):
        self._session = session
        self.reserved_at = []

    async def __aenter__(self):
        await self._session.__aenter__()
        return self

    async def __aexit__(self, *args):
        return await self._session.__aexit__(*args)

    async def execute(self, statement, params=None):
        result = await self._session.execute(statement, params)
        row = result.mappings().first()
        materialized = dict(row) if row is not None else None
        if materialized and materialized.get("reserved_at") is not None:
            self.reserved_at.append(materialized["reserved_at"])
        return _Result(materialized)

    async def commit(self):
        await self._session.commit()

    async def rollback(self):
        await self._session.rollback()


@pytest_asyncio.fixture
async def pg_sessions(monkeypatch):
    url = os.getenv("TEST_PUBLIC_SKY_DATABASE_URL")
    if not url:
        pytest.skip("TEST_PUBLIC_SKY_DATABASE_URL is not set")
    parsed = make_url(url)
    if parsed.host not in {"127.0.0.1", "localhost", "::1"}:
        raise RuntimeError("Real public-sky tests require a loopback test database")
    if not parsed.database:
        raise RuntimeError("Real public-sky tests require a named throwaway database")
    owned_connections: list[asyncpg.Connection] = []

    async def connect_test_db():
        connection = await asyncpg.connect(
            host=parsed.host,
            port=parsed.port or 5432,
            user=parsed.username,
            password=parsed.password,
            database=parsed.database,
            ssl="disable",
            timeout=10,
            command_timeout=10,
        )
        owned_connections.append(connection)
        return connection

    engine = create_async_engine(
        url,
        async_creator=connect_test_db,
        pool_size=25,
        max_overflow=0,
        pool_pre_ping=True,
    )
    factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    try:
        async with engine.begin() as connection:
            await connection.execute(
                text('TRUNCATE "sky_place_cache", "sky_public_usage"')
            )
            await connection.execute(
                text('UPDATE "sky_place_provider_state" SET "nextAllowedAt" = statement_timestamp() WHERE id = 1')
            )
        yield factory
    finally:
        # Prisma local PG does not finish asyncpg graceful-close handshakes.
        # Abort only this fixture-owned pool after all assertions/sessions end.
        for connection in owned_connections:
            connection.terminate()
        await engine.dispose()


@pytest.mark.asyncio
async def test_real_pg_two_connections_reserve_unique_increasing_timestamps(pg_sessions):
    before_session = pg_sessions()
    async with before_session as session:
        before = (
            await session.execute(
                text('SELECT "nextAllowedAt" FROM "sky_place_provider_state" WHERE id = 1')
            )
        ).scalar_one()
    first, second = _ReservationSession(pg_sessions()), _ReservationSession(pg_sessions())
    start = asyncio.Barrier(2)

    async def reserve_together(db):
        await start.wait()
        return await reserve_place_provider_slot(db)

    async with first as db1, second as db2:
        waits = await asyncio.gather(reserve_together(db1), reserve_together(db2))
    assert all(0 <= wait <= 2 for wait in waits)
    reserved = sorted(first.reserved_at + second.reserved_at)
    assert len(reserved) == 2
    assert reserved[0] < reserved[1]
    reservation_delta = reserved[1] - reserved[0]
    async with pg_sessions() as session:
        after = (
            await session.execute(
                text('SELECT "nextAllowedAt" FROM "sky_place_provider_state" WHERE id = 1')
            )
        ).scalar_one()
    # Two serialized 1.1-second additions plus actual elapsed statement time.
    assert timedelta(seconds=2.2) <= after - before < timedelta(seconds=10)
    print(
        f"REAL_PG_PROVIDER waits={waits}; unique_reserved_delta={reservation_delta}; "
        f"total_gate_delta={after - before}"
    )


@pytest.mark.asyncio
@pytest.mark.parametrize("kind,limit,attempts", [("places", 20, 30), ("overhead", 180, 200)])
async def test_real_pg_concurrent_quotas_never_overshoot(pg_sessions, kind, limit, attempts):
    async def consume():
        async with pg_sessions() as db:
            try:
                await consume_public_sky_quota(db, _request(), kind)
                return "admitted"
            except PublicSkyRateLimited:
                return "limited"

    outcomes = await asyncio.gather(*(consume() for _ in range(attempts)))
    assert outcomes.count("admitted") == limit
    assert outcomes.count("limited") == attempts - limit
    async with pg_sessions() as session:
        count = (
            await session.execute(
                text(
                    'SELECT "requestCount" FROM "sky_public_usage" '
                    'WHERE kind = :kind ORDER BY "windowStart" DESC LIMIT 1'
                ),
                {"kind": kind},
            )
        ).scalar_one()
    assert count == limit
    print(f"REAL_PG_QUOTA kind={kind}; admitted={limit}; limited={attempts - limit}; stored_count={count}")


@pytest.mark.asyncio
async def test_real_pg_cache_round_trip_expiry_and_no_raw_query(pg_sessions):
    normalized = "bengaluru, ka"
    async with pg_sessions() as db:
        await write_place_cache(db, normalized, [{"label": "First result"}])
        await write_place_cache(db, normalized, [{"label": "Replacement result"}])
        cached = await read_place_cache(db, normalized)
        assert cached == [{"label": "Replacement result"}]
        row = (
            await db.execute(
                text(
                    'SELECT "queryHash", results, "createdAt", "expiresAt" '
                    'FROM "sky_place_cache"'
                )
            )
        ).mappings().one()
        assert row["queryHash"] == place_query_hash(normalized)
        assert row["expiresAt"] - row["createdAt"] == timedelta(hours=24)
        serialized = json.dumps(dict(row), default=str)
        assert normalized not in serialized
        assert ipaddress.ip_address("203.0.113.10").compressed not in serialized
        await db.execute(
            text("UPDATE \"sky_place_cache\" SET \"expiresAt\" = statement_timestamp() - interval '1 second'")
        )
        await db.commit()
        assert await read_place_cache(db, normalized) is None
    print("REAL_PG_CACHE upsert/read/expiry=24h and raw-query absence verified")


@pytest.mark.asyncio
async def test_real_pg_five_public_sky_columns_are_timestamptz_precision_three(pg_sessions):
    expected = {
        ("sky_place_provider_state", "nextAllowedAt"),
        ("sky_place_cache", "createdAt"),
        ("sky_place_cache", "expiresAt"),
        ("sky_public_usage", "windowStart"),
        ("sky_public_usage", "expiresAt"),
    }
    async with pg_sessions() as db:
        rows = (
            await db.execute(
                text(
                    "SELECT table_name, column_name, data_type, datetime_precision "
                    "FROM information_schema.columns "
                    "WHERE table_schema = 'public' "
                    "AND table_name IN "
                    "('sky_place_provider_state', 'sky_place_cache', 'sky_public_usage')"
                )
            )
        ).mappings().all()
    public_sky_times = {
        (row["table_name"], row["column_name"]): row
        for row in rows
        if (row["table_name"], row["column_name"]) in expected
    }
    assert set(public_sky_times) == expected
    for row in public_sky_times.values():
        assert row["data_type"] == "timestamp with time zone"
        assert row["datetime_precision"] == 3
    print("REAL_PG_SCHEMA five_columns=timestamp with time zone; datetime_precision=3")


def _quota_key(peer: str) -> str:
    return hashlib.sha256(f"public-sky-client-v1:{peer}".encode()).hexdigest()


@pytest.mark.asyncio
async def test_real_pg_retry_comes_from_derived_bucket_and_next_bucket_admits(pg_sessions):
    peer = "198.51.100.41"
    key = _quota_key(peer)
    async with pg_sessions() as db:
        await consume_public_sky_quota(db, _request(peer=peer), "places")
        row = (
            await db.execute(
                text(
                    'SELECT "windowStart", "expiresAt" FROM "sky_public_usage" '
                    'WHERE key = :key AND kind = \'places\''
                ),
                {"key": key},
            )
        ).mappings().one()
        assert row["expiresAt"] - row["windowStart"] == timedelta(seconds=1500)
        old_window = row["windowStart"]
        bucket_end = old_window + timedelta(seconds=600)
        await db.execute(
            text(
                'UPDATE "sky_public_usage" SET "requestCount" = 20 '
                'WHERE key = :key AND kind = \'places\''
            ),
            {"key": key},
        )
        await db.commit()
        before = (
            await db.execute(text("SELECT statement_timestamp()"))
        ).scalar_one()
        with pytest.raises(PublicSkyRateLimited) as exc_info:
            await consume_public_sky_quota(db, _request(peer=peer), "places")
        after = (
            await db.execute(text("SELECT statement_timestamp()"))
        ).scalar_one()
        retry = exc_info.value.retry_after_seconds
        minimum = max(1, math.ceil((bucket_end - after).total_seconds()))
        maximum = max(1, math.ceil((bucket_end - before).total_seconds()))
        assert minimum <= retry <= maximum
        assert bucket_end - before >= timedelta(seconds=retry - 1)

        # Reclassify this exhausted, database-derived row as the prior bucket.
        # The following real statement must create/admit a fresh current bucket.
        await db.execute(
            text(
                'UPDATE "sky_public_usage" SET "windowStart" = "windowStart" '
                '- interval \'600 seconds\' WHERE key = :key AND kind = \'places\''
            ),
            {"key": key},
        )
        await db.commit()
        await consume_public_sky_quota(db, _request(peer=peer), "places")
        rows = (
            await db.execute(
                text(
                    'SELECT "windowStart", "requestCount" FROM "sky_public_usage" '
                    'WHERE key = :key AND kind = \'places\' ORDER BY "windowStart"'
                ),
                {"key": key},
            )
        ).mappings().all()
        prior = [item for item in rows if item["windowStart"] == old_window - timedelta(seconds=600)]
        current = [item for item in rows if item["windowStart"] >= old_window]
        assert prior[0]["requestCount"] == 20
        assert len(current) == 1 and current[0]["requestCount"] == 1
    print(
        "REAL_PG_RETRY "
        f"retry_after={retry}s accepted_db_range=[{minimum},{maximum}]; next_bucket_admitted=1"
    )


@pytest.mark.asyncio
@pytest.mark.parametrize("kind,limit", [("places", 20), ("overhead", 180)])
async def test_real_pg_expiry_cleanup_for_both_kinds_and_independent_clients(
    pg_sessions, kind, limit
):
    peers = ("198.51.100.51", "198.51.100.52")
    keys = {_quota_key(peer) for peer in peers}
    async with pg_sessions() as db:
        for peer in peers:
            await consume_public_sky_quota(db, _request(peer=peer), kind)
        original_rows = (
            await db.execute(
                text(
                    'SELECT key, "windowStart", "expiresAt" FROM "sky_public_usage" '
                    'WHERE kind = :kind ORDER BY key'
                ),
                {"kind": kind},
            )
        ).mappings().all()
        assert {row["key"] for row in original_rows} == keys
        assert len(keys) == 2
        assert all(
            row["expiresAt"] - row["windowStart"] == timedelta(seconds=1500)
            for row in original_rows
        )
        for row in original_rows:
            await db.execute(
                text(
                    'UPDATE "sky_public_usage" SET '
                    '"windowStart" = :window_start, '
                    '"expiresAt" = statement_timestamp() '
                    '- interval \'1 second\', "requestCount" = :limit '
                    'WHERE key = :key AND kind = :kind'
                ),
                {
                    "window_start": row["windowStart"] - timedelta(seconds=600),
                    "limit": limit,
                    "key": row["key"],
                    "kind": kind,
                },
            )
        await db.commit()
        await consume_public_sky_quota(db, _request(peer=peers[0]), kind)
        remaining = (
            await db.execute(
                text(
                    'SELECT key, "windowStart", "requestCount", "expiresAt" '
                    'FROM "sky_public_usage" WHERE kind = :kind ORDER BY key'
                ),
                {"kind": kind},
            )
        ).mappings().all()
        assert len(remaining) == 1
        assert remaining[0]["key"] == _quota_key(peers[0])
        assert remaining[0]["requestCount"] == 1
        assert remaining[0]["expiresAt"] > remaining[0]["windowStart"]
        oldest_original = min(row["windowStart"] for row in original_rows)
        assert remaining[0]["windowStart"] >= oldest_original
    print(
        f"REAL_PG_RETENTION kind={kind}; clients=2; expires=windowStart+1500s; "
        "expired_rows_deleted=2; fresh_bucket_retained=1"
    )