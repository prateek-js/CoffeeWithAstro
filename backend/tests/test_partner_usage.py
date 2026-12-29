"""Shared PostgreSQL write-rate and daily-cap tests for partner ingestion."""
from __future__ import annotations

import asyncio
import hashlib
import os
import uuid
from datetime import datetime, timedelta, timezone

import asyncpg
import pytest
import pytest_asyncio
from sqlalchemy import func, select, text
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.models.partner import PartnerUsage
from app.services.partner_usage import PartnerUsageLimitError, reserve_partner_usage

NOW = datetime(2026, 12, 29, 12, 0, tzinfo=timezone.utc)


@pytest_asyncio.fixture
async def pg_sessions():
    url = os.getenv("TEST_PARTNER_DATABASE_URL")
    if not url:
        pytest.skip("TEST_PARTNER_DATABASE_URL is not set")
    parsed = make_url(url)
    if parsed.host not in {"127.0.0.1", "localhost", "::1"}:
        raise RuntimeError("Partner tests require a loopback database")
    expected_database = os.getenv("TEST_PARTNER_DATABASE_NAME", "cwa_partner_test")
    if (
        parsed.database != expected_database
        or not expected_database.startswith("cwa_partner_")
    ):
        raise RuntimeError(
            f"Partner tests require matching cwa_partner_* database: {expected_database}"
        )

    prefix = f"task7_usage_{uuid.uuid4().hex}"
    owners: list[str] = []
    connections: list[asyncpg.Connection] = []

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
        connections.append(connection)
        return connection

    engine = create_async_engine(
        url,
        async_creator=connect_test_db,
        pool_size=64,
        max_overflow=0,
        pool_pre_ping=True,
    )
    factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    try:
        yield factory, prefix, owners
    finally:
        if owners:
            keys = [hashlib.sha256(f"partner-usage:{owner}".encode()).hexdigest() for owner in owners]
            async with factory() as db:
                await db.execute(text("DELETE FROM partner_usage WHERE key = ANY(:keys)"), {"keys": keys})
                await db.commit()
        for connection in connections:
            connection.terminate()
        await engine.dispose()


async def consume_once(factory, owner: str, kind: str, now: datetime = NOW) -> None:
    async with factory() as db:
        await reserve_partner_usage(db, owner, kind, now)
        await db.commit()


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("kind", "limit", "error_code", "retry_after"),
    [
        ("write_minute", 30, "rate_limited", 60),
        ("chart_day", 100, "cap_reached", 43200),
        ("question_day", 500, "cap_reached", 43200),
    ],
)
async def test_exact_limit_persists_count_and_rejects_next_write(
    pg_sessions, kind, limit, error_code, retry_after
):
    factory, prefix, owners = pg_sessions
    owner = f"{prefix}_{kind}"
    owners.append(owner)
    async with factory() as db:
        for _ in range(limit):
            await reserve_partner_usage(db, owner, kind, NOW)
        await db.commit()
        with pytest.raises(PartnerUsageLimitError) as caught:
            await reserve_partner_usage(db, owner, kind, NOW)
        assert caught.value.code == error_code
        assert caught.value.retry_after_seconds == retry_after
        assert caught.value.limit == limit
        assert caught.value.payload()["resets_at_utc"].endswith("+00:00")
        assert owner not in str(caught.value.payload())
        await db.rollback()

    async with factory() as db:
        usage = await db.scalar(
            select(PartnerUsage).where(
                PartnerUsage.key == hashlib.sha256(f"partner-usage:{owner}".encode()).hexdigest(),
                PartnerUsage.kind == kind,
            )
        )
        assert usage.request_count == limit
        assert usage.key != owner
        expected_expiry = (
            NOW + timedelta(minutes=1)
            if kind == "write_minute"
            else datetime(2026, 12, 30, tzinfo=timezone.utc)
        )
        assert usage.expires_at == expected_expiry
        assert await db.scalar(select(func.count()).select_from(PartnerUsage)) == 1


