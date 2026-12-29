"""
Tests for the public agent API (TASK-053, Phase 3): POST /agent/v1/chat,
GET /agent/v1/charts, GET /agent/v1/charts/{id}.

Covers the task's acceptance list: wrong-audience / web-token rejection,
missing scope 403, revoked grant 401, chat success + response shape,
thinking rejected, another user's kundli 403, kundli chat for non-premium
403 premium_required, quota_exhausted 402, cap_reached 429 without an AI
call, cap reset the next UTC day, concurrency cannot exceed the cap (via a
real in-memory SQLite DB exercising the atomic ON CONFLICT increment),
refund of cap usage on AI failure, the rate limit tripping, chart list/get
ownership, and default-cap-5-when-NULL vs a custom cap override.

Follows conftest.py's conventions (FakeDB, override_app_with_db,
make_test_client) and test_agent_auth.py's token helpers. The rate limiter
is process-global, so every rate-limit-sensitive test resets it; usage
caps are isolated per grant_id.
"""
from __future__ import annotations

import asyncio
import contextlib
import time
from datetime import date, datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
import pytest_asyncio
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import event, select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

from app.agent_auth import SCOPE_CHARTS_READ, SCOPE_CHAT, mint_agent_token
from app.auth import JWT_ALGORITHM
from app.config import settings
from app.database import get_db
from app.models.agent_daily_usage import AgentDailyUsage
from app.models.agent_grant import AgentGrant
from app.services import agent_usage, subscription_service
from app.services.chat_service import PremiumRequiredError
from app.services.agent_rate_limit import check_rate_limit, reset_rate_limiter
from tests.conftest import FakeDB, make_test_client, override_app_with_db

USER_ID = "agent-user-1"
CLIENT_ID = "client-1"
GRANT_ID = "grant-1"


def _grant(
    *,
    grant_id: str = GRANT_ID,
    scopes: str = "chat charts:read readings:read",
    user_id: str = USER_ID,
    client_id: str = CLIENT_ID,
    daily_credit_cap: int | None = None,
    revoked_at: datetime | None = None,
) -> AgentGrant:
    return AgentGrant(
        id=grant_id,
        user_id=user_id,
        client_id=client_id,
        scopes=scopes,
        daily_credit_cap=daily_credit_cap,
        revoked_at=revoked_at,
    )


def _agent_token(
    *,
    user_id: str = USER_ID,
    client_id: str = CLIENT_ID,
    grant_id: str = GRANT_ID,
    scopes=(SCOPE_CHAT,),
) -> str:
    return mint_agent_token(
        user_id=user_id,
        client_id=client_id,
        grant_id=grant_id,
        scopes=list(scopes),
    )


def _web_token(role: str = "USER") -> str:
    """The full web/mobile token shape (no aud, signed with SECRET_KEY)."""
    from jose import jwt

    return jwt.encode(
        {"sub": USER_ID, "role": role, "exp": int(time.time()) + 3600},
        settings.SECRET_KEY,
        algorithm=JWT_ALGORITHM,
    )


