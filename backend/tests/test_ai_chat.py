"""
Tests for the Barista Chat service (app/services/chat_service.py) and the
POST /ai/chat endpoint (app/routers/ai_chat.py).

Covers the Task 31 acceptance criteria:
  - ownership enforcement (403 non-owner, 404 missing kundli)
  - quota exhaustion short-circuits BEFORE the (mocked) AI call
  - a successful call returns {reply, free_questions_remaining, token_balance}
  - the system prompt contains real chart data, not placeholder text

AI calls are mocked via ai_provider.generate_text; quota is mocked via
ai_quota.check_and_consume_quota so tests are independent of DB quota state.
"""
from __future__ import annotations

from datetime import datetime
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from app.astro.vedic import compute_vimshottari_dasha
from app.services.ai_quota import QuotaResult
from tests.conftest import (
    clear_app_overrides,
    make_authenticated_user,
    make_kundli,
    override_app_dependencies,
)


def _real_dasha_tree() -> dict:
    """
    Build a genuine Vimshottari dasha tree via compute_vimshottari_dasha
    (Nehru's chart: Moon at 108.2030° → Ashlesha), in the exact wrapper shape
    chart_service.generate_chart puts under chart["dashas"]: {"dashas": [...]}.
    Using the real producer shape locks the chart contract so a regression in
    either the producer or the consumer fails loudly here.
    """
    return compute_vimshottari_dasha(
        108.2030, datetime(1889, 11, 14, 18, 14, 50, tzinfo=None)
    )


# ---------------------------------------------------------------------------
# Service-level tests (get_barista_reply)
# ---------------------------------------------------------------------------