@pytest.mark.asyncio
@pytest.mark.parametrize("kind", ["write_minute", "chart_day", "question_day"])
async def test_utc_window_rollover_uses_a_new_counter(pg_sessions, kind):
    factory, prefix, owners = pg_sessions
    owner = f"{prefix}_{kind}"
    owners.append(owner)
    before = datetime(2026, 12, 29, 23, 59, 59, 900000, tzinfo=timezone.utc)
    after = datetime(2026, 12, 30, 0, 0, tzinfo=timezone.utc)
    await consume_once(factory, owner, kind, before)
    await consume_once(factory, owner, kind, after)
    async with factory() as db:
        rows = (await db.scalars(select(PartnerUsage).order_by(PartnerUsage.window_start))).all()
        assert [row.request_count for row in rows] == [1, 1]
        if kind == "write_minute":
            assert rows[0].window_start == datetime(2026, 12, 29, 23, 59, tzinfo=timezone.utc)
            assert rows[0].expires_at == after
        else:
            assert rows[0].window_start == datetime(2026, 12, 29, tzinfo=timezone.utc)
            assert rows[0].expires_at == after
        assert rows[1].window_start == after


@pytest.mark.asyncio
async def test_daily_cap_is_independent_for_each_integration(pg_sessions):
    factory, prefix, owners = pg_sessions
    exhausted = f"{prefix}_exhausted"
    independent = f"{prefix}_independent"
    owners.extend([exhausted, independent])
    async with factory() as db:
        for _ in range(100):
            await reserve_partner_usage(db, exhausted, "chart_day", NOW)
        await db.commit()
    await consume_once(factory, independent, "chart_day")
    async with factory() as db:
        with pytest.raises(PartnerUsageLimitError) as caught:
            await reserve_partner_usage(db, exhausted, "chart_day", NOW)
        assert caught.value.code == "cap_reached"
    async with factory() as db:
        counts = dict(
            (
                await db.execute(
                    select(PartnerUsage.key, PartnerUsage.request_count).order_by(PartnerUsage.key)
                )
            ).all()
        )
        assert sorted(counts.values()) == [1, 100]


@pytest.mark.asyncio
async def test_rate_limit_retry_metadata_uses_bounded_utc_window(pg_sessions):
    factory, prefix, owners = pg_sessions
    owner = f"{prefix}_retry"
    owners.append(owner)
    moment = NOW + timedelta(seconds=10, milliseconds=100)
    async with factory() as db:
        for _ in range(30):
            await reserve_partner_usage(db, owner, "write_minute", moment)
        await db.commit()
        with pytest.raises(PartnerUsageLimitError) as caught:
            await reserve_partner_usage(db, owner, "write_minute", moment)
        assert caught.value.code == "rate_limited"
        assert caught.value.retry_after_seconds == 50
        assert caught.value.payload()["retry_after_seconds"] == 50


@pytest.mark.asyncio
async def test_real_pg_competing_counters_never_exceed_cap(pg_sessions):
    factory, prefix, owners = pg_sessions
    owner = f"{prefix}_race"
    owners.append(owner)
    start = asyncio.Barrier(60)

    async def consume():
        async with factory() as db:
            await start.wait()
            try:
                await reserve_partner_usage(db, owner, "write_minute", NOW)
            except PartnerUsageLimitError as exc:
                await db.rollback()
                assert exc.code == "rate_limited"
                return "limited"
            await db.commit()
            return "admitted"

    outcomes = await asyncio.gather(*(consume() for _ in range(60)))
    admitted = outcomes.count("admitted")
    limited = outcomes.count("limited")
    print(f"REAL_PG_USAGE admitted={admitted} limited={limited} persisted=30")
    assert admitted == 30
    assert limited == 30
    async with factory() as db:
        usage = await db.scalar(select(PartnerUsage))
        assert usage.request_count == 30
        assert await db.scalar(select(func.count()).select_from(PartnerUsage)) == 1
