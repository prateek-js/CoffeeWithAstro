"""Unit tests for the AI response cache primitives and config
(docs/ai-response-cache-design.md): keys, policy validation, env config,
the storage statements, and single-flight de-duplication."""
from __future__ import annotations

import asyncio

import pytest
from sqlalchemy.dialects import postgresql

from app import ai_cache_config, database
from app.services import ai_cache
from app.services.ai_cache import CachePolicy, build_key, requires_json_key

pytestmark = pytest.mark.asyncio


@pytest.fixture(autouse=True)
def _reset(monkeypatch):
    for name in (
        "AI_CACHE_ENABLED",
        "AI_CACHE_FEATURES",
        "AI_CACHE_TTL_CHAT_SECONDS",
        "AI_CACHE_TTL_YEARLY_REPORT_SECONDS",
    ):
        monkeypatch.delenv(name, raising=False)
    ai_cache.cache_stats.reset()
    yield
    ai_cache.cache_stats.reset()


# ---------------------------------------------------------------------------
# Keys and policy
# ---------------------------------------------------------------------------


class TestBuildKey:
    shared = CachePolicy.shared("prediction")

    def test_same_request_same_key(self):
        assert build_key("m", "sys", "usr", self.shared) == build_key(
            "m", "sys", "usr", self.shared
        )

    @pytest.mark.parametrize(
        "args",
        [
            ("m2", "sys", "usr"),  # model change
            ("m", "sys2", "usr"),  # system prompt change
            ("m", "sys", "usr2"),  # user prompt change
        ],
    )
    def test_any_input_change_misses(self, args):
        assert build_key(*args, self.shared) != build_key("m", "sys", "usr", self.shared)

    def test_scope_and_user_are_part_of_the_key(self):
        shared = build_key("m", "s", "u", CachePolicy.shared("chat"))
        alice = build_key("m", "s", "u", CachePolicy.for_user("chat", "alice"))
        bob = build_key("m", "s", "u", CachePolicy.for_user("chat", "bob"))

        assert len({shared, alice, bob}) == 3

    def test_prompt_boundary_is_unambiguous(self):
        assert build_key("m", "ab", "c", self.shared) != build_key("m", "a", "bc", self.shared)

    def test_key_is_a_hex_sha256(self):
        key = build_key("m", "s", "u", self.shared)

        assert len(key) == 64 and set(key) <= set("0123456789abcdef")

    def test_key_does_not_contain_the_prompts(self):
        assert "secret dream text" not in build_key(
            "m", "sys", "secret dream text", self.shared
        )


class TestCachePolicy:
    def test_user_scope_requires_a_user_id(self):
        with pytest.raises(ValueError):
            CachePolicy(feature="chat", scope="user")

    def test_shared_scope_must_not_carry_a_user_id(self):
        with pytest.raises(ValueError):
            CachePolicy(feature="chat", scope="shared", user_id="u1")

    def test_constructors(self):
        assert CachePolicy.shared("a").scope_key == "shared"
        assert CachePolicy.for_user("a", "u1").scope_key == "user:u1"


class TestRequiresJsonKey:
    def test_accepts_object_with_nonempty_string(self):
        assert requires_json_key("reply")('{"reply": "hi"}') is True

    @pytest.mark.parametrize(
        "raw",
        ['{"reply": ""}', '{"reply": "  "}', '{"reply": 3}', '{"other": "x"}', "[1]", "not json", ""],
    )
    def test_rejects_everything_else(self, raw):
        assert requires_json_key("reply")(raw) is False


# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------