class TestGetBaristaReply:
    """Service-level tests with mocked chart, quota, and AI provider."""

    def _make_db(self):
        db = AsyncMock()
        return db

    @pytest.mark.asyncio
    async def test_returns_reply_and_updated_quota_state(self):
        from app.services import chat_service

        fake_chart = {
            "planets": [
                {
                    "name": "Sun",
                    "sign_name": "Scorpio",
                    "degree_in_sign": 28.33,
                    "nakshatra_name": "Jyeshtha",
                    "pada": 4,
                },
                {
                    "name": "Moon",
                    "sign_name": "Leo",
                    "degree_in_sign": 10.5,
                    "nakshatra_name": "Magha",
                    "pada": 1,
                },
                {
                    "name": "Ascendant",
                    "sign_name": "Libra",
                    "degree_in_sign": 5.0,
                    "nakshatra_name": "Chitra",
                    "pada": 3,
                },
            ],
            "dashas": _real_dasha_tree(),
            "kp_significators": {"1": ["Sun", "Mars"], "10": ["Venus"]},
        }
        quota = QuotaResult(free_questions_remaining=7, token_balance=42)

        with (
            patch.object(
                chat_service, "check_and_consume_quota", new_callable=AsyncMock,
                return_value=quota,
            ) as mock_quota,
            patch.object(
                chat_service, "generate_chart", new_callable=AsyncMock,
                return_value=fake_chart,
            ) as mock_chart,
            patch.object(
                chat_service, "generate_text", new_callable=AsyncMock,
                return_value='{"reply": "Here is your reading, friend."}',
            ) as mock_generate,
        ):
            result = await chat_service.get_barista_reply(
                kundli_id="k-1",
                message="What does my chart say about work?",
                conversation_history=None,
                user_id="test-user-id",
                db=self._make_db(),
                now=datetime(2026, 1, 1, 6, 0, 0),
                tier="PREMIUM",
            )

        assert result["reply"] == "Here is your reading, friend."
        assert result["free_questions_remaining"] == 7
        assert result["token_balance"] == 42

        # Quota consumed before chart resolution and the AI call.
        assert mock_quota.await_count == 1
        assert mock_chart.await_count == 1
        assert mock_generate.await_count == 1

        # The system prompt must carry real chart data, not placeholders.
        system_prompt = mock_generate.await_args.args[0]
        assert "Scorpio" in system_prompt
        assert "Jyeshtha" in system_prompt
        assert "Leo" in system_prompt
        assert "Magha" in system_prompt
        assert "Libra" in system_prompt
        assert "Barista" in system_prompt
        # KP significators resolved from the real chart.
        assert "Sun, Mars" in system_prompt or "Sun, Mars" in str(system_prompt)

        # Chat answers are per-user (the cache itself is opt-in for chat).
        policy = mock_generate.await_args.kwargs["cache"]
        assert (policy.feature, policy.scope, policy.user_id) == ("chat", "user", "test-user-id")
        assert policy.is_usable('{"reply": "Hello"}') is True
        assert policy.is_usable('{"other": "x"}') is False

    @pytest.mark.asyncio
    async def test_quota_exhausted_short_circuits_before_ai_call(self):
        from fastapi import HTTPException

        from app.services import chat_service

        with (
            patch.object(
                chat_service, "check_and_consume_quota", new_callable=AsyncMock,
                side_effect=HTTPException(
                    status_code=402, detail={"error": "quota_exhausted"}
                ),
            ) as mock_quota,
            patch.object(
                chat_service, "generate_chart", new_callable=AsyncMock
            ) as mock_chart,
            patch.object(
                chat_service, "generate_text", new_callable=AsyncMock
            ) as mock_generate,
        ):
            with pytest.raises(HTTPException) as exc_info:
                await chat_service.get_barista_reply(
                    kundli_id="k-1",
                    message="hi",
                    conversation_history=None,
                    user_id="test-user-id",
                    db=self._make_db(),
                    tier="PREMIUM",
                )

        assert exc_info.value.status_code == 402
        assert exc_info.value.detail == {"error": "quota_exhausted"}
        # No chart resolution and no AI provider call happened.
        assert mock_chart.await_count == 0
        assert mock_generate.await_count == 0

    @pytest.mark.asyncio
    async def test_non_json_model_output_is_served_as_raw_text(self):
        from app.services import chat_service

        fake_chart = {
            "planets": [
                {"name": "Sun", "sign_name": "Aries", "degree_in_sign": 1.0,
                 "nakshatra_name": "Ashwini", "pada": 1},
            ],
            "dashas": [],
            "kp_significators": {},
        }
        with (
            patch.object(
                chat_service, "check_and_consume_quota", new_callable=AsyncMock,
                return_value=QuotaResult(free_questions_remaining=0, token_balance=5),
            ),
            patch.object(
                chat_service, "generate_chart", new_callable=AsyncMock,
                return_value=fake_chart,
            ),
            patch.object(
                chat_service, "generate_text", new_callable=AsyncMock,
                return_value="plain text, not JSON",
            ),
        ):
            result = await chat_service.get_barista_reply(
                kundli_id="k-1",
                message="hi",
                conversation_history=None,
                user_id="test-user-id",
                db=self._make_db(),
                tier="PREMIUM",
            )

        assert result["reply"] == "plain text, not JSON"

    @pytest.mark.asyncio
    async def test_canned_fallback_output_refunds_quota(self):
        from app.services import chat_service
        from app.services.ai_provider import FALLBACK_MARKER

        canned = FALLBACK_MARKER + '\n{"fallback": true, "reply": "unavailable"}'
        fake_chart = {"planets": [], "dashas": [], "kp_significators": {}}
        with (
            patch.object(
                chat_service, "check_and_consume_quota", new_callable=AsyncMock,
                return_value=QuotaResult(free_questions_remaining=0, token_balance=5),
            ) as mock_quota,
            patch.object(
                chat_service, "generate_chart", new_callable=AsyncMock,
                return_value=fake_chart,
            ),
            patch.object(
                chat_service, "generate_text", new_callable=AsyncMock,
                return_value=canned,
            ) as mock_generate,
            patch.object(
                chat_service, "refund_quota", new_callable=AsyncMock,
            ) as mock_refund,
        ):
            result = await chat_service.get_barista_reply(
                kundli_id="k-1",
                message="hi",
                conversation_history=None,
                user_id="test-user-id",
                db=self._make_db(),
                tier="PREMIUM",
            )

        # The degraded response is still served (shape holds)…
        assert FALLBACK_MARKER in result["reply"]
        # …but the charge was reversed with the same user identity.
        mock_refund.assert_awaited_once()
        args, kwargs = mock_refund.await_args
        assert args[0] == "test-user-id"
        assert kwargs.get("feature", "chat") == "chat"
        # Consume-then-refund ordering.
        assert mock_quota.await_count == 1
        assert mock_generate.await_count == 1

    @pytest.mark.asyncio
    async def test_empty_provider_output_refunds_quota(self):
        from app.services import chat_service

        fake_chart = {"planets": [], "dashas": [], "kp_significators": {}}
        with (
            patch.object(
                chat_service, "check_and_consume_quota", new_callable=AsyncMock,
                return_value=QuotaResult(free_questions_remaining=0, token_balance=5),
            ),
            patch.object(
                chat_service, "generate_chart", new_callable=AsyncMock,
                return_value=fake_chart,
            ),
            patch.object(
                chat_service, "generate_text", new_callable=AsyncMock,
                return_value="",
            ),
            patch.object(
                chat_service, "refund_quota", new_callable=AsyncMock,
            ) as mock_refund,
        ):
            await chat_service.get_barista_reply(
                kundli_id="k-1",
                message="hi",
                conversation_history=None,
                user_id="test-user-id",
                db=self._make_db(),
                tier="PREMIUM",
            )

        mock_refund.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_successful_reply_does_not_refund(self):
        from app.services import chat_service

        fake_chart = {"planets": [], "dashas": [], "kp_significators": {}}
        with (
            patch.object(
                chat_service, "check_and_consume_quota", new_callable=AsyncMock,
                return_value=QuotaResult(free_questions_remaining=0, token_balance=5),
            ),
            patch.object(
                chat_service, "generate_chart", new_callable=AsyncMock,
                return_value=fake_chart,
            ),
            patch.object(
                chat_service, "generate_text", new_callable=AsyncMock,
                return_value='{"reply": "A strong brew."}',
            ),
            patch.object(
                chat_service, "refund_quota", new_callable=AsyncMock,
            ) as mock_refund,
        ):
            await chat_service.get_barista_reply(
                kundli_id="k-1",
                message="hi",
                conversation_history=None,
                user_id="test-user-id",
                db=self._make_db(),
                tier="PREMIUM",
            )

        mock_refund.assert_not_awaited()

    @pytest.mark.asyncio
    async def test_user_prompt_includes_conversation_history(self):
        from app.services import chat_service

        fake_chart = {"planets": [], "dashas": [], "kp_significators": {}}
        history = [
            {"role": "user", "content": "first question"},
            {"role": "assistant", "content": "first answer"},
        ]
        with (
            patch.object(
                chat_service, "check_and_consume_quota", new_callable=AsyncMock,
                return_value=QuotaResult(free_questions_remaining=0, token_balance=5),
            ),
            patch.object(
                chat_service, "generate_chart", new_callable=AsyncMock,
                return_value=fake_chart,
            ),
            patch.object(
                chat_service, "generate_text", new_callable=AsyncMock,
                return_value='{"reply": "ok"}',
            ) as mock_generate,
        ):
            await chat_service.get_barista_reply(
                kundli_id="k-1",
                message="second question",
                conversation_history=history,
                user_id="test-user-id",
                db=self._make_db(),
                tier="PREMIUM",
            )

        import json

        user_prompt = mock_generate.await_args.args[1]
        payload = json.loads(user_prompt)
        assert payload["message"] == "second question"
        assert payload["conversation_history"][0]["content"] == "first question"
        assert payload["conversation_history"][1]["role"] == "assistant"

    @pytest.mark.asyncio
    async def test_thinking_mode_uses_premium_model_instant_uses_default(self):
        """TASK-022: the model actually sent to the provider must differ by
        mode — mode="thinking" (premium-only) selects GEMINI_PREMIUM_MODEL,
        mode="instant" selects the default GEMINI_MODEL."""
        from app.config import settings
        from app.services import chat_service

        fake_chart = {"planets": [], "dashas": {"dashas": []}, "kp_significators": {}}

        async def _call(mode: str, tier: str) -> str:
            with (
                patch.object(
                    chat_service, "check_and_consume_quota", new_callable=AsyncMock,
                    return_value=QuotaResult(free_questions_remaining=0, token_balance=5),
                ),
                patch.object(
                    chat_service, "generate_chart", new_callable=AsyncMock,
                    return_value=fake_chart,
                ),
                patch.object(
                    chat_service, "generate_text", new_callable=AsyncMock,
                    return_value='{"reply": "ok"}',
                ) as mock_generate,
            ):
                await chat_service.get_barista_reply(
                    kundli_id="k-1",
                    message="hi",
                    conversation_history=None,
                    user_id="test-user-id",
                    db=self._make_db(),
                    mode=mode,
                    tier=tier,
                )
            return mock_generate.await_args.kwargs["model"]

        instant_model = await _call("instant", "PREMIUM")
        thinking_model = await _call("thinking", "PREMIUM")

        assert instant_model == settings.GEMINI_MODEL
        assert thinking_model == settings.GEMINI_PREMIUM_MODEL
        assert instant_model != thinking_model

    @pytest.mark.asyncio
    async def test_generic_chat_without_kundli_id_skips_chart_and_forces_holistic(self):
        """TASK-023: omitting kundli_id runs the generic Assistant chat — no
        chart resolution, persona forced to holistic, FREE tier allowed."""
        from app.services import chat_service

        quota = QuotaResult(free_questions_remaining=9, token_balance=0)
        with (
            patch.object(
                chat_service, "check_and_consume_quota", new_callable=AsyncMock,
                return_value=quota,
            ) as mock_quota,
            patch.object(
                chat_service, "generate_chart", new_callable=AsyncMock,
            ) as mock_chart,
            patch.object(
                chat_service, "generate_text", new_callable=AsyncMock,
                return_value='{"reply": "Let\'s talk generally."}',
            ) as mock_generate,
        ):
            result = await chat_service.get_barista_reply(
                kundli_id=None,
                message="What's a good general reading approach?",
                conversation_history=None,
                user_id="test-user-id",
                db=self._make_db(),
                tier="FREE",
                persona="vedic_kundli",
            )

        assert result["reply"] == "Let's talk generally."
        assert result["persona"] == "holistic"
        assert result["free_questions_remaining"] == 9

        # No chart resolution for the generic chat, but quota is still
        # consumed from the shared free-question counter.
        assert mock_chart.await_count == 0
        assert mock_quota.await_count == 1

        system_prompt = mock_generate.await_args.args[0]
        assert "not tied to any specific birth chart" in system_prompt

    @pytest.mark.asyncio
    async def test_free_user_blocked_on_kundli_scoped_chat_quota_untouched(self):
        """TASK-023: a non-PREMIUM caller passing kundli_id is rejected
        before quota is touched — they are never charged for a chat they
        cannot use."""
        from app.services import chat_service

        with patch.object(
            chat_service, "check_and_consume_quota", new_callable=AsyncMock,
        ) as mock_quota:
            with pytest.raises(chat_service.PremiumRequiredError):
                await chat_service.get_barista_reply(
                    kundli_id="k-1",
                    message="hi",
                    conversation_history=None,
                    user_id="test-user-id",
                    db=self._make_db(),
                    tier="FREE",
                )

        assert mock_quota.await_count == 0

    @pytest.mark.asyncio
    async def test_free_user_kundli_plus_thinking_reports_premium_not_thinking(self):
        """2026-10 review fix (gate ordering): a FREE user sending
        kundli_id + mode="thinking" violates both the per-kundli gate and
        the Thinking gate — the per-kundli one (broader) must win, so they
        get PremiumRequiredError, not ThinkingUpgradeRequiredError."""
        from app.services import chat_service

        with pytest.raises(chat_service.PremiumRequiredError):
            await chat_service.get_barista_reply(
                kundli_id="k-1",
                message="hi",
                conversation_history=None,
                user_id="test-user-id",
                db=self._make_db(),
                tier="FREE",
                mode="thinking",
            )


