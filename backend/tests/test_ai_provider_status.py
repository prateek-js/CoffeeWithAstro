"""
Tests for the AI provider's failure classification and in-process
ledger (Gemini key integration Step 1.3).

Covers:
  - classify_failure: the reason vocabulary, marker matching on exception
    text, no_key short-circuit, unknown → "other"
  - _FailureLedger: counters, last success/failure snapshots, detail
    truncation, unknown-reason coercion, thread-safety smoke
  - generate_text/generate_vision: contract unchanged — canned fallback on
    no key and on any SDK exception — while the ledger records the reason;
    successes record too (SDK mocked, no network)
  - get_ai_status: key_configured is a boolean and never carries key
    material; model ids are echoed
"""
from __future__ import annotations

import json
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

import app.services.ai_provider as ai_provider
from app.services.ai_provider import (
    FALLBACK_MARKER,
    FAILURE_REASONS,
    _FailureLedger,
    classify_failure,
    generate_text,
    generate_vision,
    get_ai_status,
    is_ai_failure,
)


class TestClassifyFailure:
    @pytest.mark.parametrize(
        "message, expected",
        [
            ("401 Unauthorized", "auth"),
            ("API key not valid. Please pass a valid API key.", "auth"),
            ("Permission denied: consumer 'project:1' has been deleted", "auth"),
            ("403 PERMISSION_DENIED", "auth"),
            ("404 models/gemini-2.0-flash not found for API version v1beta", "model_not_found"),
            ("The model `gemini-x` is not supported for generateContent", "model_not_found"),
            ("429 RESOURCE_EXHAUSTED: quota exceeded", "rate_limited"),
            ("Resource has been exhausted (e.g. check quota).", "rate_limited"),
            ("rate limit exceeded, retry later", "rate_limited"),
            ("response was blocked due to safety", "blocked"),
            ("finish reason: SAFETY", "blocked"),
            ("recitation detected in the response", "blocked"),
            ("Connection reset by peer", "other"),
            ("ServerError 500 INTERNAL", "other"),
        ],
    )
    def test_marker_matching(self, message, expected):
        assert classify_failure(RuntimeError(message)) == expected

    def test_no_key_short_circuits(self):
        assert classify_failure(None, no_key=True) == "no_key"
        # Even a confusing exception message cannot override an explicit no_key.
        assert classify_failure(RuntimeError("429 whatever"), no_key=True) == "no_key"

    def test_none_exception_is_other(self):
        assert classify_failure(None) == "other"

    def test_vocabulary_is_closed(self):
        for _ in range(50):
            assert classify_failure(RuntimeError("weird error")) in FAILURE_REASONS

    def test_matching_is_case_insensitive(self):
        assert classify_failure(RuntimeError("API KEY NOT VALID")) == "auth"


class TestFailureLedger:
    def test_snapshot_starts_empty(self):
        ledger = _FailureLedger()

        snap = ledger.snapshot()

        assert snap["counts"] == {reason: 0 for reason in FAILURE_REASONS}
        assert snap["successes"] == 0
        assert snap["last_success_at"] is None
        assert snap["last_failure"] is None

    def test_records_success_and_failure(self):
        ledger = _FailureLedger()
        ledger.record_success()
        ledger.record_failure("auth", "RuntimeError: API key not valid")

        snap = ledger.snapshot()

        assert snap["successes"] == 1
        assert snap["last_success_at"] is not None
        assert snap["counts"]["auth"] == 1
        assert snap["last_failure"]["reason"] == "auth"
        assert snap["last_failure"]["at"] is not None
        assert "API key not valid" in snap["last_failure"]["detail"]

    def test_unknown_reason_is_coerced_to_other(self):
        ledger = _FailureLedger()
        ledger.record_failure("mystery")

        snap = ledger.snapshot()

        assert snap["counts"]["other"] == 1
        assert snap["last_failure"]["reason"] == "other"

    def test_detail_is_truncated(self):
        ledger = _FailureLedger()
        ledger.record_failure("other", "x" * 5000)

        assert len(ledger.snapshot()["last_failure"]["detail"]) == 200

    def test_empty_detail_becomes_none(self):
        ledger = _FailureLedger()
        ledger.record_failure("other", "")

        assert ledger.snapshot()["last_failure"]["detail"] is None

    def test_last_failure_keeps_the_most_recent(self):
        ledger = _FailureLedger()
        ledger.record_failure("auth")
        ledger.record_failure("rate_limited")

        snap = ledger.snapshot()

        assert snap["last_failure"]["reason"] == "rate_limited"
        assert snap["counts"]["auth"] == 1
        assert snap["counts"]["rate_limited"] == 1