class TestConfig:
    def test_off_by_default(self):
        assert ai_cache_config.is_cache_enabled() is False
        assert ai_cache_config.is_cache_active_for("yearly_report") is False

    @pytest.mark.parametrize("value", ["1", "true", "TRUE", "yes", "on"])
    def test_master_switch_truthy_values(self, monkeypatch, value):
        monkeypatch.setenv("AI_CACHE_ENABLED", value)

        assert ai_cache_config.is_cache_enabled() is True

    @pytest.mark.parametrize("value", ["", "0", "false", "no", "banana"])
    def test_master_switch_other_values_stay_off(self, monkeypatch, value):
        monkeypatch.setenv("AI_CACHE_ENABLED", value)

        assert ai_cache_config.is_cache_enabled() is False

    def test_default_features_cover_every_text_feature(self, monkeypatch):
        monkeypatch.setenv("AI_CACHE_ENABLED", "1")

        for feature in (
            "yearly_report",
            "jaimini_reading",
            "prediction",
            "chat",
            "dream",
            "coffee_reading",
        ):
            assert ai_cache_config.is_cache_active_for(feature), feature

    def test_features_env_can_still_exclude_features(self, monkeypatch):
        monkeypatch.setenv("AI_CACHE_ENABLED", "1")
        monkeypatch.setenv("AI_CACHE_FEATURES", "yearly_report")

        assert ai_cache_config.is_cache_active_for("yearly_report")
        assert not ai_cache_config.is_cache_active_for("chat")
        assert not ai_cache_config.is_cache_active_for("dream")

    def test_features_env_overrides_the_default_list(self, monkeypatch):
        monkeypatch.setenv("AI_CACHE_ENABLED", "1")
        monkeypatch.setenv("AI_CACHE_FEATURES", " chat , prediction ")

        assert ai_cache_config.get_enabled_features() == frozenset({"chat", "prediction"})
        assert ai_cache_config.is_cache_active_for("chat")
        assert not ai_cache_config.is_cache_active_for("yearly_report")

    def test_default_ttls(self):
        assert ai_cache_config.get_ttl_seconds("yearly_report") == 30 * 86400
        assert ai_cache_config.get_ttl_seconds("prediction") == 86400
        assert ai_cache_config.get_ttl_seconds("chat") == 6 * 3600
        assert ai_cache_config.get_ttl_seconds("dream") == 86400
        assert ai_cache_config.get_ttl_seconds("coffee_reading") == 86400
        assert ai_cache_config.get_ttl_seconds("something_new") == 86400

    def test_ttl_env_override_and_bad_value_fallback(self, monkeypatch):
        monkeypatch.setenv("AI_CACHE_TTL_CHAT_SECONDS", "120")
        assert ai_cache_config.get_ttl_seconds("chat") == 120

        monkeypatch.setenv("AI_CACHE_TTL_CHAT_SECONDS", "soon")
        assert ai_cache_config.get_ttl_seconds("chat") == 6 * 3600

    def test_zero_ttl_disables_a_feature(self, monkeypatch):
        monkeypatch.setenv("AI_CACHE_ENABLED", "1")
        monkeypatch.setenv("AI_CACHE_TTL_YEARLY_REPORT_SECONDS", "0")

        assert not ai_cache_config.is_cache_active_for("yearly_report")


# ---------------------------------------------------------------------------
# Storage (statements run against a fake session; compiled for Postgres)
# ---------------------------------------------------------------------------


class _Result:
    def __init__(self, rows):
        self._rows = rows

    def first(self):
        return self._rows[0] if self._rows else None


class _FakeSession:
    def __init__(self, rows=None, fail=False):
        self.rows = rows or []
        self.fail = fail
        self.executed = []
        self.commits = 0

    async def __aenter__(self):
        return self

    async def __aexit__(self, *exc):
        return False

    async def execute(self, statement):
        if self.fail:
            raise RuntimeError("db down")
        self.executed.append(statement)
        return _Result(self.rows)

    async def commit(self):
        self.commits += 1


def _sql(statement) -> str:
    return str(statement.compile(dialect=postgresql.dialect()))


class TestLookup:
    async def test_returns_the_stored_response_and_counts_the_hit(self, monkeypatch):
        session = _FakeSession(rows=[("stored text",)])
        monkeypatch.setattr(database, "AsyncSessionLocal", lambda: session)

        assert await ai_cache.lookup("k") == "stored text"

        sql = _sql(session.executed[0])
        assert sql.startswith("UPDATE ai_response_cache")
        assert '"hitCount"=(ai_response_cache."hitCount" + ' in sql
        assert 'ai_response_cache."expiresAt" > timezone(' in sql  # unexpired only
        assert "RETURNING ai_response_cache.response" in sql
        assert session.commits == 1

    async def test_miss_returns_none(self, monkeypatch):
        monkeypatch.setattr(database, "AsyncSessionLocal", lambda: _FakeSession(rows=[]))

        assert await ai_cache.lookup("k") is None

    async def test_database_error_is_a_counted_miss_not_an_exception(self, monkeypatch):
        monkeypatch.setattr(database, "AsyncSessionLocal", lambda: _FakeSession(fail=True))

        assert await ai_cache.lookup("k") is None
        assert ai_cache.cache_stats.snapshot()["errors"] == 1

    async def test_no_database_configured_is_a_miss(self, monkeypatch):
        monkeypatch.setattr(database, "AsyncSessionLocal", None)

        assert await ai_cache.lookup("k") is None