# ---------------------------------------------------------------------------
# Prompt-construction unit tests
# ---------------------------------------------------------------------------

class TestPromptConstruction:
    def test_summarize_chart_includes_sun_moon_ascendant_dasha_and_kp(self):
        from datetime import timezone

        from app.services.chat_service import _summarize_chart

        # The dashas fixture is a REAL compute_vimshottari_dasha tree in the
        # exact wrapper shape chart_service.generate_chart produces — this
        # locks the chart contract (a regression in either side fails here).
        tree = _real_dasha_tree()
        # Cross-check the tree against the producer's own contract: a wrapper
        # dict of 9 mahadashas, each with nested antardashas.
        assert set(tree.keys()) == {"dashas"}
        assert len(tree["dashas"]) == 9
        assert all(entry.get("antardashas") for entry in tree["dashas"])

        chart = {
            "planets": [
                {"name": "Sun", "sign_name": "Scorpio", "degree_in_sign": 28.33,
                 "nakshatra_name": "Jyeshtha", "pada": 4},
                {"name": "Moon", "sign_name": "Leo", "degree_in_sign": 10.5,
                 "nakshatra_name": "Magha", "pada": 1},
                {"name": "Ascendant", "sign_name": "Libra", "degree_in_sign": 5.0,
                 "nakshatra_name": "Chitra", "pada": 3},
            ],
            "dashas": tree,
            "kp_significators": {"10": ["Sun", "Mars", "Venus"], "1": ["Moon"]},
        }

        summary = _summarize_chart(chart, datetime(2026, 8, 1, tzinfo=timezone.utc))

        assert "Sun: Scorpio" in summary
        assert "Jyeshtha" in summary
        assert "Moon: Leo" in summary
        assert "Magha" in summary
        assert "Ascendant: Libra" in summary
        # From the real Nehru tree: at 2026-08-01 the active period is
        # Saturn Mahadasha, Jupiter Antardasha (verified against
        # compute_vimshottari_dasha's own output).
        assert "Saturn Mahadasha" in summary
        assert "Jupiter Antardasha" in summary
        # Strongest house first among top-3 KP significators.
        assert "house 10: Sun, Mars, Venus" in summary

    def test_summarize_chart_handles_missing_or_empty_dashas(self):
        from datetime import timezone

        from app.services.chat_service import _summarize_chart

        # Empty wrapper dict and absent key must both degrade to "not
        # available" rather than crash (mirrors the real pipeline's fallback).
        for chart in (
            {"planets": [], "dashas": {"dashas": []}, "kp_significators": {}},
            {"planets": [], "kp_significators": {}},
        ):
            summary = _summarize_chart(
                chart, datetime(2026, 8, 1, tzinfo=timezone.utc)
            )
            assert "Current Vimshottari dasha: not available" in summary

    def test_parse_reply_handles_fallback_canned_text(self):
        from app.services.ai_provider import FALLBACK_MARKER
        from app.services.chat_service import _parse_reply

        canned = FALLBACK_MARKER + '\n{"fallback": true, "reply": "machine"}'
        parsed = _parse_reply(canned)
        # The marker prefix survives (callers can detect degradation) and the
        # canned reply text is present in the served reply.
        assert FALLBACK_MARKER in parsed
        assert "machine" in parsed

    def test_parse_reply_handles_empty_and_garbage(self):
        from app.services.chat_service import _parse_reply

        assert _parse_reply("") != ""
        assert _parse_reply("}}}not json") == "}}}not json"


