"""generate_text with the AI response cache (docs/ai-response-cache-design.md).

The provider client and the cache storage are faked; what is under test is
WHEN generate_text reads, writes and skips the cache."""
from __future__ import annotations

import asyncio
import json
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from app.services import ai_cache, ai_provider
from app.services.ai_cache import CachePolicy

GOOD = json.dumps({"narrative": "A good answer."})

pytestmark = pytest.mark.asyncio


class _Store:
    """In-memory stand-in for the Postgres table behind ai_cache."""

    def __init__(self):
        self.rows = {}
        self.stored = []

    async def lookup(self, key):
        return self.rows.get(key)

    async def store(self, key, *, policy, model, response, ttl_seconds):
        self.rows[key] = response
        self.stored.append(
            {"key": key, "policy": policy, "model": model, "ttl": ttl_seconds}
        )
        return True


@pytest.fixture
def provider(monkeypatch):
    """A fake Gemini client; .reply is what it returns, .calls counts calls."""
    state = SimpleNamespace(reply=GOOD, calls=0, models=[])

    async def generate_content(*, model, contents, config):
        state.calls += 1
        state.models.append(model)
        return SimpleNamespace(text=state.reply)

    client = SimpleNamespace(
        aio=SimpleNamespace(models=SimpleNamespace(generate_content=generate_content))
    )
    monkeypatch.setattr(ai_provider, "_get_client", lambda: client)
    monkeypatch.setattr("app.config.settings.GEMINI_MODEL", "free-model")
    return state