class TestStore:
    policy = CachePolicy.for_user("yearly_report", "u1")

    async def test_upserts_then_purges_expired_in_one_transaction(self, monkeypatch):
        session = _FakeSession()
        monkeypatch.setattr(database, "AsyncSessionLocal", lambda: session)

        stored = await ai_cache.store(
            "k", policy=self.policy, model="m", response='{"a": 1}', ttl_seconds=60
        )

        assert stored is True
        upsert, purge = (_sql(s) for s in session.executed)
        assert upsert.startswith("INSERT INTO ai_response_cache")
        assert "ON CONFLICT (key) DO UPDATE" in upsert
        assert '"expiresAt" = excluded."expiresAt"' in upsert
        assert purge.startswith("DELETE FROM ai_response_cache")
        assert 'ai_response_cache."expiresAt" <= timezone(' in purge
        assert session.commits == 1

    async def test_upsert_carries_scope_user_and_feature(self, monkeypatch):
        session = _FakeSession()
        monkeypatch.setattr(database, "AsyncSessionLocal", lambda: session)

        await ai_cache.store(
            "k", policy=self.policy, model="m", response="{}", ttl_seconds=60
        )

        params = session.executed[0].compile(dialect=postgresql.dialect()).params
        assert params["scope"] == "user"
        assert params["userId"] == "u1"
        assert params["feature"] == "yearly_report"
        assert params["model"] == "m"
        assert params["key"] == "k"

    async def test_database_error_returns_false(self, monkeypatch):
        monkeypatch.setattr(database, "AsyncSessionLocal", lambda: _FakeSession(fail=True))

        assert (
            await ai_cache.store(
                "k", policy=self.policy, model="m", response="{}", ttl_seconds=60
            )
            is False
        )
        assert ai_cache.cache_stats.snapshot()["errors"] == 1

    async def test_no_database_configured_returns_false(self, monkeypatch):
        monkeypatch.setattr(database, "AsyncSessionLocal", None)

        assert (
            await ai_cache.store(
                "k", policy=self.policy, model="m", response="{}", ttl_seconds=60
            )
            is False
        )


class TestInvalidate:
    async def test_deletes_the_key(self, monkeypatch):
        session = _FakeSession()
        monkeypatch.setattr(database, "AsyncSessionLocal", lambda: session)

        await ai_cache.invalidate("k")

        assert _sql(session.executed[0]).startswith("DELETE FROM ai_response_cache WHERE")
        assert session.commits == 1

    async def test_error_is_swallowed(self, monkeypatch):
        monkeypatch.setattr(database, "AsyncSessionLocal", lambda: _FakeSession(fail=True))

        await ai_cache.invalidate("k")

        assert ai_cache.cache_stats.snapshot()["errors"] == 1


# ---------------------------------------------------------------------------
# Single-flight
# ---------------------------------------------------------------------------


class TestSingleFlight:
    async def test_concurrent_identical_calls_share_one_run(self):
        gate = asyncio.Event()
        runs = 0

        async def factory():
            nonlocal runs
            runs += 1
            await gate.wait()
            return "answer"

        first = asyncio.create_task(ai_cache.run_single_flight("k", factory))
        await asyncio.sleep(0)
        second = asyncio.create_task(ai_cache.run_single_flight("k", factory))
        await asyncio.sleep(0)
        gate.set()

        assert await asyncio.gather(first, second) == ["answer", "answer"]
        assert runs == 1
        assert "k" not in ai_cache._inflight

    async def test_sequential_calls_each_run(self):
        runs = 0

        async def factory():
            nonlocal runs
            runs += 1
            return "answer"

        await ai_cache.run_single_flight("k", factory)
        await ai_cache.run_single_flight("k", factory)

        assert runs == 2

    async def test_different_keys_do_not_share(self):
        async def factory_a():
            return "a"

        async def factory_b():
            return "b"

        assert await asyncio.gather(
            ai_cache.run_single_flight("ka", factory_a),
            ai_cache.run_single_flight("kb", factory_b),
        ) == ["a", "b"]

    async def test_leader_failure_reaches_followers_and_clears_the_key(self):
        gate = asyncio.Event()

        async def factory():
            await gate.wait()
            raise ValueError("boom")

        first = asyncio.create_task(ai_cache.run_single_flight("k", factory))
        await asyncio.sleep(0)
        second = asyncio.create_task(ai_cache.run_single_flight("k", factory))
        await asyncio.sleep(0)
        gate.set()

        results = await asyncio.gather(first, second, return_exceptions=True)

        assert all(isinstance(r, ValueError) for r in results)
        assert "k" not in ai_cache._inflight

    async def test_cancelled_leader_does_not_cancel_the_follower(self):
        gate = asyncio.Event()
        calls = 0

        async def factory():
            nonlocal calls
            calls += 1
            if calls == 1:
                await gate.wait()
                return "never"
            return "second run"

        leader = asyncio.create_task(ai_cache.run_single_flight("k", factory))
        await asyncio.sleep(0)
        follower = asyncio.create_task(ai_cache.run_single_flight("k", factory))
        await asyncio.sleep(0)

        leader.cancel()

        assert await follower == "second run"
        with pytest.raises(asyncio.CancelledError):
            await leader
