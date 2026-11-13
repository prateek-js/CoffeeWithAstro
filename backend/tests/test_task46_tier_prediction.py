"""
Tests for Task 46 — tier-personalized prediction engine.

Covers (Amendment 7, plan.md Task 46):
  - PREMIUM callers: report generated with the thinking model
    (GEMINI_PREMIUM_MODEL) and only premium-marked rules in the prompt's
    rules context; response engine marker "premium_thinking".
  - FREE callers: instant/lite model (GEMINI_MODEL) and only free-marked
    rules; engine marker "free_lite".
  - Rules-tier resolution matrix: rules marked FREE / PREMIUM / unmarked
    × callers FREE / PREMIUM (tier changes rule visibility, not the astro
    math — chart + transit scan are identical for both tiers).
  - Unmarked/blank tier resolves as visible-to-both (documented behavior).
  - Prompt-construction receives the correct tier-filtered ruleset
    (provider mocked; system prompt inspected).
  - Quota consumption continues via Task 42's per-feature config
    (check_and_consume_quota called with feature=FEATURE_PREDICTION) —
    unchanged flow.
  - POST /prediction response carries the engine marker (endpoint level,
    TestClient with dependency overrides per test_chart_ownership.py).

DB mocking follows the _CapturingDB / MagicMock fake-AsyncSession
convention of test_ai_quota.py / test_task42_quota_config_and_packs.py.
"""
from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.ai_quota_config import FEATURE_PREDICTION
from app.auth import UserContext
from app.services import prediction_service
from app.services.ai_quota import QuotaResult
from app.services.prediction_service import (
    ENGINE_FREE_LITE,
    ENGINE_PREMIUM_THINKING,
    _filter_rules_for_tier,
    build_prediction_prompts,
    get_prediction,
)

pytestmark = pytest.mark.asyncio

PREMIUM_MODEL = "gemini-2.5-pro-thinking-test"
FREE_MODEL = "gemini-2.0-flash-test"


def _fake_chart():
    return {
        "planets": [
            {"name": "Sun", "sign_name": "Scorpio", "degree_in_sign": 28.33,
             "nakshatra_name": "Jyeshtha", "pada": 4},
            {"name": "Moon", "sign_name": "Leo", "degree_in_sign": 10.5,
             "nakshatra_name": "Magha", "pada": 1},
            {"name": "Ascendant", "sign_name": "Libra", "degree_in_sign": 5.0,
             "nakshatra_name": "Chitra", "pada": 3},
        ],
        "dashas": {"dashas": []},
    }


def _rule(name: str, tier: str | None):
    return SimpleNamespace(
        name=name, sentiment="positive", strength=50,
        summary=f"{name} summary", condition_tree={},
        tier=tier,
    )


def _mixed_rules():
    """One rule per marking: free-marked, premium-marked, unmarked."""
    return [
        _rule("Free-marked rule", "FREE"),
        _rule("Premium-marked rule", "PREMIUM"),
        _rule("Unmarked legacy rule", ""),
    ]


async def _run_prediction(tier: str, monkeypatch=None, question=None):
    """Call get_prediction with the provider/chart/quota mocked.

    Returns (result, mock_generate_text, mock_list_rules, mock_quota).
    get_subscription_tier is patched to return ``tier``; list_rules
    returns _mixed_rules(); evaluate_rules is patched to pass all rules
    through so the FULL tier filter path is exercised on the mixed
    ruleset.
    """
    from app.services import prediction_service

    with (
        patch.object(
            prediction_service, "check_and_consume_quota", new_callable=AsyncMock,
            return_value=QuotaResult(0, 95),
        ) as mock_quota,
        patch.object(
            prediction_service.subscription_service, "get_subscription_tier",
            new_callable=AsyncMock, return_value=tier,
        ),
        patch.object(
            prediction_service, "generate_chart", new_callable=AsyncMock,
            return_value=_fake_chart(),
        ),
        patch.object(
            prediction_service.rule_service, "list_rules", new_callable=AsyncMock,
            return_value=_mixed_rules(),
        ) as mock_list_rules,
        patch.object(
            prediction_service, "evaluate_rules",
            side_effect=lambda rules, chart: list(rules),
        ),
        patch.object(
            prediction_service, "generate_text", new_callable=AsyncMock,
            return_value='{"narrative": "The reading", "highlights": ["a", "b", "c"]}',
        ) as mock_generate,
        patch.object(
            prediction_service, "find_upcoming_ingresses", return_value=[],
        ),
    ):
        result = await prediction_service.get_prediction(
            kundli_id="k-1",
            category="career",
            question=question,
            user_id="user-1",
            db=MagicMock(),
            now=None,
        )
    return result, mock_generate, mock_list_rules, mock_quota