# ---------------------------------------------------------------------------
# TASK-007: persona modes (independent of instant/thinking mode)
# ---------------------------------------------------------------------------

class TestPersonaFraming:
    """Persona axis (TASK-007): the correct framing fragment must be
    selected per persona and must be independent of the mode axis."""

    @pytest.mark.asyncio
    async def _chat_async(self, persona, mode="instant", tier="PREMIUM"):
        from app.services import chat_service

        with (
            patch.object(
                chat_service, "check_and_consume_quota", new_callable=AsyncMock,
                return_value=QuotaResult(free_questions_remaining=7, token_balance=42),
            ),
            patch.object(
                chat_service, "generate_chart", new_callable=AsyncMock,
                return_value={"planets": [], "dashas": {"dashas": []}, "kp_significators": {}},
            ),
            patch.object(
                chat_service, "generate_text", new_callable=AsyncMock,
                return_value='{"reply": "ok"}',
            ) as mock_generate,
        ):
            result = await chat_service.get_barista_reply(
                kundli_id="k-1",
                message="hello",
                conversation_history=None,
                user_id="test-user-id",
                db=AsyncMock(),
                now=datetime(2026, 1, 1, 6, 0, 0),
                mode=mode,
                tier=tier,
                persona=persona,
            )
        system_prompt = mock_generate.await_args.args[0]
        return result, system_prompt

    @pytest.mark.asyncio
    async def test_default_persona_is_holistic(self):
        _, prompt = await self._chat_async("holistic")
        assert "WHOLE-PICTURE" in prompt
        assert "CHART MECHANICS" not in prompt
        assert "COFFEE RITUAL" not in prompt

    @pytest.mark.asyncio
    async def test_vedic_kundli_selects_mechanics_framing(self):
        _, prompt = await self._chat_async("vedic_kundli")
        assert "CHART MECHANICS" in prompt
        assert "WHOLE-PICTURE" not in prompt
        assert "COFFEE RITUAL" not in prompt

    @pytest.mark.asyncio
    async def test_coffee_alchemy_selects_ritual_framing(self):
        _, prompt = await self._chat_async("coffee_alchemy")
        assert "COFFEE RITUAL" in prompt
        assert "WHOLE-PICTURE" not in prompt
        assert "CHART MECHANICS" not in prompt

    @pytest.mark.asyncio
    async def test_persona_independent_of_thinking_mode(self):
        # Same persona under thinking mode — framing still present, and the
        # thinking-specific rules-context machinery still runs (no crash).
        result, prompt = await self._chat_async(
            "vedic_kundli", mode="thinking", tier="PREMIUM"
        )
        assert "CHART MECHANICS" in prompt
        assert result["persona"] == "vedic_kundli"
        assert result["mode"] == "thinking"

    @pytest.mark.asyncio
    async def test_unknown_persona_falls_back_to_holistic(self):
        from app.services import chat_service
        from app.services.chat_service import PERSONA_FRAMINGS

        # build_system_prompt's defensive fallback: a value outside the
        # Literal (e.g. an old client) must still produce a valid prompt.
        prompt = chat_service.build_system_prompt("chart", None, persona="bogus")
        assert "WHOLE-PICTURE" in prompt
        assert set(PERSONA_FRAMINGS) == {"holistic", "vedic_kundli", "coffee_alchemy"}


