"""Chart essence (Phase 2A): chat sends a stored plain-language brief
instead of the full technical chart summary.

The lookup/lazy-generation/staleness/none-chart paths are covered in
test_ai_chat-style integration; these tests drive
`_chart_essence_for_chat` and `build_system_prompt` directly, with the
precomputed_results storage mocked at the function boundary.
"""
from __future__ import annotations

from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest

from app.services import chat_service, precomputed_results

pytestmark = pytest.mark.asyncio

NOW = datetime(2026, 11, 13, 12, 0, tzinfo=timezone.utc)


def _chart():
    return {
        "planets": [
            {"name": "Sun", "sign_name": "Leo", "degree_in_sign": 12.0,
             "nakshatra_name": "Magha", "pada": 2},
            {"name": "Moon", "sign_name": "Taurus", "degree_in_sign": 3.0,
             "nakshatra_name": "Krittika", "pada": 2},
            {"name": "Ascendant", "sign_name": "Scorpio", "degree_in_sign": 1.0,
             "nakshatra_name": "Vishakha", "pada": 4},
        ],
        "dashas": {"dashas": [
            {"lord": "Saturn", "start_date": "2020-01-01", "end_date": "2039-01-01",
             "antardashas": [
                 {"lord": "Mercury", "start_date": "2026-01-01", "end_date": "2028-06-01"},
             ]},
        ]},
        "kp_significators": {"10": ["Saturn", "Venus"]},
    }


def _kundli(updated_at=datetime(2026, 5, 1, tzinfo=timezone.utc)):
    return SimpleNamespace(id="k1", user_id="u1", updated_at=updated_at)


def _db_with_kundli(kundli):
    class _R:
        def __init__(self, v):
            self._v = v

        def scalar_one_or_none(self):
            return self._v

    class _DB:
        def __init__(self):
            self.calls = 0

        async def execute(self, stmt):
            self.calls += 1
            return _R(kundli)

    return _DB()


class TestEssenceLookup:
    async def test_stored_fresh_essence_is_served_without_generation(self):
        stored = SimpleNamespace(
            inputs_hash="h",
            content={"essence": "A steady, practical person."},
        )
        with (
            patch.object(precomputed_results, "get_chart_essence", AsyncMock(return_value=stored)),
            patch.object(precomputed_results, "essence_inputs_hash", AsyncMock(return_value="h")),
            patch.object(chat_service, "generate_text", AsyncMock()) as mock_gen,
        ):
            essence = await chat_service._chart_essence_for_chat(
                "k1", _chart(), _db_with_kundli(_kundli()), NOW, "u1", "FREE"
            )

        assert essence == "A steady, practical person."
        mock_gen.assert_not_awaited()

    async def test_stale_hash_regenerates_and_stores(self):
        stored = SimpleNamespace(inputs_hash="old", content={"essence": "old text"})
        with (
            patch.object(precomputed_results, "get_chart_essence", AsyncMock(return_value=stored)),
            patch.object(precomputed_results, "essence_inputs_hash", AsyncMock(return_value="new")),
            patch.object(chat_service, "generate_text", AsyncMock(return_value='{"essence": "fresh brief"}')),
            patch.object(precomputed_results, "store_chart_essence", AsyncMock()) as mock_store,
        ):
            essence = await chat_service._chart_essence_for_chat(
                "k1", _chart(), _db_with_kundli(_kundli()), NOW, "u1", "FREE"
            )

        assert essence == "fresh brief"
        mock_store.assert_awaited_once()
        assert mock_store.await_args.kwargs["essence"] == "fresh brief"

    async def test_no_stored_row_generates_once_and_stores(self):
        with (
            patch.object(precomputed_results, "get_chart_essence", AsyncMock(return_value=None)),
            patch.object(precomputed_results, "essence_inputs_hash", AsyncMock(return_value="h")),
            patch.object(chat_service, "generate_text", AsyncMock(return_value='{"essence": "brief"}')),
            patch.object(precomputed_results, "store_chart_essence", AsyncMock()) as mock_store,
        ):
            essence = await chat_service._chart_essence_for_chat(
                "k1", _chart(), _db_with_kundli(_kundli()), NOW, "u1", "FREE"
            )

        assert essence == "brief"
        mock_store.assert_awaited_once()

    async def test_generation_uses_the_lite_model(self):
        with (
            patch.object(precomputed_results, "get_chart_essence", AsyncMock(return_value=None)),
            patch.object(precomputed_results, "essence_inputs_hash", AsyncMock(return_value="h")),
            patch.object(chat_service, "generate_text", AsyncMock(return_value='{"essence": "b"}')) as mock_gen,
            patch.object(precomputed_results, "store_chart_essence", AsyncMock()),
        ):
            await chat_service._chart_essence_for_chat(
                "k1", _chart(), _db_with_kundli(_kundli()), NOW, "u1", "PREMIUM"
            )

        assert mock_gen.await_args.kwargs["model"] == chat_service.settings.GEMINI_MODEL

    async def test_unusable_generation_returns_none_and_stores_nothing(self):
        for raw in ("", precomputed_results.FALLBACK_MARKER + "\n{}", "not json",
                    '{"essence": ""}', '{"other": "x"}', '{"essence": ' + "x" * 3000 + '}'):
            with (
                patch.object(precomputed_results, "get_chart_essence", AsyncMock(return_value=None)),
                patch.object(precomputed_results, "essence_inputs_hash", AsyncMock(return_value="h")),
                patch.object(chat_service, "generate_text", AsyncMock(return_value=raw)),
                patch.object(precomputed_results, "store_chart_essence", AsyncMock()) as mock_store,
            ):
                essence = await chat_service._chart_essence_for_chat(
                    "k1", _chart(), _db_with_kundli(_kundli()), NOW, "u1", "FREE"
                )

            assert essence is None, raw[:40]
            mock_store.assert_not_awaited()

    async def test_lookup_failure_falls_back_to_none(self):
        with patch.object(
            precomputed_results, "get_chart_essence",
            AsyncMock(side_effect=RuntimeError("db down")),
        ):
            essence = await chat_service._chart_essence_for_chat(
                "k1", _chart(), _db_with_kundli(_kundli()), NOW, "u1", "FREE"
            )

        assert essence is None


class TestPromptWithEssence:
    def test_essence_replaces_the_technical_summary(self):
        prompt = chat_service.build_system_prompt(
            "Sun: Leo 12.00° in nakshatra Magha (pada 2)",
            None,
            "holistic",
            chart_essence="A steady, practical person.",
            current_period_line="The customer's current long-term period is the Saturn Mercury stretch (as of today).",
        )

        assert "A steady, practical person." in prompt
        assert "Sun: Leo" not in prompt  # technical summary replaced
        assert "Saturn Mercury stretch" in prompt  # per-turn period appended
        assert "do not quote it verbatim" in prompt

    def test_no_essence_keeps_the_technical_summary(self):
        prompt = chat_service.build_system_prompt("Sun: Leo 12.00°", None, "holistic")

        assert "Sun: Leo" in prompt

    def test_essence_with_thinking_rules_context(self):
        prompt = chat_service.build_system_prompt(
            None,
            "Rules: gajakesari — Jupiter with Moon.",
            "holistic",
            chart_essence="Brief.",
            current_period_line="Period line.",
        )

        assert "Brief." in prompt
        assert "gajakesari" in prompt

    def test_period_line_only_with_essence(self):
        prompt = chat_service.build_system_prompt(
            "Sun: Leo", None, "holistic",
            current_period_line="Period line.",
        )

        assert "Period line." not in prompt  # summary path already carries dasha