class TestCachePolicy:
    async def test_category_only_prediction_is_cached_shared(self):
        _, mock_generate, _, _ = await _run_prediction("FREE")

        policy = mock_generate.await_args.kwargs["cache"]
        assert (policy.feature, policy.scope, policy.user_id) == ("prediction", "shared", None)
        assert policy.is_usable('{"narrative": "The reading"}') is True
        assert policy.is_usable('{"highlights": ["a"]}') is False

    async def test_free_text_question_is_cached_per_user(self):
        _, mock_generate, _, _ = await _run_prediction("FREE", question="Should I move abroad?")

        policy = mock_generate.await_args.kwargs["cache"]
        assert (policy.feature, policy.scope, policy.user_id) == ("prediction", "user", "user-1")


class TestTierModelSelection:
    async def test_premium_uses_thinking_model_and_premium_rules(self, monkeypatch):
        monkeypatch.setattr(
            "app.config.settings.GEMINI_PREMIUM_MODEL", PREMIUM_MODEL
        )
        monkeypatch.setattr("app.config.settings.GEMINI_MODEL", FREE_MODEL)

        result, mock_generate, _, _ = await _run_prediction("PREMIUM")

        assert result["engine"] == ENGINE_PREMIUM_THINKING
        # Model argument = the thinking model.
        assert mock_generate.await_args.kwargs["model"] == PREMIUM_MODEL
        # Rules context: only premium-marked + unmarked rules survive.
        system_prompt = mock_generate.await_args.args[0]
        assert "Premium-marked rule" in system_prompt
        assert "Unmarked legacy rule" in system_prompt
        assert "Free-marked rule" not in system_prompt

    async def test_free_uses_lite_model_and_free_rules(self, monkeypatch):
        monkeypatch.setattr(
            "app.config.settings.GEMINI_PREMIUM_MODEL", PREMIUM_MODEL
        )
        monkeypatch.setattr("app.config.settings.GEMINI_MODEL", FREE_MODEL)

        result, mock_generate, _, _ = await _run_prediction("FREE")

        assert result["engine"] == ENGINE_FREE_LITE
        assert mock_generate.await_args.kwargs["model"] == FREE_MODEL
        system_prompt = mock_generate.await_args.args[0]
        assert "Free-marked rule" in system_prompt
        assert "Unmarked legacy rule" in system_prompt
        assert "Premium-marked rule" not in system_prompt

    async def test_astro_math_identical_across_tiers(self, monkeypatch):
        """Chart + ingress scan are tier-independent; only model + rules
        visibility differ. The user prompt (category/question) is also
        identical for both tiers."""
        monkeypatch.setattr(
            "app.config.settings.GEMINI_PREMIUM_MODEL", PREMIUM_MODEL
        )
        monkeypatch.setattr("app.config.settings.GEMINI_MODEL", FREE_MODEL)
        _, gen_free, _, _ = await _run_prediction("FREE")
        _, gen_prem, _, _ = await _run_prediction("PREMIUM")
        # user_prompt identical; system prompts differ only by rules context.
        assert gen_free.await_args.args[1] == gen_prem.await_args.args[1]
        assert gen_free.await_args.args[0] != gen_prem.await_args.args[0]