# ---------------------------------------------------------------------------
# Endpoint tests (POST /ai/chat)
# ---------------------------------------------------------------------------

class TestAiChatEndpoint:
    _make_kundli = staticmethod(make_kundli)
    _setup_overrides = staticmethod(override_app_dependencies)
    _clear_overrides = staticmethod(clear_app_overrides)

    def test_missing_kundli_returns_404(self):
        from app.main import app

        self._setup_overrides(app, kundli=None)
        try:
            client = TestClient(app, raise_server_exceptions=False)
            response = client.post(
                "/ai/chat",
                json={"kundli_id": "missing-kundli", "message": "hello"},
            )
        finally:
            self._clear_overrides(app)

        assert response.status_code == 404

    def test_non_owner_kundli_returns_403(self):
        from app.main import app

        kundli = self._make_kundli("k-a", owner="someone-else")
        self._setup_overrides(app, kundli=kundli)
        try:
            client = TestClient(app, raise_server_exceptions=False)
            response = client.post(
                "/ai/chat",
                json={"kundli_id": "k-a", "message": "hello"},
            )
        finally:
            self._clear_overrides(app)

        assert response.status_code == 403

    def test_quota_exhausted_returns_402_without_ai_call(self):
        from fastapi import HTTPException

        from app.main import app

        kundli = self._make_kundli("k-a")
        self._setup_overrides(
            app, kundli=kundli, user=make_authenticated_user(role="ADMIN")
        )

        with (
            patch(
                "app.services.chat_service.check_and_consume_quota",
                new_callable=AsyncMock,
                side_effect=HTTPException(
                    status_code=402, detail={"error": "quota_exhausted"}
                ),
            ) as mock_quota,
            patch(
                "app.services.chat_service.generate_chart",
                new_callable=AsyncMock,
            ) as mock_chart,
            patch(
                "app.services.chat_service.generate_text",
                new_callable=AsyncMock,
            ) as mock_generate,
        ):
            try:
                client = TestClient(app, raise_server_exceptions=False)
                response = client.post(
                    "/ai/chat",
                    json={"kundli_id": "k-a", "message": "hello"},
                )
            finally:
                self._clear_overrides(app)

        assert response.status_code == 402
        assert response.json()["detail"] == {"error": "quota_exhausted"}
        # Quota short-circuited before chart resolution or the AI provider.
        assert mock_quota.await_count == 1
        assert mock_chart.await_count == 0
        assert mock_generate.await_count == 0

    def test_success_returns_reply_and_quota_state(self):
        from app.main import app

        kundli = self._make_kundli("k-a")
        self._setup_overrides(app, kundli=kundli)

        with patch(
            "app.routers.ai_chat.get_barista_reply",
            new_callable=AsyncMock,
            return_value={
                "reply": "Your Moon in Leo likes a strong brew.",
                "free_questions_remaining": 8,
                "token_balance": 3,
                "mode": "instant",
                "persona": "holistic",
            },
        ) as mock_reply:
            try:
                client = TestClient(app, raise_server_exceptions=False)
                response = client.post(
                    "/ai/chat",
                    json={
                        "kundli_id": "k-a",
                        "message": "Tell me about my Moon.",
                        "conversation_history": [
                            {"role": "user", "content": "Hi"},
                            {"role": "assistant", "content": "Welcome back."},
                        ],
                    },
                )
            finally:
                self._clear_overrides(app)

        assert response.status_code == 200
        data = response.json()
        assert data["reply"] == "Your Moon in Leo likes a strong brew."
        assert data["free_questions_remaining"] == 8
        assert data["token_balance"] == 3
        assert data["persona"] == "holistic"

        # History forwarded to the service.
        kwargs = mock_reply.await_args.kwargs
        assert kwargs["message"] == "Tell me about my Moon."
        assert kwargs["conversation_history"] == [
            {"role": "user", "content": "Hi"},
            {"role": "assistant", "content": "Welcome back."},
        ]
        assert kwargs["user_id"] == "test-user-id"
        # TASK-007: omitted persona defaults to holistic and is forwarded.
        assert kwargs["persona"] == "holistic"

    def test_persona_forwarded_and_echoed(self):
        """TASK-007: persona passes through to the service and echoes back."""
        from app.main import app

        kundli = self._make_kundli("k-a")
        self._setup_overrides(app, kundli=kundli)

        with patch(
            "app.routers.ai_chat.get_barista_reply",
            new_callable=AsyncMock,
            return_value={
                "reply": "Saturn dasha says: slow-pour it.",
                "free_questions_remaining": 8,
                "token_balance": 3,
                "mode": "instant",
                "persona": "coffee_alchemy",
            },
        ) as mock_reply:
            try:
                client = TestClient(app, raise_server_exceptions=False)
                response = client.post(
                    "/ai/chat",
                    json={
                        "kundli_id": "k-a",
                        "message": "What should I drink?",
                        "persona": "coffee_alchemy",
                    },
                )
            finally:
                self._clear_overrides(app)

        assert response.status_code == 200
        data = response.json()
        assert data["persona"] == "coffee_alchemy"
        assert mock_reply.await_args.kwargs["persona"] == "coffee_alchemy"

    def test_invalid_persona_rejected_422(self):
        """A persona outside the Literal is a validation error, not a silent fallback."""
        from app.main import app

        kundli = self._make_kundli("k-a")
        self._setup_overrides(app, kundli=kundli)
        try:
            client = TestClient(app, raise_server_exceptions=False)
            response = client.post(
                "/ai/chat",
                json={"kundli_id": "k-a", "message": "hello", "persona": "zen_garden"},
            )
        finally:
            self._clear_overrides(app)

        assert response.status_code == 422

    def test_generic_chat_without_kundli_id_skips_ownership_check(self):
        """TASK-023: kundli_id omitted → no ownership/404/403 lookup, and a
        FREE-tier user can still reach the generic chat."""
        from app.main import app

        self._setup_overrides(app, kundli=None)

        with patch(
            "app.routers.ai_chat.get_barista_reply",
            new_callable=AsyncMock,
            return_value={
                "reply": "Sure, generally speaking...",
                "free_questions_remaining": 4,
                "token_balance": 0,
                "mode": "instant",
                "persona": "holistic",
            },
        ) as mock_reply:
            try:
                client = TestClient(app, raise_server_exceptions=False)
                response = client.post(
                    "/ai/chat",
                    json={"message": "What's a good general reading approach?"},
                )
            finally:
                self._clear_overrides(app)

        assert response.status_code == 200
        data = response.json()
        assert data["reply"] == "Sure, generally speaking..."
        assert mock_reply.await_args.kwargs["kundli_id"] is None

    def test_free_user_kundli_chat_returns_403_premium_required(self):
        """TASK-023: a FREE-tier user requesting the per-kundli chat gets a
        403 premium_required up-sell, distinct from thinking_upgrade_required."""
        from app.main import app

        kundli = self._make_kundli("k-a")
        self._setup_overrides(app, kundli=kundli)

        from app.services.chat_service import PremiumRequiredError

        with patch(
            "app.routers.ai_chat.get_barista_reply",
            new_callable=AsyncMock,
            side_effect=PremiumRequiredError(),
        ):
            try:
                client = TestClient(app, raise_server_exceptions=False)
                response = client.post(
                    "/ai/chat",
                    json={"kundli_id": "k-a", "message": "hello"},
                )
            finally:
                self._clear_overrides(app)

        assert response.status_code == 403
        assert response.json()["detail"]["error"] == "premium_required"

    def test_service_not_found_error_is_mapped_to_404(self):
        from app.main import app

        kundli = self._make_kundli("k-a")
        self._setup_overrides(app, kundli=kundli)

        with patch(
            "app.routers.ai_chat.get_barista_reply",
            new_callable=AsyncMock,
            side_effect=ValueError("Kundli not found: k-a"),
        ):
            try:
                client = TestClient(app, raise_server_exceptions=False)
                response = client.post(
                    "/ai/chat", json={"kundli_id": "k-a", "message": "hello"}
                )
            finally:
                self._clear_overrides(app)

        assert response.status_code == 404