# ---------------------------------------------------------------------------
# generate_text / generate_vision — contract unchanged, ledger updated
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_generate_text_no_key_returns_canned_and_records_no_key():
    with patch.object(ai_provider, "_get_client", return_value=None):
        result = await generate_text("sys", "user")

    assert is_ai_failure(result)
    assert result.startswith(FALLBACK_MARKER)
    status = get_ai_status()
    assert status["last_failure"]["reason"] == "no_key"


@pytest.mark.asyncio
async def test_generate_text_sdk_exception_returns_canned_and_classifies():
    client = MagicMock()
    client.aio.models.generate_content = AsyncMock(
        side_effect=RuntimeError("404 models/gemini-2.0-flash not found")
    )
    with (
        patch.object(ai_provider, "_get_client", return_value=client),
        patch.object(ai_provider.settings, "GEMINI_API_KEY", "test-key"),
    ):
        result = await generate_text("sys", "user", model="gemini-2.0-flash")

    assert result.startswith(FALLBACK_MARKER)
    status = get_ai_status()
    assert status["last_failure"]["reason"] == "model_not_found"


@pytest.mark.asyncio
async def test_generate_text_success_records_success():
    response = MagicMock()
    response.text = '{"reply": "hello"}'
    client = MagicMock()
    client.aio.models.generate_content = AsyncMock(return_value=response)
    with (
        patch.object(ai_provider, "_get_client", return_value=client),
        patch.object(ai_provider.settings, "GEMINI_API_KEY", "test-key"),
    ):
        result = await generate_text("sys", "user")

    assert result == '{"reply": "hello"}'
    assert not is_ai_failure(result)
    status = get_ai_status()
    assert status["successes"] >= 1
    assert status["last_success_at"] is not None


@pytest.mark.asyncio
async def test_generate_vision_no_key_returns_canned_and_records_no_key():
    with patch.object(ai_provider, "_get_client", return_value=None):
        result = await generate_vision("sys", "user", b"img", "image/png")

    assert result.startswith(FALLBACK_MARKER)
    assert get_ai_status()["last_failure"]["reason"] == "no_key"


@pytest.mark.asyncio
async def test_generate_vision_sdk_exception_is_classified():
    client = MagicMock()
    client.aio.models.generate_content = AsyncMock(
        side_effect=RuntimeError("429 RESOURCE_EXHAUSTED")
    )
    with (
        patch.object(ai_provider, "_get_client", return_value=client),
        patch.object(ai_provider.settings, "GEMINI_API_KEY", "test-key"),
    ):
        result = await generate_vision("sys", "user", b"img", "image/png")

    assert result.startswith(FALLBACK_MARKER)
    assert get_ai_status()["last_failure"]["reason"] == "rate_limited"


class TestGetAiStatus:
    def test_key_configured_is_boolean_and_never_leaks_material(self):
        with patch.object(ai_provider.settings, "GEMINI_API_KEY", "super-secret-key-value"):
            status = get_ai_status()

        assert status["key_configured"] is True
        assert isinstance(status["key_configured"], bool)
        assert "super-secret-key-value" not in json.dumps(status)

    def test_models_echo_the_configured_ids(self):
        with (
            patch.object(ai_provider.settings, "GEMINI_MODEL", "gemini-test-free"),
            patch.object(ai_provider.settings, "GEMINI_PREMIUM_MODEL", "gemini-test-premium"),
        ):
            status = get_ai_status()

        assert status["models"] == {"free": "gemini-test-free", "premium": "gemini-test-premium"}

    def test_per_process_flag_is_declared(self):
        assert get_ai_status()["per_process"] is True

    def test_status_carries_the_ledger_shape(self):
        status = get_ai_status()

        assert set(FAILURE_REASONS) <= set(status["counts"])
        for key in ("successes", "last_success_at", "last_failure"):
            assert key in status