class TestTierRulesFilter:
    def test_filter_free_tier_excludes_premium_marked(self):
        filtered = _filter_rules_for_tier(_mixed_rules(), "FREE")
        names = [r.name for r in filtered]
        assert names == ["Free-marked rule", "Unmarked legacy rule"]

    def test_filter_premium_tier_excludes_free_marked(self):
        filtered = _filter_rules_for_tier(_mixed_rules(), "PREMIUM")
        names = [r.name for r in filtered]
        assert names == ["Premium-marked rule", "Unmarked legacy rule"]

    def test_unmarked_rule_visible_to_both_tiers(self):
        unmarked = [_rule("Legacy", None), _rule("Blank", "")]
        assert _filter_rules_for_tier(unmarked, "FREE") == unmarked
        assert _filter_rules_for_tier(unmarked, "PREMIUM") == unmarked

    def test_case_insensitive_tier_values(self):
        assert len(_filter_rules_for_tier(_mixed_rules(), "premium")) == 2
        assert len(_filter_rules_for_tier([_rule("x", "free")], "FREE")) == 1

    def test_prompt_includes_rules_context_only_when_present(self):
        base = build_prediction_prompts("natal", [])
        assert "rules engine" not in base
        with_rules = build_prediction_prompts("natal", [], "- Rule A: summary")
        assert "Rule A" in with_rules

    async def test_rules_context_failure_degrades_gracefully(self, monkeypatch):
        from app.services import prediction_service

        monkeypatch.setattr(
            "app.config.settings.GEMINI_MODEL", FREE_MODEL
        )
        with (
            patch.object(
                prediction_service, "check_and_consume_quota", new_callable=AsyncMock,
                return_value=QuotaResult(0, 95),
            ),
            patch.object(
                prediction_service.subscription_service, "get_subscription_tier",
                new_callable=AsyncMock, return_value="FREE",
            ),
            patch.object(
                prediction_service, "generate_chart", new_callable=AsyncMock,
                return_value=_fake_chart(),
            ),
            patch.object(
                prediction_service.rule_service, "list_rules", new_callable=AsyncMock,
                side_effect=RuntimeError("db down"),
            ),
            patch.object(
                prediction_service, "generate_text", new_callable=AsyncMock,
                return_value='{"narrative": "ok", "highlights": []}',
            ) as mock_generate,
            patch.object(
                prediction_service, "find_upcoming_ingresses", return_value=[],
            ),
        ):
            result = await prediction_service.get_prediction(
                kundli_id="k-1", category="career", question=None,
                user_id="user-1", db=MagicMock(), now=None,
            )
        assert result["engine"] == ENGINE_FREE_LITE
        assert "rules engine" not in mock_generate.await_args.args[0]


class TestQuotaFlowUnchanged:
    async def test_quota_consumed_with_prediction_feature(self, monkeypatch):
        monkeypatch.setattr(
            "app.config.settings.GEMINI_MODEL", FREE_MODEL
        )
        _, _, _, mock_quota = await _run_prediction("FREE")
        mock_quota.assert_awaited_once()
        kwargs = mock_quota.await_args.kwargs
        assert kwargs["feature"] == FEATURE_PREDICTION
        assert mock_quota.await_args.args[0] == "user-1"

    async def test_rules_scoped_to_real_requesting_user(self, monkeypatch):
        from app.auth import UserContext

        _, _, mock_list_rules, _ = await _run_prediction("PREMIUM")
        ctx = mock_list_rules.await_args.args[1]
        assert isinstance(ctx, UserContext)
        assert ctx.user_id == "user-1"


