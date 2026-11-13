"""
Tests for the AI Dream Interpreter endpoint (POST /dream/interpret,
TASK-010, Swapna Prasna).

Covers:
  - request validation (422 for <20-char dream text, missing fields)
  - kundli ownership (404 missing, 403 non-owner — only when kundli_id given)
  - quota exhaustion short-circuits BEFORE geocoding / Yama / AI call
  - unresolvable location → 422
  - a successful call resolves the Yama (mocked geocode), attaches
    kundli enrichment only when kundli_id is given, and the prompt
    carries the dream text + Yama + modifiers (prompt-assertion tests,
    never live AI output)
  - response shape holds under degradation (canned fallback, non-JSON)

Following the Task 31 review lesson, patches are applied at the import
site (app.routers.dream.X), since the router imports the symbols directly.
"""
from __future__ import annotations

import json
from contextlib import ExitStack
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from app.services.ai_quota import QuotaResult

from tests.conftest import (
    FakeDB,
    clear_app_overrides as _clear_overrides,
    make_kundli as _make_kundli,
    override_app_dependencies as _setup_overrides,
    override_app_with_db,
)

VALID_BODY = {
    "dream_text": "I dreamed I was climbing a mountain made of coffee beans.",
    "dream_datetime": "2026-09-09T16:30:00+00:00",  # 22:00 IST — Yama 3 Delhi
    "location": "Delhi, India",
}


def _post(client, body=None):
    return client.post("/dream/interpret", json=body or VALID_BODY)


def _patch_success_path(interpretation='{"interpretation": "A climbing dream.", "omens": ["mountain"], "remedy": "rest"}'):
    """Patch quota, geocode, generate_text, refund for a happy-path call."""
    return (
        patch(
            "app.routers.dream.check_and_consume_quota",
            new_callable=AsyncMock,
            return_value=QuotaResult(free_questions_remaining=7, token_balance=42),
        ),
        patch(
            "app.routers.dream.geocode_place",
            new_callable=AsyncMock,
            return_value=(28.6139, 77.2090, "Delhi, India"),
        ),
        patch(
            "app.routers.dream.generate_text",
            new_callable=AsyncMock,
            return_value=interpretation,
        ),
        patch(
            "app.routers.dream.refund_quota",
            new_callable=AsyncMock,
        ),
    )


class TestRequestValidation:
    def test_dream_text_below_20_chars_returns_422(self):
        from app.main import app

        _setup_overrides(app, kundli=None)
        try:
            client = TestClient(app, raise_server_exceptions=False)
            response = _post(
                client, {**VALID_BODY, "dream_text": "too short"}
            )
        finally:
            _clear_overrides(app)

        assert response.status_code == 422

    def test_missing_location_returns_422(self):
        from app.main import app

        _setup_overrides(app, kundli=None)
        try:
            client = TestClient(app, raise_server_exceptions=False)
            body = {k: v for k, v in VALID_BODY.items() if k != "location"}
            response = _post(client, body)
        finally:
            _clear_overrides(app)

        assert response.status_code == 422

    def test_invalid_dreamer_role_returns_422(self):
        from app.main import app

        _setup_overrides(app, kundli=None)
        try:
            client = TestClient(app, raise_server_exceptions=False)
            response = _post(
                client, {**VALID_BODY, "dreamer_role": "emperor"}
            )
        finally:
            _clear_overrides(app)

        assert response.status_code == 422


class TestKundliOwnership:
    def test_missing_kundli_returns_404(self):
        from app.main import app

        # The scripted DB returns None on the kundli lookup; the later
        # tier lookup never runs because 404 short-circuits first.
        override_app_with_db(app, FakeDB([None]))
        body = {**VALID_BODY, "kundli_id": "missing-kundli"}
        with ExitStack() as stack:
            for p in _patch_success_path():
                stack.enter_context(p)
            try:
                client = TestClient(app, raise_server_exceptions=False)
                response = _post(client, body)
            finally:
                _clear_overrides(app)

        assert response.status_code == 404

    def test_non_owner_kundli_returns_403(self):
        from app.main import app

        kundli = _make_kundli("k-a", owner="someone-else")
        override_app_with_db(app, FakeDB([kundli]))
        body = {**VALID_BODY, "kundli_id": "k-a"}
        with ExitStack() as stack:
            for p in _patch_success_path():
                stack.enter_context(p)
            try:
                client = TestClient(app, raise_server_exceptions=False)
                response = _post(client, body)
            finally:
                _clear_overrides(app)

        assert response.status_code == 403


class TestQuotaShortCircuit:
    def test_quota_exhausted_returns_402_before_any_work(self):
        from fastapi import HTTPException

        from app.main import app

        _setup_overrides(app, kundli=None)
        with (
            patch(
                "app.routers.dream.check_and_consume_quota",
                new_callable=AsyncMock,
                side_effect=HTTPException(
                    status_code=402, detail={"error": "quota_exhausted"}
                ),
            ) as mock_quota,
            patch(
                "app.routers.dream.geocode_place",
                new_callable=AsyncMock,
            ) as mock_geo,
            patch(
                "app.routers.dream.generate_text",
                new_callable=AsyncMock,
            ) as mock_ai,
        ):
            try:
                client = TestClient(app, raise_server_exceptions=False)
                response = _post(client)
            finally:
                _clear_overrides(app)

        assert response.status_code == 402
        assert response.json()["detail"] == {"error": "quota_exhausted"}
        assert mock_quota.await_count == 1
        assert mock_geo.await_count == 0
        assert mock_ai.await_count == 0