@pytest.fixture
def cache(monkeypatch):
    """Cache switched on for the default features, backed by memory."""
    for name in ("AI_CACHE_FEATURES", "AI_CACHE_TTL_YEARLY_REPORT_SECONDS"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("AI_CACHE_ENABLED", "1")
    ai_cache.cache_stats.reset()
    store = _Store()
    monkeypatch.setattr(ai_cache, "lookup", store.lookup)
    monkeypatch.setattr(ai_cache, "store", store.store)
    yield store
    ai_cache.cache_stats.reset()


def _policy(**kw):
    return CachePolicy.shared("yearly_report", **kw)


class TestBypass:
    async def test_no_policy_never_touches_the_cache(self, provider, cache):
        await ai_provider.generate_text("s", "u")
        await ai_provider.generate_text("s", "u")

        assert provider.calls == 2
        assert cache.stored == []

    async def test_master_switch_off_is_the_old_behaviour(self, provider, cache, monkeypatch):
        monkeypatch.delenv("AI_CACHE_ENABLED")

        await ai_provider.generate_text("s", "u", cache=_policy())
        await ai_provider.generate_text("s", "u", cache=_policy())

        assert provider.calls == 2
        assert cache.stored == []
        assert ai_cache.cache_stats.snapshot()["misses"] == 0

    async def test_feature_not_enabled_is_bypassed(self, provider, cache, monkeypatch):
        monkeypatch.setenv("AI_CACHE_FEATURES", "prediction")
        policy = CachePolicy.for_user("chat", "u1")  # excluded by the override

        await ai_provider.generate_text("s", "u", cache=policy)
        await ai_provider.generate_text("s", "u", cache=policy)

        assert provider.calls == 2

    async def test_zero_ttl_bypasses(self, provider, cache, monkeypatch):
        monkeypatch.setenv("AI_CACHE_TTL_YEARLY_REPORT_SECONDS", "0")

        await ai_provider.generate_text("s", "u", cache=_policy())

        assert cache.stored == []


class TestHitAndMiss:
    async def test_miss_calls_the_provider_and_stores_the_answer(self, provider, cache):
        text = await ai_provider.generate_text("s", "u", model="m1", cache=_policy())

        assert text == GOOD
        assert provider.calls == 1
        assert provider.models == ["m1"]
        (row,) = cache.stored
        assert row["model"] == "m1"
        assert row["ttl"] == 30 * 86400
        assert row["policy"].feature == "yearly_report"
        stats = ai_cache.cache_stats.snapshot()
        assert (stats["misses"], stats["stores"], stats["hits"]) == (1, 1, 0)

    async def test_second_identical_call_is_served_from_the_cache(self, provider, cache):
        await ai_provider.generate_text("s", "u", cache=_policy())
        text = await ai_provider.generate_text("s", "u", cache=_policy())

        assert text == GOOD
        assert provider.calls == 1
        stats = ai_cache.cache_stats.snapshot()
        assert (stats["hits"], stats["misses"], stats["stores"]) == (1, 1, 1)

    async def test_default_model_is_part_of_the_key(self, provider, cache, monkeypatch):
        await ai_provider.generate_text("s", "u", cache=_policy())
        monkeypatch.setattr("app.config.settings.GEMINI_MODEL", "other-model")
        await ai_provider.generate_text("s", "u", cache=_policy())

        assert provider.calls == 2

    @pytest.mark.parametrize("change", ["system", "user", "model"])
    async def test_changed_request_misses(self, provider, cache, change):
        await ai_provider.generate_text("s", "u", model="m", cache=_policy())
        args = {"system": ("s2", "u", "m"), "user": ("s", "u2", "m"), "model": ("s", "u", "m2")}[change]
        await ai_provider.generate_text(args[0], args[1], model=args[2], cache=_policy())

        assert provider.calls == 2

    async def test_users_do_not_share_user_scoped_answers(self, provider, cache):
        await ai_provider.generate_text("s", "u", cache=CachePolicy.for_user("yearly_report", "alice"))
        await ai_provider.generate_text("s", "u", cache=CachePolicy.for_user("yearly_report", "bob"))
        await ai_provider.generate_text("s", "u", cache=CachePolicy.for_user("yearly_report", "alice"))

        assert provider.calls == 2  # bob missed; alice's repeat hit

    async def test_shared_answers_are_shared(self, provider, cache):
        await ai_provider.generate_text("s", "u", cache=CachePolicy.shared("prediction"))
        await ai_provider.generate_text("s", "u", cache=CachePolicy.shared("prediction"))

        assert provider.calls == 1


class TestNeverStoreBadAnswers:
    async def test_provider_failure_is_not_stored_and_not_replayed(self, provider, cache, monkeypatch):
        async def boom(**kwargs):
            raise RuntimeError("404 NOT_FOUND model")

        failing = SimpleNamespace(
            aio=SimpleNamespace(models=SimpleNamespace(generate_content=lambda **kw: boom()))
        )
        monkeypatch.setattr(ai_provider, "_get_client", lambda: failing)

        first = await ai_provider.generate_text("s", "u", cache=_policy())

        assert ai_provider.is_ai_failure(first)
        assert cache.stored == []
        assert ai_cache.cache_stats.snapshot()["skipped"] == {"failure": 1}

        # Provider recovers: the next request gets a real answer, not the outage.
        monkeypatch.setattr(ai_provider, "_get_client", lambda: SimpleNamespace(
            aio=SimpleNamespace(models=SimpleNamespace(
                generate_content=AsyncMock(return_value=SimpleNamespace(text=GOOD))
            ))
        ))
        assert await ai_provider.generate_text("s", "u", cache=_policy()) == GOOD

    async def test_missing_key_fallback_is_not_stored(self, cache, monkeypatch):
        monkeypatch.setattr(ai_provider, "_get_client", lambda: None)

        text = await ai_provider.generate_text("s", "u", cache=_policy())

        assert ai_provider.is_ai_failure(text)
        assert cache.stored == []

    async def test_empty_answer_is_not_stored(self, provider, cache):
        provider.reply = ""

        await ai_provider.generate_text("s", "u", cache=_policy())

        assert cache.stored == []
        assert ai_cache.cache_stats.snapshot()["skipped"] == {"failure": 1}

    @pytest.mark.parametrize("reply", ["plain prose", "[1, 2]", '"a string"', '{"cut off": '])
    async def test_non_object_json_is_not_stored(self, provider, cache, reply):
        provider.reply = reply

        text = await ai_provider.generate_text("s", "u", cache=_policy())

        assert text == reply  # still served to this caller
        assert cache.stored == []
        assert ai_cache.cache_stats.snapshot()["skipped"] == {"invalid_json": 1}

    async def test_answer_the_caller_rejects_is_not_stored(self, provider, cache):
        provider.reply = json.dumps({"narrative": ""})
        policy = _policy(is_usable=ai_cache.requires_json_key("narrative"))

        await ai_provider.generate_text("s", "u", cache=policy)

        assert cache.stored == []
        assert ai_cache.cache_stats.snapshot()["skipped"] == {"unusable": 1}

    async def test_a_crashing_usability_check_means_do_not_store(self, provider, cache):
        def explode(raw):
            raise RuntimeError("parser bug")

        await ai_provider.generate_text("s", "u", cache=_policy(is_usable=explode))

        assert cache.stored == []

    async def test_usable_answer_passes_the_callers_check(self, provider, cache):
        policy = _policy(is_usable=ai_cache.requires_json_key("narrative"))

        await ai_provider.generate_text("s", "u", cache=policy)

        assert len(cache.stored) == 1


class TestResilience:
    async def test_store_failure_still_serves_the_answer(self, provider, cache, monkeypatch):
        monkeypatch.setattr(ai_cache, "store", AsyncMock(return_value=False))

        text = await ai_provider.generate_text("s", "u", cache=_policy())

        assert text == GOOD
        assert ai_cache.cache_stats.snapshot()["stores"] == 0

    async def test_concurrent_identical_requests_make_one_provider_call(self, provider, cache, monkeypatch):
        gate = asyncio.Event()
        real = ai_cache.lookup

        async def slow_lookup(key):
            await gate.wait()
            return await real(key)

        monkeypatch.setattr(ai_cache, "lookup", slow_lookup)
        tasks = [
            asyncio.create_task(ai_provider.generate_text("s", "u", cache=_policy()))
            for _ in range(3)
        ]
        await asyncio.sleep(0)
        gate.set()

        assert await asyncio.gather(*tasks) == [GOOD, GOOD, GOOD]
        assert provider.calls == 1


class TestAdminStatus:
    def test_status_reports_cache_state(self, cache):
        status = ai_provider.get_ai_status()["cache"]

        assert status["enabled"] is True
        assert status["features"] == [
            "chat",
            "coffee_reading",
            "dream",
            "jaimini_reading",
            "prediction",
            "yearly_report",
        ]
        assert {"hits", "misses", "stores", "errors", "skipped"} <= set(status)

    def test_status_reports_disabled_by_default(self, monkeypatch):
        monkeypatch.delenv("AI_CACHE_ENABLED", raising=False)

        assert ai_provider.get_ai_status()["cache"]["enabled"] is False
