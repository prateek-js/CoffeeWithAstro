"""
Tests for app.services.ai_provider (Task 30).

Conventions follow the other backend test modules (test_subscription.py,
test_rules.py): lightweight fake doubles + unittest.mock, no live network.

The Gemini client is mocked at the module's `_client` attribute (the lazy
singleton `_get_client` hands back), so no real SDK/network traffic occurs.
"""
from __future__ import annotations

import json
from unittest.mock import AsyncMock, MagicMock

import pytest

from app.services import ai_provider

pytestmark = pytest.mark.asyncio


@pytest.fixture(autouse=True)
def reset_client_singleton(monkeypatch):
    """Isolate tests from any real client and from settings state."""
    monkeypatch.setattr(ai_provider, "_client", None)
    yield
    ai_provider._client = None


class _FakeGeminiClient:
    """Fake for `google.genai.Client` covering only the aio.models surface."""

    def __init__(self, response_text: str = '{"ok": true}'):
        self.aio = MagicMock()
        self.aio.models = MagicMock()
        self.aio.models.generate_content = AsyncMock(return_value=self._response(response_text))

    @staticmethod
    def _response(text: str) -> MagicMock:
        response = MagicMock()
        response.text = text
        return response


# ---------------------------------------------------------------------------
# generate_text
# ---------------------------------------------------------------------------


class TestGenerateText:
    async def test_calls_gemini_when_api_key_set(self, monkeypatch):
        monkeypatch.setattr(ai_provider.settings, "GEMINI_API_KEY", "test-key")
        fake = _FakeGeminiClient('{"reply": "hello"}')
        monkeypatch.setattr(ai_provider, "_client", fake)

        result = await ai_provider.generate_text("system prompt", "user prompt")

        assert result == '{"reply": "hello"}'
        fake.aio.models.generate_content.assert_awaited_once()
        kwargs = fake.aio.models.generate_content.await_args.kwargs
        assert kwargs["contents"] == "user prompt"
        assert kwargs["config"]["response_mime_type"] == "application/json"
        assert kwargs["config"]["system_instruction"] == "system prompt"

    async def test_returns_canned_fallback_without_api_key(self, monkeypatch):
        monkeypatch.setattr(ai_provider.settings, "GEMINI_API_KEY", "")

        result = await ai_provider.generate_text("system prompt", "user prompt")

        assert ai_provider.FALLBACK_MARKER in result
        assert json.loads(result.split("\n", 1)[1])["fallback"] is True

    async def test_falls_back_when_api_call_raises(self, monkeypatch):
        monkeypatch.setattr(ai_provider.settings, "GEMINI_API_KEY", "test-key")
        fake = _FakeGeminiClient()
        fake.aio.models.generate_content = AsyncMock(side_effect=RuntimeError("boom"))
        monkeypatch.setattr(ai_provider, "_client", fake)

        result = await ai_provider.generate_text("s", "u")

        assert ai_provider.FALLBACK_MARKER in result


# ---------------------------------------------------------------------------
# generate_vision
# ---------------------------------------------------------------------------


class TestGenerateVision:
    async def test_calls_gemini_with_image_part_when_api_key_set(self, monkeypatch):
        monkeypatch.setattr(ai_provider.settings, "GEMINI_API_KEY", "test-key")
        fake = _FakeGeminiClient('{"symbols": []}')
        monkeypatch.setattr(ai_provider, "_client", fake)

        result = await ai_provider.generate_vision("s", "u", b"fakebytes", "image/jpeg")

        assert result == '{"symbols": []}'
        kwargs = fake.aio.models.generate_content.await_args.kwargs
        contents = kwargs["contents"]
        assert contents[0] == "u"
        assert contents[1].inline_data.data == b"fakebytes"
        assert contents[1].inline_data.mime_type == "image/jpeg"

    async def test_returns_canned_fallback_without_api_key(self, monkeypatch):
        monkeypatch.setattr(ai_provider.settings, "GEMINI_API_KEY", "")

        result = await ai_provider.generate_vision("s", "u", b"img", "image/png")

        assert ai_provider.FALLBACK_MARKER in result
        payload = json.loads(result.split("\n", 1)[1])
        assert payload["fallback"] is True
        assert "symbols" in payload

    async def test_falls_back_when_api_call_raises(self, monkeypatch):
        monkeypatch.setattr(ai_provider.settings, "GEMINI_API_KEY", "test-key")
        fake = _FakeGeminiClient()
        fake.aio.models.generate_content = AsyncMock(side_effect=RuntimeError("boom"))
        monkeypatch.setattr(ai_provider, "_client", fake)

        result = await ai_provider.generate_vision("s", "u", b"img", "image/png")

        assert ai_provider.FALLBACK_MARKER in result