def _bearer(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def _chat_app(db: FakeDB) -> TestClient:
    from app.main import app

    override_app_with_db(app, db)  # get_db override; agent auth is real
    return make_test_client()


def _clear(app) -> None:
    from tests.conftest import clear_app_overrides

    clear_app_overrides(app)


_CHAT_OK = {
    "reply": "A strong brew for a Leo Moon.",
    "persona": "holistic",
    "mode": "instant",
    "free_questions_remaining": 9,
    "token_balance": 40,
    "ai_failed": False,
}


def _patch_barista_ok():
    return patch(
        "app.routers.agent.get_barista_reply",
        new_callable=AsyncMock,
        return_value=dict(_CHAT_OK),
    )


def _patch_tier(tier: str = "FREE"):
    return patch.object(
        subscription_service,
        "get_subscription_tier",
        new_callable=AsyncMock,
        return_value=tier,
    )


def _patch_cap(cap: int = 5, used: int = 0):
    """
    Patch the usage-service reads at the router boundary: resolve_daily_cap
    -> `cap`, get_cap_state -> a CapState with `used` used. Returns one
    combined context manager. The atomic upsert itself is exercised against
    real SQLite in TestAgentDailyCap.
    """
    state = agent_usage.CapState(
        cap=cap,
        used=used,
        remaining=max(0, cap - used),
        day="2026-11-07",
    )
    stack = contextlib.ExitStack()
    stack.enter_context(
        patch.object(
            agent_usage, "resolve_daily_cap", new_callable=AsyncMock, return_value=cap
        )
    )
    stack.enter_context(
        patch.object(
            agent_usage, "get_cap_state", new_callable=AsyncMock, return_value=state
        )
    )
    return stack


# ---------------------------------------------------------------------------
# Token-type isolation on the real router
# ---------------------------------------------------------------------------


class TestAgentEndpointAuth:
    def test_web_token_rejected_by_agent_chat(self):
        db = FakeDB([_grant()])
        client = _chat_app(db)
        try:
            resp = client.post(
                "/agent/v1/chat",
                json={"message": "hi"},
                headers=_bearer(_web_token("ADMIN")),
            )
            assert resp.status_code == 401
            resp = client.post(
                "/agent/v1/chat", json={"message": "hi"}, headers=_bearer(_web_token())
            )
            assert resp.status_code == 401
        finally:
            _clear(client.app)

    def test_wrong_audience_token_rejected(self):
        from jose import jwt

        token = jwt.encode(
            {
                "aud": "not-cwa-agent",
                "sub": USER_ID,
                "scope": SCOPE_CHAT,
                "client_id": CLIENT_ID,
                "grant_id": GRANT_ID,
                "exp": int(time.time()) + 3600,
            },
            settings.AGENT_TOKEN_SECRET,
            algorithm=JWT_ALGORITHM,
        )
        db = FakeDB([_grant()])
        client = _chat_app(db)
        try:
            resp = client.post("/agent/v1/chat", json={"message": "hi"}, headers=_bearer(token))
            assert resp.status_code == 401
        finally:
            _clear(client.app)

    def test_missing_scope_is_403(self):
        # Token holds only "chat"; the charts endpoints need "charts:read".
        db = FakeDB([_grant()])
        client = _chat_app(db)
        try:
            resp = client.get("/agent/v1/charts", headers=_bearer(_agent_token()))
            assert resp.status_code == 403
            resp = client.get(
                "/agent/v1/charts/k-1", headers=_bearer(_agent_token())
            )
            assert resp.status_code == 403
        finally:
            _clear(client.app)

    def test_revoked_grant_is_401(self):
        db = FakeDB(
            [_grant(revoked_at=datetime.now(timezone.utc) - timedelta(minutes=1))]
        )
        client = _chat_app(db)
        try:
            resp = client.post(
                "/agent/v1/chat", json={"message": "hi"}, headers=_bearer(_agent_token())
            )
            assert resp.status_code == 401
        finally:
            _clear(client.app)

    def test_no_token_is_401(self):
        db = FakeDB([_grant()])
        client = _chat_app(db)
        try:
            assert client.post("/agent/v1/chat", json={"message": "hi"}).status_code == 401
        finally:
            _clear(client.app)


# ---------------------------------------------------------------------------
# POST /agent/v1/chat — happy path, shape, mode, ownership, quota
# ---------------------------------------------------------------------------


class TestAgentChat:
    def test_success_returns_reply_and_quota_and_cap_state(self):
        reset_rate_limiter()
        db = FakeDB([_grant()])
        client = _chat_app(db)
        try:
            with (
                _patch_tier("PREMIUM"),
                _patch_cap(cap=5, used=0),
                patch.object(
                    agent_usage, "consume_daily_cap", return_value=True
                ) as mock_consume,
                _patch_barista_ok() as mock_barista,
            ):
                resp = client.post(
                    "/agent/v1/chat",
                    json={
                        "message": "What does my Moon say?",
                        "conversation_history": [
                            {"role": "user", "content": "Hi"},
                            {"role": "assistant", "content": "Welcome back."},
                        ],
                        "persona": "vedic_kundli",
                    },
                    headers=_bearer(_agent_token()),
                )

            assert resp.status_code == 200
            body = resp.json()
            assert body["reply"] == "A strong brew for a Leo Moon."
            # The router echoes the service's persona (the request's
            # "vedic_kundli" was forwarded; the mock answers holistic).
            assert body["persona"] == "holistic"
            assert body["mode"] == "instant"
            assert body["free_questions_remaining"] == 9
            assert body["token_balance"] == 40
            # Post-charge state is derived: 0 used + rate 1 -> used=1.
            assert body["daily_cap"] == {
                "cap": 5,
                "used": 1,
                "remaining": 4,
                "day": "2026-11-07",
                "resets_at_utc": "2026-11-08T00:00:00Z",
            }
            # The service is called with the agent's user and instant mode.
            kwargs = mock_barista.await_args.kwargs
            assert kwargs["user_id"] == USER_ID
            assert kwargs["mode"] == "instant"
            assert kwargs["kundli_id"] is None
            assert kwargs["conversation_history"] == [
                {"role": "user", "content": "Hi"},
                {"role": "assistant", "content": "Welcome back."},
            ]
            assert kwargs["persona"] == "vedic_kundli"
            assert kwargs["tier"] == "PREMIUM"
            assert mock_consume.await_args.kwargs["rate"] == 1
            assert mock_consume.await_args.kwargs["cap"] == 5
        finally:
            _clear(client.app)

    def test_thinking_mode_rejected_with_clear_error_and_no_charge(self):
        reset_rate_limiter()
        db = FakeDB([_grant()])
        client = _chat_app(db)
        try:
            with (
                _patch_tier("PREMIUM"),
                _patch_cap(),
                patch(
                    "app.routers.agent.get_barista_reply", new_callable=AsyncMock
                ) as mock_barista,
                patch.object(
                    agent_usage, "consume_daily_cap", return_value=True
                ) as mock_consume,
            ):
                resp = client.post(
                    "/agent/v1/chat",
                    json={"message": "hi", "mode": "thinking"},
                    headers=_bearer(_agent_token()),
                )
            assert resp.status_code == 400
            detail = resp.json()["detail"]
            assert detail["error"] == "thinking_not_supported"
            assert "instant" in detail["message"].lower()
            # Rejected before anything is charged or the AI is called.
            assert mock_barista.await_count == 0
            assert mock_consume.await_count == 0
        finally:
            _clear(client.app)

    def test_another_users_kundli_is_403_and_not_charged(self):
        reset_rate_limiter()
        not_mine = SimpleNamespace(id="k-other", user_id="someone-else")
        db = FakeDB([_grant(), not_mine])
        client = _chat_app(db)
        try:
            with (
                patch(
                    "app.routers.agent.get_barista_reply", new_callable=AsyncMock
                ) as mock_barista,
                patch.object(
                    agent_usage, "consume_daily_cap", return_value=True
                ) as mock_consume,
            ):
                resp = client.post(
                    "/agent/v1/chat",
                    json={"message": "hi", "kundli_id": "k-other"},
                    headers=_bearer(_agent_token()),
                )
            assert resp.status_code == 403
            assert mock_barista.await_count == 0
            assert mock_consume.await_count == 0
        finally:
            _clear(client.app)

    def test_missing_kundli_is_404(self):
        reset_rate_limiter()
        db = FakeDB([_grant(), None])
        client = _chat_app(db)
        try:
            with _patch_barista_ok() as mock_barista:
                resp = client.post(
                    "/agent/v1/chat",
                    json={"message": "hi", "kundli_id": "missing"},
                    headers=_bearer(_agent_token()),
                )
            assert resp.status_code == 404
            assert mock_barista.await_count == 0
        finally:
            _clear(client.app)

    def test_kundli_chat_non_premium_is_403_premium_required_with_cap_refund(self):
        reset_rate_limiter()
        own = SimpleNamespace(id="k-1", user_id=USER_ID)
        db = FakeDB([_grant(), own])
        client = _chat_app(db)
        try:
            with (
                _patch_tier("FREE"),
                _patch_cap(cap=5, used=0),
                patch.object(
                    agent_usage, "consume_daily_cap", return_value=True
                ) as mock_consume,
                patch.object(
                    agent_usage, "refund_daily_cap", new_callable=AsyncMock
                ) as mock_refund,
                patch(
                    "app.routers.agent.get_barista_reply",
                    new_callable=AsyncMock,
                    side_effect=PremiumRequiredError(),
                ),
            ):
                resp = client.post(
                    "/agent/v1/chat",
                    json={"message": "hi", "kundli_id": "k-1"},
                    headers=_bearer(_agent_token()),
                )
            assert resp.status_code == 403
            assert resp.json()["detail"]["error"] == "premium_required"
            assert mock_consume.await_count == 1
            assert mock_refund.await_count == 1
            assert mock_refund.await_args.kwargs["rate"] == 1
        finally:
            _clear(client.app)

    def test_quota_exhausted_maps_to_402_with_cap_refund(self):
        reset_rate_limiter()
        db = FakeDB([_grant()])
        client = _chat_app(db)
        try:
            with (
                _patch_tier("FREE"),
                _patch_cap(cap=5, used=0),
                patch.object(agent_usage, "consume_daily_cap", return_value=True),
                patch.object(
                    agent_usage, "refund_daily_cap", new_callable=AsyncMock
                ) as mock_refund,
                patch(
                    "app.routers.agent.get_barista_reply",
                    new_callable=AsyncMock,
                    side_effect=HTTPException(402, detail={"error": "quota_exhausted"}),
                ),
            ):
                resp = client.post(
                    "/agent/v1/chat",
                    json={"message": "hi"},
                    headers=_bearer(_agent_token()),
                )
            assert resp.status_code == 402
            assert resp.json()["detail"]["error"] == "quota_exhausted"
            assert mock_refund.await_count == 1
        finally:
            _clear(client.app)


# ---------------------------------------------------------------------------
# Daily credit cap — service-level against real in-memory SQLite (so the
# atomic conditional upsert, its RETURNING verdict, and the unique
# (grant_id, day) index are all exercised for real).
# ---------------------------------------------------------------------------


@pytest_asyncio.fixture
async def sqlite_db():
    """Real async engine over in-memory SQLite with the two agent tables."""
    engine = create_async_engine(
        "sqlite+aiosqlite://",
        poolclass=StaticPool,
        connect_args={"check_same_thread": False},
    )
    async with engine.begin() as conn:
        await conn.run_sync(
            lambda sync_conn: AgentDailyUsage.metadata.create_all(
                sync_conn,
                tables=[
                    AgentDailyUsage.__table__,
                    AgentGrant.__table__,
                ],
            )
        )
    yield async_sessionmaker(engine, expire_on_commit=False)()
    await engine.dispose()


def _utc_day_of(dt: datetime) -> date:
    from app.services.agent_usage import _utc_day

    return _utc_day(dt)


class TestAgentDailyCapService:
    @pytest.mark.asyncio
    async def test_consume_admits_until_cap_then_refuses(self, sqlite_db):
        db = sqlite_db
        db.add(_grant(daily_credit_cap=3))
        await db.commit()

        for i in range(3):
            assert await agent_usage.consume_daily_cap(
                db, GRANT_ID, rate=1, cap=3
            ), f"admission {i + 1} should land"
        # The 4th would exceed the cap: refused.
        assert not await agent_usage.consume_daily_cap(db, GRANT_ID, rate=1, cap=3)

        state = await agent_usage.get_cap_state(db, GRANT_ID, cap=3)
        assert (state.used, state.remaining) == (3, 0)

    @pytest.mark.asyncio
    async def test_usage_is_per_utc_day(self, sqlite_db):
        db = sqlite_db
        db.add(_grant())
        await db.commit()

        yesterday = datetime.now(timezone.utc) - timedelta(days=1)
        day_a, day_b = _utc_day_of(yesterday), _utc_day_of(datetime.now(timezone.utc))
        assert day_a != day_b

        assert await agent_usage.consume_daily_cap(db, GRANT_ID, rate=1, cap=5)
        # Yesterday's tally is a separate row; today still has its own cap.
        state = await agent_usage.get_cap_state(db, GRANT_ID, cap=5)
        assert state.used == 1
        # Yesterday's row exists with its own count.
        old = (
            await db.execute(
                select(AgentDailyUsage.credits_used).where(
                    AgentDailyUsage.grant_id == GRANT_ID,
                    AgentDailyUsage.day == day_a,
                )
            )
        ).scalar_one_or_none()
        assert old is None  # nothing was consumed yesterday in this test

    @pytest.mark.asyncio
    async def test_refund_restores_cap_headroom(self, sqlite_db):
        db = sqlite_db
        db.add(_grant(daily_credit_cap=2))
        await db.commit()

        assert await agent_usage.consume_daily_cap(db, GRANT_ID, rate=1, cap=2)
        assert await agent_usage.consume_daily_cap(db, GRANT_ID, rate=1, cap=2)
        assert not await agent_usage.consume_daily_cap(db, GRANT_ID, rate=1, cap=2)

        await agent_usage.refund_daily_cap(db, GRANT_ID, rate=1)
        # Headroom restored: one more admission fits.
        assert await agent_usage.consume_daily_cap(db, GRANT_ID, rate=1, cap=2)
        state = await agent_usage.get_cap_state(db, GRANT_ID, cap=2)
        assert state.used == 2

    @pytest.mark.asyncio
    async def test_refund_floors_at_zero(self, sqlite_db):
        db = sqlite_db
        db.add(_grant())
        await db.commit()

        # Refund with no consumption row: the upsert inserts a 0-credit row
        # (or updates an existing one to no less than 0) and must not raise.
        await agent_usage.refund_daily_cap(db, GRANT_ID, rate=1)
        state = await agent_usage.get_cap_state(db, GRANT_ID, cap=5)
        assert state.used == 0

    @pytest.mark.asyncio
    async def test_resolve_cap_column_null_uses_default(self, sqlite_db, monkeypatch):
        db = sqlite_db
        db.add(_grant(daily_credit_cap=None))
        await db.commit()
        monkeypatch.setenv("AGENT_DEFAULT_DAILY_CREDIT_CAP", "7")
        assert await agent_usage.resolve_daily_cap(db, GRANT_ID) == 7
        monkeypatch.setenv("AGENT_DEFAULT_DAILY_CREDIT_CAP", "5")
        assert await agent_usage.resolve_daily_cap(db, GRANT_ID) == 5

    @pytest.mark.asyncio
    async def test_resolve_cap_custom_value_overrides_default(self, sqlite_db, monkeypatch):
        db = sqlite_db
        db.add(_grant(daily_credit_cap=11))
        await db.commit()
        monkeypatch.setenv("AGENT_DEFAULT_DAILY_CREDIT_CAP", "5")
        assert await agent_usage.resolve_daily_cap(db, GRANT_ID) == 11

    @pytest.mark.asyncio
    async def test_multi_credit_rate_billed_in_one_increment(self, sqlite_db):
        # A rate of 2 (AI_CREDIT_RATE_CHAT=2) is one atomic increment; a
        # grant with 3 left refuses a 2+2 double-header's second question.
        db = sqlite_db
        db.add(_grant(daily_credit_cap=4))
        await db.commit()
        assert await agent_usage.consume_daily_cap(db, GRANT_ID, rate=2, cap=4)
        assert await agent_usage.consume_daily_cap(db, GRANT_ID, rate=2, cap=4)
        assert not await agent_usage.consume_daily_cap(db, GRANT_ID, rate=2, cap=4)

    @pytest.mark.asyncio
    async def test_concurrent_increments_cannot_exceed_cap(self, tmp_path):
        """
        The race-safety acceptance criterion: 10 concurrent requests (each
        with its OWN session/connection, like real concurrent HTTP requests)
        against a cap of 5 must admit exactly 5. The conditional upsert —
        not a read-then-write window — decides.

        Uses a file-backed SQLite database so the sessions are genuinely
        separate connections serialized by the DB's write lock (an in-memory
        StaticPool DB would share one connection, which SQLAlchemy forbids
        using from concurrent tasks).
        """
        engine = create_async_engine(
            f"sqlite+aiosqlite:///{tmp_path / 'cap_race.db'}",
            connect_args={"timeout": 30},
        )

        def _set_busy_timeout(sync_dbapi_conn, _record):
            cursor = sync_dbapi_conn.cursor()
            cursor.execute("PRAGMA busy_timeout = 30000")
            cursor.close()

        event.listen(engine.sync_engine, "connect", _set_busy_timeout)

        try:
            async with engine.begin() as conn:
                await conn.run_sync(
                    lambda sync_conn: AgentDailyUsage.metadata.create_all(
                        sync_conn,
                        tables=[AgentDailyUsage.__table__, AgentGrant.__table__],
                    )
                )
            maker = async_sessionmaker(engine, expire_on_commit=False)
            async with maker() as setup:
                setup.add(_grant(daily_credit_cap=5))
                await setup.commit()

            async def attempt() -> bool:
                async with maker() as session:
                    return await agent_usage.consume_daily_cap(
                        session, GRANT_ID, rate=1, cap=5
                    )

            results = await asyncio.gather(*(attempt() for _ in range(10)))
            assert sorted(results, key=lambda r: not r) == [True] * 5 + [False] * 5

            async with maker() as session:
                state = await agent_usage.get_cap_state(session, GRANT_ID, cap=5)
                assert state.used == 5
        finally:
            await engine.dispose()

    @pytest.mark.asyncio
    async def test_cap_reset_next_utc_day(self, sqlite_db, monkeypatch):
        db = sqlite_db
        db.add(_grant(daily_credit_cap=1))
        await db.commit()

        assert await agent_usage.consume_daily_cap(db, GRANT_ID, rate=1, cap=1)
        assert not await agent_usage.consume_daily_cap(db, GRANT_ID, rate=1, cap=1)

        # Move the service's clock to the next UTC day: the cap resets.
        tomorrow = datetime.now(timezone.utc) + timedelta(days=1)
        monkeypatch.setattr(
            "app.services.agent_usage._utc_day",
            lambda now=None: tomorrow.date(),
        )
        assert await agent_usage.consume_daily_cap(db, GRANT_ID, rate=1, cap=1)


class TestAgentCapConfig:
    def test_default_cap_env_override(self, monkeypatch):
        from app.ai_quota_config import get_agent_default_daily_credit_cap

        monkeypatch.delenv("AGENT_DEFAULT_DAILY_CREDIT_CAP", raising=False)
        assert get_agent_default_daily_credit_cap() == 5
        monkeypatch.setenv("AGENT_DEFAULT_DAILY_CREDIT_CAP", "20")
        assert get_agent_default_daily_credit_cap() == 20

    def test_default_cap_bad_value_falls_back(self, monkeypatch):
        from app.ai_quota_config import get_agent_default_daily_credit_cap

        monkeypatch.setenv("AGENT_DEFAULT_DAILY_CREDIT_CAP", "not-a-number")
        assert get_agent_default_daily_credit_cap() == 5

    def test_rate_limit_env_override_and_floor(self, monkeypatch):
        from app.ai_quota_config import get_agent_rate_limit_per_minute

        monkeypatch.delenv("AGENT_RATE_LIMIT_PER_MINUTE", raising=False)
        assert get_agent_rate_limit_per_minute() == 30
        monkeypatch.setenv("AGENT_RATE_LIMIT_PER_MINUTE", "7")
        assert get_agent_rate_limit_per_minute() == 7
        monkeypatch.setenv("AGENT_RATE_LIMIT_PER_MINUTE", "0")
        assert get_agent_rate_limit_per_minute() == 1


# ---------------------------------------------------------------------------
# Router-level cap enforcement + rate limit
# ---------------------------------------------------------------------------


class TestAgentCapRouter:
    def test_cap_reached_returns_429_and_does_not_call_ai(self):
        reset_rate_limiter()
        db = FakeDB([_grant()])
        client = _chat_app(db)
        try:
            with (
                _patch_tier("FREE"),
                _patch_cap(cap=5, used=5),
                patch.object(
                    agent_usage, "consume_daily_cap", return_value=False
                ) as mock_consume,
                patch(
                    "app.routers.agent.get_barista_reply", new_callable=AsyncMock
                ) as mock_barista,
            ):
                resp = client.post(
                    "/agent/v1/chat",
                    json={"message": "hi"},
                    headers=_bearer(_agent_token()),
                )
            assert resp.status_code == 429
            detail = resp.json()["detail"]
            assert detail["error"] == "cap_reached"
            assert detail["remaining"] == 0
            assert detail["resets_at_utc"] == "2026-11-08T00:00:00Z"
            # The cap short-circuits BEFORE the AI call.
            assert mock_consume.await_count == 1
            assert mock_barista.await_count == 0
        finally:
            _clear(client.app)

    def test_ai_failure_refunds_cap_usage(self):
        reset_rate_limiter()
        db = FakeDB([_grant()])
        client = _chat_app(db)
        try:
            with (
                _patch_tier("FREE"),
                _patch_cap(cap=5, used=0),
                patch.object(agent_usage, "consume_daily_cap", return_value=True),
                patch.object(
                    agent_usage, "refund_daily_cap", new_callable=AsyncMock
                ) as mock_refund,
                patch(
                    "app.routers.agent.get_barista_reply",
                    new_callable=AsyncMock,
                    return_value={**_CHAT_OK, "ai_failed": True},
                ),
            ):
                resp = client.post(
                    "/agent/v1/chat",
                    json={"message": "hi"},
                    headers=_bearer(_agent_token()),
                )
            assert resp.status_code == 200
            assert mock_refund.await_count == 1
            assert mock_refund.await_args.kwargs["rate"] == 1
        finally:
            _clear(client.app)


class TestAgentRateLimit:
    def test_limit_trips_at_thirty_and_reports_retry_after(self, monkeypatch):
        reset_rate_limiter()
        monkeypatch.setenv("AGENT_RATE_LIMIT_PER_MINUTE", "3")
        try:
            grant = "rl-grant"
            for i in range(3):
                state = check_rate_limit(grant)
                assert state.allowed, f"request {i + 1} should pass"
            state = check_rate_limit(grant)
            assert not state.allowed
            assert state.remaining == 0
            assert 1 <= state.retry_after_seconds <= 60
        finally:
            monkeypatch.delenv("AGENT_RATE_LIMIT_PER_MINUTE")
            reset_rate_limiter()

    def test_limit_is_per_grant(self, monkeypatch):
        reset_rate_limiter()
        monkeypatch.setenv("AGENT_RATE_LIMIT_PER_MINUTE", "1")
        try:
            assert check_rate_limit("grant-a").allowed
            assert not check_rate_limit("grant-a").allowed
            # Another grant is unaffected.
            assert check_rate_limit("grant-b").allowed
        finally:
            monkeypatch.delenv("AGENT_RATE_LIMIT_PER_MINUTE")
            reset_rate_limiter()

    def test_window_resets_next_minute(self, monkeypatch):
        reset_rate_limiter()
        monkeypatch.setenv("AGENT_RATE_LIMIT_PER_MINUTE", "1")
        try:
            start = 1_700_000_000.0
            assert check_rate_limit("grant-w", now=start).allowed
            assert not check_rate_limit("grant-w", now=start + 30).allowed
            # Next window: allowed again.
            assert check_rate_limit("grant-w", now=start + 61).allowed
        finally:
            monkeypatch.delenv("AGENT_RATE_LIMIT_PER_MINUTE")
            reset_rate_limiter()

    def test_router_returns_429_rate_limited_with_retry_after_header(self):
        reset_rate_limiter()
        db = FakeDB([_grant()])
        client = _chat_app(db)
        try:
            with (
                _patch_tier("FREE"),
                _patch_cap(cap=5),
                patch.object(agent_usage, "consume_daily_cap", return_value=True),
                _patch_barista_ok(),
            ):
                for _ in range(30):
                    resp = client.post(
                        "/agent/v1/chat",
                        json={"message": "hi"},
                        headers=_bearer(_agent_token()),
                    )
                    assert resp.status_code == 200
                resp = client.post(
                    "/agent/v1/chat",
                    json={"message": "hi"},
                    headers=_bearer(_agent_token()),
                )
            assert resp.status_code == 429
            detail = resp.json()["detail"]
            assert detail["error"] == "rate_limited"
            assert resp.headers["Retry-After"].isdigit()
            assert 1 <= int(resp.headers["Retry-After"]) <= 60
        finally:
            _clear(client.app)
            reset_rate_limiter()


# ---------------------------------------------------------------------------
# GET /agent/v1/charts and /charts/{id}
# ---------------------------------------------------------------------------


def _kundli(kundli_id="k-1", owner=USER_ID, name="Nehru"):
    return SimpleNamespace(
        id=kundli_id,
        user_id=owner,
        name=name,
        date_of_birth=datetime(1889, 11, 14, 18, 14, tzinfo=timezone.utc),
        time_of_birth="18:14",
        place_of_birth="Allahabad, India",
    )


class TestAgentCharts:
    def test_list_returns_own_charts_minimal_fields(self):
        reset_rate_limiter()
        db = FakeDB([_grant(), [_kundli(), _kundli("k-2", name="Indira")]])
        from app.main import app as real_app

        override_app_with_db(real_app, db)
        try:
            client = make_test_client()
            resp = client.get("/agent/v1/charts", headers=_bearer(_agent_token(scopes=(SCOPE_CHARTS_READ,))))
            assert resp.status_code == 200
            body = resp.json()
            assert body == [
                {
                    "id": "k-1",
                    "name": "Nehru",
                    "birth_date": "1889-11-14",
                    "birth_place": "Allahabad, India",
                },
                {
                    "id": "k-2",
                    "name": "Indira",
                    "birth_date": "1889-11-14",
                    "birth_place": "Allahabad, India",
                },
            ]
        finally:
            _clear(real_app)
            reset_rate_limiter()

    def test_list_returns_empty_list_for_no_charts(self):
        reset_rate_limiter()
        db = FakeDB([_grant(), []])
        from app.main import app as real_app

        override_app_with_db(real_app, db)
        try:
            client = make_test_client()
            resp = client.get("/agent/v1/charts", headers=_bearer(_agent_token(scopes=(SCOPE_CHARTS_READ,))))
            assert resp.status_code == 200
            assert resp.json() == []
        finally:
            _clear(real_app)
            reset_rate_limiter()

    def test_get_own_chart_via_chart_service(self):
        reset_rate_limiter()
        db = FakeDB([_grant(), _kundli()])
        fake_chart = {
            "kundli_id": "k-1",
            "planets": [{"name": "Sun", "sign_name": "Scorpio"}],
        }
        from app.main import app as real_app

        override_app_with_db(real_app, db)
        try:
            with patch(
                "app.routers.agent.generate_chart",
                new_callable=AsyncMock,
                return_value=fake_chart,
            ) as mock_chart:
                client = make_test_client()
                resp = client.get(
                    "/agent/v1/charts/k-1", headers=_bearer(_agent_token(scopes=(SCOPE_CHARTS_READ,)))
                )
            assert resp.status_code == 200
            assert resp.json() == fake_chart
            kwargs = mock_chart.await_args.kwargs
            assert kwargs["kundli_id"] == "k-1"
            assert kwargs["house_system"] == "P"
        finally:
            _clear(real_app)
            reset_rate_limiter()

    def test_get_missing_chart_is_404(self):
        reset_rate_limiter()
        db = FakeDB([_grant(), None])
        from app.main import app as real_app

        override_app_with_db(real_app, db)
        try:
            client = make_test_client()
            resp = client.get(
                "/agent/v1/charts/nope", headers=_bearer(_agent_token(scopes=(SCOPE_CHARTS_READ,)))
            )
            assert resp.status_code == 404
        finally:
            _clear(real_app)
            reset_rate_limiter()

    def test_get_other_users_chart_is_403(self):
        reset_rate_limiter()
        db = FakeDB([_grant(), _kundli(owner="someone-else")])
        from app.main import app as real_app

        override_app_with_db(real_app, db)
        try:
            with patch(
                "app.routers.agent.generate_chart", new_callable=AsyncMock
            ) as mock_chart:
                client = make_test_client()
                resp = client.get(
                    "/agent/v1/charts/k-1", headers=_bearer(_agent_token(scopes=(SCOPE_CHARTS_READ,)))
                )
            assert resp.status_code == 403
            assert mock_chart.await_count == 0
        finally:
            _clear(real_app)
            reset_rate_limiter()



class TestPartnerChartQuarantine:
    def test_list_is_backward_compatible_and_only_exposes_ready_partner_refs(self):
        reset_rate_limiter()
        personal = _kundli("personal")
        ready = _kundli("partner-ready", name="Ready")
        processing = _kundli("partner-processing", name="Processing")
        failed = _kundli("partner-failed", name="Failed")
        db = FakeDB([
            _grant(scopes=SCOPE_CHARTS_READ),
            [
                (personal, None, None),
                (ready, "cwr_ready", "READY"),
                (processing, "cwr_processing", "PROCESSING"),
                (failed, "cwr_failed", "FAILED_PERMANENT"),
            ],
        ])
        from app.main import app as real_app

        override_app_with_db(real_app, db)
        try:
            client = make_test_client()
            response = client.get(
                "/agent/v1/charts",
                headers=_bearer(_agent_token(scopes=(SCOPE_CHARTS_READ,))),
            )
            assert response.status_code == 200
            assert response.json() == [
                {
                    "id": "personal",
                    "name": "Nehru",
                    "birth_date": "1889-11-14",
                    "birth_place": "Allahabad, India",
                },
                {
                    "id": "partner-ready",
                    "name": "Ready",
                    "birth_date": "1889-11-14",
                    "birth_place": "Allahabad, India",
                    "chart_ref": "cwr_ready",
                },
            ]
        finally:
            _clear(real_app)
            reset_rate_limiter()

    def test_owned_public_ref_resolves_to_the_same_chart_output(self):
        reset_rate_limiter()
        partner = SimpleNamespace(kundli_id="k-partner", status="READY")
        owned = _kundli("k-partner")
        db = FakeDB([
            _grant(scopes=SCOPE_CHARTS_READ),
            partner,
            [(owned, "cwr_owned", "READY")],
        ])
        fake_chart = {"kundli_id": "k-partner", "planets": []}
        from app.main import app as real_app

        override_app_with_db(real_app, db)
        try:
            with patch(
                "app.routers.agent.generate_chart",
                new_callable=AsyncMock,
                return_value=fake_chart,
            ) as chart:
                response = make_test_client().get(
                    "/agent/v1/charts/cwr_owned",
                    headers=_bearer(_agent_token(scopes=(SCOPE_CHARTS_READ,))),
                )
            assert response.status_code == 200
            assert response.json() == fake_chart
            assert chart.await_args.kwargs["kundli_id"] == "k-partner"
        finally:
            _clear(real_app)
            reset_rate_limiter()

    @pytest.mark.parametrize("status", ["PROCESSING", "FAILED_RETRYABLE", "FAILED_PERMANENT"])
    def test_internal_id_cannot_bypass_non_ready_get_quarantine(self, status):
        reset_rate_limiter()
        db = FakeDB([
            _grant(scopes=SCOPE_CHARTS_READ),
            [(_kundli("k-partner"), "cwr_hidden", status)],
        ])
        from app.main import app as real_app

        override_app_with_db(real_app, db)
        try:
            with patch("app.routers.agent.generate_chart", new_callable=AsyncMock) as chart:
                response = make_test_client().get(
                    "/agent/v1/charts/k-partner",
                    headers=_bearer(_agent_token(scopes=(SCOPE_CHARTS_READ,))),
                )
            assert response.status_code == 404
            assert response.json()["detail"]["error"] == "not_found"
            assert chart.await_count == 0
        finally:
            _clear(real_app)
            reset_rate_limiter()

    def test_cross_owner_public_ref_is_not_revealed(self):
        reset_rate_limiter()
        db = FakeDB([_grant(scopes=SCOPE_CHARTS_READ), None])
        from app.main import app as real_app

        override_app_with_db(real_app, db)
        try:
            response = make_test_client().get(
                "/agent/v1/charts/cwr_other_owner",
                headers=_bearer(_agent_token(scopes=(SCOPE_CHARTS_READ,))),
            )
            assert response.status_code == 404
            assert response.json()["detail"] == {
                "error": "not_found",
                "message": "Kundli not found",
            }
        finally:
            _clear(real_app)
            reset_rate_limiter()

    @pytest.mark.parametrize(
        "scope,method,path,body",
        [
            (SCOPE_CHAT, "post", "/agent/v1/chat", {"message": "hi", "kundli_id": "k-partner"}),
            ("readings:read", "get", "/agent/v1/charts/k-partner/jaimini-reading", None),
            ("readings:read", "get", "/agent/v1/charts/k-partner/prediction?category=career", None),
            ("readings:read", "post", "/agent/v1/charts/k-partner/transit-forecast", None),
        ],
    )
    def test_non_ready_partner_chart_is_hidden_from_scoped_operations(
        self, scope, method, path, body
    ):
        reset_rate_limiter()
        db = FakeDB([
            _grant(scopes=scope),
            [(_kundli("k-partner"), "cwr_hidden", "PROCESSING")],
        ])
        from app.main import app as real_app

        override_app_with_db(real_app, db)
        try:
            client = make_test_client()
            kwargs = {"headers": _bearer(_agent_token(scopes=(scope,)))}
            if body is not None:
                kwargs["json"] = body
            response = getattr(client, method)(path, **kwargs)
            assert response.status_code == 404
            assert response.json()["detail"]["error"] == "not_found"
        finally:
            _clear(real_app)
            reset_rate_limiter()