class TestQuotaRefundOnProviderFailure:
    """A degraded AI response is not a served question — the prediction
    charge is refunded (mirrors the chat_service refund contract)."""

    async def test_canned_fallback_output_refunds_with_prediction_feature(self):
        from app.services import prediction_service
        from app.services.ai_provider import FALLBACK_MARKER

        canned = FALLBACK_MARKER + '\n{"fallback": true, "reply": "unavailable"}'
        with (
            patch.object(
                prediction_service, "check_and_consume_quota", new_callable=AsyncMock,
                return_value=QuotaResult(0, 95),
            ),
            patch.object(
                prediction_service.subscription_service, "get_subscription_tier",
                new_callable=AsyncMock, return_value="FREE",
            ),
            patch.object(
                prediction_service, "generate_chart", new_callable=AsyncMock,
                return_value=_fake_chart(),
            ),
            patch.object(
                prediction_service.rule_service, "list_rules", new_callable=AsyncMock,
                return_value=[],
            ),
            patch.object(
                prediction_service, "generate_text", new_callable=AsyncMock,
                return_value=canned,
            ),
            patch.object(
                prediction_service, "find_upcoming_ingresses", return_value=[],
            ),
            patch.object(
                prediction_service, "refund_quota", new_callable=AsyncMock,
            ) as mock_refund,
        ):
            result = await prediction_service.get_prediction(
                kundli_id="k-1", category="career", question=None,
                user_id="user-1", db=MagicMock(), now=None,
            )

        # Degraded narrative still served, but the charge was reversed
        # with the prediction feature key.
        assert FALLBACK_MARKER in result["narrative"]
        mock_refund.assert_awaited_once()
        args, kwargs = mock_refund.await_args
        assert args[0] == "user-1"
        assert kwargs["feature"] == FEATURE_PREDICTION

    async def test_successful_narrative_does_not_refund(self):
        from app.services import prediction_service

        with (
            patch.object(
                prediction_service, "check_and_consume_quota", new_callable=AsyncMock,
                return_value=QuotaResult(0, 95),
            ),
            patch.object(
                prediction_service.subscription_service, "get_subscription_tier",
                new_callable=AsyncMock, return_value="FREE",
            ),
            patch.object(
                prediction_service, "generate_chart", new_callable=AsyncMock,
                return_value=_fake_chart(),
            ),
            patch.object(
                prediction_service.rule_service, "list_rules", new_callable=AsyncMock,
                return_value=[],
            ),
            patch.object(
                prediction_service, "generate_text", new_callable=AsyncMock,
                return_value='{"narrative": "The reading", "highlights": ["a"]}',
            ),
            patch.object(
                prediction_service, "find_upcoming_ingresses", return_value=[],
            ),
            patch.object(
                prediction_service, "refund_quota", new_callable=AsyncMock,
            ) as mock_refund,
        ):
            await prediction_service.get_prediction(
                kundli_id="k-1", category="career", question=None,
                user_id="user-1", db=MagicMock(), now=None,
            )

        mock_refund.assert_not_awaited()


class TestPredictionEndpointEngineMarker:
    def test_response_carries_engine_marker(self):
        from fastapi.testclient import TestClient

        from app.database import get_db
        from app.auth import get_current_user
        from app.main import app

        kundli = SimpleNamespace(id="k-1", user_id="user-1")

        # Real UserContext: the prediction router reads user.is_admin
        # (ba87ac6), which a bare SimpleNamespace without the attribute
        # would crash on with a 500.
        app.dependency_overrides[get_current_user] = lambda: UserContext(
            user_id="user-1", role="USER"
        )

        class _DB:
            async def execute(self, stmt):
                r = MagicMock()
                r.scalar_one_or_none.return_value = kundli
                return r

        app.dependency_overrides[get_db] = lambda: _DB()

        try:
            with patch(
                "app.routers.prediction.get_prediction", new_callable=AsyncMock,
                return_value={
                    "narrative": "n",
                    "highlights": [],
                    "ingresses": [],
                    "engine": ENGINE_PREMIUM_THINKING,
                    "free_questions_remaining": 0,
                    "token_balance": 10,
                },
            ):
                with TestClient(app) as client:
                    response = client.post(
                        "/prediction",
                        json={"kundli_id": "k-1", "category": "career"},
                    )
            assert response.status_code == 200
            body = response.json()
            assert body["engine"] == "premium_thinking"
        finally:
            app.dependency_overrides.clear()