class TestLocationResolution:
    def test_unresolvable_location_returns_422(self):
        from app.main import app

        _setup_overrides(app, kundli=None)
        with (
            patch(
                "app.routers.dream.check_and_consume_quota",
                new_callable=AsyncMock,
                return_value=QuotaResult(7, 42),
            ),
            patch(
                "app.routers.dream.geocode_place",
                new_callable=AsyncMock,
                side_effect=ValueError("No geocoding results"),
            ),
            patch(
                "app.routers.dream.generate_text",
                new_callable=AsyncMock,
            ) as mock_ai,
        ):
            try:
                client = TestClient(app, raise_server_exceptions=False)
                response = _post(
                    client, {**VALID_BODY, "location": "Nowhereville, XX"}
                )
            finally:
                _clear_overrides(app)

        assert response.status_code == 422
        assert mock_ai.await_count == 0


class TestSuccessfulInterpretation:
    def _run(self, body=None, raw='{"interpretation": "Climb = rise in duty.", "omens": ["mountain", "beans"], "remedy": "Sleep before midnight."}', db_returns=None):
        from app.main import app

        # Script: optional kundli lookup, then the tier lookup (last value
        # repeats — a single-None script serves both tiers checks).
        if db_returns is None:
            db_returns = [None]
        override_app_with_db(app, FakeDB(db_returns))
        quota_patch, geo_patch, ai_patch, refund_patch = _patch_success_path(raw)
        with ExitStack() as stack:
            mock_quota = stack.enter_context(quota_patch)
            mock_geo = stack.enter_context(geo_patch)
            mock_ai = stack.enter_context(ai_patch)
            mock_refund = stack.enter_context(refund_patch)
            try:
                client = TestClient(app, raise_server_exceptions=False)
                response = _post(client, body)
            finally:
                _clear_overrides(app)
        return response, mock_quota, mock_geo, mock_ai, mock_refund

    def test_success_returns_yama_interpretation_and_quota(self):
        response, mock_quota, mock_geo, _, _ = self._run()

        assert response.status_code == 200
        data = response.json()
        assert data["interpretation"] == "Climb = rise in duty."
        assert data["omens"] == ["mountain", "beans"]
        assert data["remedy"] == "Sleep before midnight."
        assert data["kundli_enriched"] is False
        assert data["free_questions_remaining"] == 7
        assert data["token_balance"] == 42
        # Yama context resolved for a Delhi night dream.
        yama = data["yama"]
        assert yama["yama_number"] in range(1, 9)
        assert yama["is_daytime"] is False
        assert yama["fallback"] is False

    def test_cache_policy_is_per_user_and_requires_an_interpretation(self):
        response, _, _, mock_ai, _ = self._run()

        assert response.status_code == 200
        policy = mock_ai.await_args.kwargs["cache"]
        assert (policy.feature, policy.scope) == ("dream", "user")
        assert policy.user_id
        assert policy.is_usable('{"interpretation": "A rise in duty."}') is True
        assert policy.is_usable('{"omens": ["x"]}') is False

    def test_prompt_carries_dream_text_yama_and_location(self):
        response, _, _, mock_ai, _ = self._run()

        assert response.status_code == 200
        system_prompt = mock_ai.await_args.args[0]
        user_prompt = json.loads(mock_ai.await_args.args[1])
        assert "Swapna Prasna" in system_prompt
        assert "Yama" in system_prompt
        assert VALID_BODY["dream_text"] in user_prompt["dream_text"]
        assert user_prompt["location"] == "Delhi, India"
        assert "number" in user_prompt["yama"]

    def test_context_flags_reach_the_prompt(self):
        body = {
            **VALID_BODY,
            "daytime_dream": True,
            "recalled_late": True,
            "after_nightmare": True,
            "sick": True,
            "dreamer_role": "ruler_leader",
        }
        response, _, _, mock_ai, _ = self._run(body=body)

        assert response.status_code == 200
        system_prompt = mock_ai.await_args.args[0]
        for marker in (
            "daytime dream",
            "recalled late",
            "cautionary",
            "unwell",
            "ruler/leader",
        ):
            assert marker in system_prompt

    def test_kundli_enrichment_when_owned(self):
        kundli = _make_kundli("k-a")
        body = {**VALID_BODY, "kundli_id": "k-a"}
        response, _, _, mock_ai = self._run_with_chart(
            body=body, db_returns=[kundli, None]
        )

        assert response.status_code == 200
        data = response.json()
        assert data["kundli_enriched"] is True
        system_prompt = mock_ai.await_args.args[0]
        assert "natal chart facts" in system_prompt

    def _run_with_chart(self, body, db_returns):
        """Like _run but with generate_chart mocked for the enrichment path."""
        from app.main import app

        override_app_with_db(app, FakeDB(db_returns))
        quota_patch, geo_patch, ai_patch, refund_patch = _patch_success_path()
        chart_patch = patch(
            "app.routers.dream.generate_chart",
            new_callable=AsyncMock,
            return_value={
                "planets": [
                    {
                        "name": "Moon",
                        "sign_name": "Scorpio",
                        "degree_in_sign": 28.33,
                        "nakshatra_name": "Jyeshtha",
                        "pada": 4,
                    }
                ],
                "dashas": {"dashas": []},
                "kp_significators": {},
            },
        )
        with ExitStack() as stack:
            mock_quota = stack.enter_context(quota_patch)
            stack.enter_context(geo_patch)
            mock_ai = stack.enter_context(ai_patch)
            stack.enter_context(refund_patch)
            stack.enter_context(chart_patch)
            try:
                client = TestClient(app, raise_server_exceptions=False)
                response = _post(client, body)
            finally:
                _clear_overrides(app)
        return response, mock_quota, None, mock_ai

    def test_daytime_dream_returns_yama_number_zero(self):
        # Mid-afternoon IST (10:00 IST = 04:30 UT) — Sun is up.
        body = {
            **VALID_BODY,
            "dream_datetime": "2026-09-09T04:30:00+00:00",
        }
        response, _, _, _, _ = self._run(body=body)

        assert response.status_code == 200
        yama = response.json()["yama"]
        assert yama["yama_number"] == 0
        assert yama["is_daytime"] is True
        assert "Daytime" in yama["yama_name"]


class TestDegradedOutput:
    def test_canned_fallback_prefix_is_preserved(self):
        from app.services.ai_provider import FALLBACK_MARKER

        canned = (
            FALLBACK_MARKER
            + "\n"
            + json.dumps(
                {
                    "interpretation": "unavailable",
                    "omens": [],
                    "remedy": None,
                }
            )
        )
        response, _, _, _, _ = TestSuccessfulInterpretation()._run(raw=canned)

        assert response.status_code == 200
        assert response.json()["interpretation"].startswith(FALLBACK_MARKER)

    def test_canned_fallback_output_refunds_quota(self):
        from app.services.ai_provider import FALLBACK_MARKER

        canned = (
            FALLBACK_MARKER
            + "\n"
            + json.dumps({"interpretation": "unavailable", "omens": [], "remedy": None})
        )
        _, _, _, _, mock_refund = TestSuccessfulInterpretation()._run(raw=canned)

        # The degraded response is still served (above), but the charge
        # was reversed with the dream feature key.
        mock_refund.assert_awaited_once()
        kwargs = mock_refund.await_args.kwargs
        assert kwargs["feature"] == "dream"

    def test_empty_output_refunds_quota(self):
        _, _, _, _, mock_refund = TestSuccessfulInterpretation()._run(raw="")

        mock_refund.assert_awaited_once()

    def test_successful_interpretation_does_not_refund(self):
        _, _, _, _, mock_refund = TestSuccessfulInterpretation()._run()

        mock_refund.assert_not_awaited()

    def test_non_json_output_served_as_interpretation(self):
        response, _, _, _, _ = TestSuccessfulInterpretation()._run(
            raw="The stars are quiet tonight."
        )

        assert response.status_code == 200
        data = response.json()
        assert data["interpretation"] == "The stars are quiet tonight."
        assert data["omens"] == []

    def test_empty_output_gets_placeholders(self):
        response, _, _, _, _ = TestSuccessfulInterpretation()._run(raw="")

        assert response.status_code == 200
        assert response.json()["interpretation"]
        assert response.json()["omens"] == []


class TestTierModelSelection:
    def _run_tier(self, tier_value):
        from app.main import app

        override_app_with_db(
            app,
            FakeDB(
                [SimpleNamespace(tier=tier_value, free_questions_used=0, token_balance=99)]
            ),
        )
        quota_patch, geo_patch, ai_patch, refund_patch = _patch_success_path()
        with ExitStack() as stack:
            mock_quota = stack.enter_context(quota_patch)
            stack.enter_context(geo_patch)
            mock_ai = stack.enter_context(ai_patch)
            stack.enter_context(refund_patch)
            try:
                client = TestClient(app, raise_server_exceptions=False)
                response = _post(client)
            finally:
                _clear_overrides(app)
        return response, mock_ai

    def test_premium_user_gets_premium_model(self):
        from app.config import settings

        response, mock_ai = self._run_tier("PREMIUM")

        assert response.status_code == 200
        assert mock_ai.await_args.kwargs["model"] == settings.GEMINI_PREMIUM_MODEL

    def test_free_user_gets_default_model(self):
        from app.config import settings

        response, mock_ai = self._run_tier("FREE")

        assert response.status_code == 200
        assert mock_ai.await_args.kwargs["model"] == settings.GEMINI_MODEL
