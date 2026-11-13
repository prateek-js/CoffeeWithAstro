"""
Tests for the Yearly Report endpoint (POST /yearly-report), YR-06.

Covers: ownership (404/403 before any quota), year-range validation
(422 BEFORE quota — the plan's R7), quota short-circuit (402 before
chart/AI), the single-refund discipline on every failure path (chart
ValueError → 422 + refund; unexpected exception → 500 + refund; degraded
AI → 200 degraded + refund, exactly once), the happy-path contract
(highlight bodies merged by id, facts present, engine marker), premium
model selection, and the user payload reaching the model with the year's
real ingress facts and precomputed houses.

Patches are applied at the import site (app.routers.yearly_report.X).
"""
from __future__ import annotations

import json
from contextlib import ExitStack
from types import SimpleNamespace
from datetime import datetime, timezone
from unittest.mock import AsyncMock, patch

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.astro.constants import SIGN_NAMES
from app.astro.jaimini import rashi_drishti_signs
from app.services.ai_provider import FALLBACK_MARKER
from app.services.ai_quota import QuotaResult
from tests.conftest import (
    FakeDB,
    clear_app_overrides as _clear_overrides,
    make_authenticated_user,
    make_kundli as _conftest_make_kundli,
    override_app_with_db,
)

NOW = datetime(2026, 10, 27, 9, 30, tzinfo=timezone.utc)
YEAR = 2026


def _make_kundli(kundli_id="k-a", owner="test-user-id"):
    """A kundli row with a birth date (1990) for the year-range checks."""
    return _conftest_make_kundli(
        kundli_id,
        owner=owner,
        date_of_birth=datetime(1990, 5, 15, 6, 30, tzinfo=timezone.utc),
    )


KARAKAS = [
    ("Atmakaraka", "AK", "Sun", 4),        # Leo
    ("Amatyakaraka", "AmK", "Moon", 1),    # Taurus
    ("Bhratrikaraka", "BK", "Mars", 9),    # Capricorn
    ("Matrikaraka", "MK", "Mercury", 5),   # Sagittarius
    ("Putrakaraka", "PK", "Jupiter", 8),   # Sagittarius
    ("Gnatikaraka", "GK", "Venus", 11),    # Pisces
    ("Darakaraka", "DK", "Saturn", 3),     # Cancer
]


def _chart() -> dict:
    """The same hand-built chart the service tests use: dasha + Chara
    Dasha trees covering 2026, full Jaimini block."""
    karakas = [
        {
            "role": role,
            "abbr": abbr,
            "planet": planet,
            "sign_index": sign,
            "sign_name": SIGN_NAMES[sign],
            "degree_in_sign": 20.0 - i,
            "signifies": "x",
            "aspects_signs": rashi_drishti_signs(sign),
            "aspects_planets": [],
        }
        for i, (role, abbr, planet, sign) in enumerate(KARAKAS)
    ]
    return {
        "natal_baselines": {"lagna_sign_id": 8, "moon_sign_id": 4},
        "planets": [
            {"name": "Ascendant", "sign_name": "Scorpio"},
            {"name": "Moon", "sign_name": "Cancer", "nakshatra_name": "Pushya", "pada": 2},
            {"name": "Sun", "sign_name": "Leo"},
        ],
        "dashas": {
            "dashas": [
                {
                    "lord": "Ketu",
                    "start_date": "1988-01-01",
                    "end_date": "2026-06-15",
                    "antardashas": [
                        {
                            "lord": "Mercury",
                            "start_date": "2025-03-01",
                            "end_date": "2026-06-15",
                            "pratyantars": [
                                {"lord": "Saturn", "start_date": "2026-02-10", "end_date": "2026-05-11"},
                                {"lord": "Mercury", "start_date": "2026-05-11", "end_date": "2026-08-10"},
                            ],
                        },
                        {
                            "lord": "Ketu",
                            "start_date": "2026-06-15",
                            "end_date": "2027-02-01",
                            "pratyantars": [
                                {"lord": "Venus", "start_date": "2026-06-15", "end_date": "2026-09-13"},
                                {"lord": "Sun", "start_date": "2026-09-13", "end_date": "2026-12-12"},
                            ],
                        },
                    ],
                },
                {
                    "lord": "Venus",
                    "start_date": "2026-06-15",
                    "end_date": "2046-06-15",
                    "antardashas": [
                        {
                            "lord": "Sun",
                            "start_date": "2026-06-15",
                            "end_date": "2027-02-01",
                            "pratyantars": [
                                {"lord": "Moon", "start_date": "2026-06-15", "end_date": "2026-08-14"}
                            ],
                        }
                    ],
                },
            ]
        },
        "jaimini": {
            "lagna_sign_index": 7,
            "lagna_sign_name": "Scorpio",
            "karakas": karakas,
            "rashi_drishti": {
                "sign_aspects": [rashi_drishti_signs(s) for s in range(12)],
                "planets": [],
            },
            "chara_dasha": {
                "dashas": [
                    {
                        "sign_index": 0,
                        "sign": "Aries",
                        "cycle": 1,
                        "years": 4,
                        "start_date": "2000-01-01",
                        "end_date": "2004-01-01",
                        "antardashas": [],
                    },
                    {
                        "sign_index": 8,
                        "sign": "Sagittarius",
                        "cycle": 1,
                        "years": 10,
                        "start_date": "2024-06-25",
                        "end_date": "2034-06-25",
                        "antardashas": [
                            {
                                "sign_index": 1,
                                "sign": "Taurus",
                                "start_date": "2026-01-01",
                                "end_date": "2027-01-01",
                            }
                        ],
                    },
                ]
            },
        },
        "transit_planets": [],
    }


FULL_REPLY = json.dumps(
    {
        "highlights": {"h1": "The year opened with a long, steady chapter.", "h2": "Mid-year, fortune expanded."},
        "parashari": {
            "sections": [
                {"key": "timing", "title": "Work and money", "body": "Things picked up speed in June."}
            ]
        },
        "jaimini": {
            "sections": [
                {"key": "ak", "title": "Soul & purpose", "body": "Your path steadied."}
            ]
        },
        "synthesis": "The year turned in June.",
    }
)


def _post(client, body=None):
    return client.post(
        "/yearly-report", json={"kundli_id": "k-a", "year": YEAR} if body is None else body
    )


class _Run:
    """Runs one request with the router's collaborators mocked."""

    def __init__(
        self,
        *,
        raw=FULL_REPLY,
        chart=None,
        db_returns=None,
        user=None,
        tier="FREE",
        quota_side_effect=None,
        chart_side_effect=None,
        rules_side_effect=None,
        body=None,
    ):
        from app.main import app

        override_app_with_db(
            app,
            FakeDB(db_returns if db_returns is not None else [_make_kundli()]),
            user=user,
        )
        with ExitStack() as stack:
            self.quota = stack.enter_context(
                patch(
                    "app.routers.yearly_report.check_and_consume_quota",
                    new_callable=AsyncMock,
                    return_value=QuotaResult(free_questions_remaining=7, token_balance=42),
                    side_effect=quota_side_effect,
                )
            )
            self.refund = stack.enter_context(
                patch("app.routers.yearly_report.refund_quota", new_callable=AsyncMock)
            )
            self.chart = stack.enter_context(
                patch(
                    "app.routers.yearly_report.generate_chart",
                    new_callable=AsyncMock,
                    return_value=chart if chart is not None else _chart(),
                    side_effect=chart_side_effect,
                )
            )
            self.rules = stack.enter_context(
                patch(
                    "app.routers.yearly_report.rule_service.list_rules",
                    new_callable=AsyncMock,
                    return_value=[],
                    side_effect=rules_side_effect,
                )
            )
            self.ai = stack.enter_context(
                patch(
                    "app.routers.yearly_report.generate_text",
                    new_callable=AsyncMock,
                    return_value=raw,
                )
            )
            self.tier = stack.enter_context(
                patch(
                    "app.routers.yearly_report.subscription_service.get_subscription_tier",
                    new_callable=AsyncMock,
                    return_value=tier,
                )
            )
            try:
                client = TestClient(app, raise_server_exceptions=False)
                self.response = _post(client, body)
            finally:
                _clear_overrides(app)


class TestStoredReportRevisits:
    """Phase 2A: a stored non-degraded report is served free (no quota, no
    chart, no AI); `regenerate: true` skips it; stale/absent rows regenerate."""

    def _stored(self, kundli_id="k-a", year=YEAR, degraded=False):
        from types import SimpleNamespace

        return SimpleNamespace(
            kundli_id=kundli_id,
            year=year,
            content={
                "year": year,
                "framing": "current",
                "identity": {"rashi": "Cancer", "nakshatra": "Pushya", "pada": 4,
                             "lagna": "Scorpio", "atmakaraka_planet": "Sun",
                             "atmakaraka_sign": "Leo"},
                "highlights": [],
                "parashari": {"periods": [], "transits": [], "sade_sati":
                              {"phase_at_start": "Inactive", "phase_at_end": "Inactive",
                               "changed": False}, "sections": []},
                "jaimini": {"chara_dasha": [], "gochar": [], "sections": []},
                "rules_matches": [],
                "synthesis": None,
                "degraded": degraded,
                "engine": "free_lite",
                "free_questions_remaining": 1,
                "token_balance": 1,
            },
        )

    def test_stored_report_is_served_free(self):
        from app.services import precomputed_results

        stored = self._stored()
        from app.routers import yearly_report as yr_module

        with (
            patch.object(precomputed_results, "get_yearly_result", AsyncMock(return_value=stored)),
            patch.object(precomputed_results, "store_yearly_result", AsyncMock()) as mock_store,
            patch.object(
                yr_module.subscription_service, "get_subscription",
                AsyncMock(return_value=SimpleNamespace(free_questions_used=3, token_balance=42)),
            ),
        ):
            run = _Run()

        assert run.response.status_code == 200
        data = run.response.json()
        assert data["degraded"] is False
        assert data["engine"] == "free_lite"
        # No charge, no chart, no AI call.
        assert run.quota.await_count == 0
        assert run.chart.await_count == 0
        assert run.ai.await_count == 0
        assert run.refund.await_count == 0
        assert mock_store.await_count == 0
        # The quota snapshot was refreshed, not the stale stored values.
        assert data["free_questions_remaining"] == 7
        assert data["token_balance"] == 42

    def test_stored_lookup_error_degrades_to_normal_generation(self):
        from app.services import precomputed_results

        from app.routers import yearly_report as yr_module

        with (
            patch.object(precomputed_results, "get_yearly_result", AsyncMock(side_effect=RuntimeError("db down"))),
            patch.object(
                yr_module.subscription_service, "get_subscription",
                AsyncMock(return_value=SimpleNamespace(free_questions_used=3, token_balance=42)),
            ),
        ):
            run = _Run()

        assert run.response.status_code == 200
        assert run.quota.await_count == 1
        assert run.ai.await_count == 1

    def test_regenerate_flag_skips_the_stored_report(self):
        from app.services import precomputed_results

        mock_get = AsyncMock(return_value=self._stored())
        with (
            patch.object(precomputed_results, "get_yearly_result", mock_get),
            patch.object(precomputed_results, "store_yearly_result", AsyncMock()) as mock_store,
        ):
            run = _Run(body={"kundli_id": "k-a", "year": YEAR, "regenerate": True})

        assert run.response.status_code == 200
        mock_get.assert_not_awaited()
        # The fresh report replaced the stored one.
        assert mock_store.await_count == 1
        assert run.quota.await_count == 1

    def test_degraded_stored_report_is_treated_as_absent(self):
        from app.services import precomputed_results

        with (
            patch.object(precomputed_results, "get_yearly_result", AsyncMock(return_value=self._stored(degraded=True))),
            patch.object(precomputed_results, "store_yearly_result", AsyncMock()),
        ):
            run = _Run()

        assert run.response.status_code == 200
        assert run.quota.await_count == 1
        assert run.ai.await_count == 1

    def test_successful_generation_is_stored(self):
        from app.services import precomputed_results

        with (
            patch.object(precomputed_results, "get_yearly_result", AsyncMock(return_value=None)),
            patch.object(precomputed_results, "store_yearly_result", AsyncMock()) as mock_store,
        ):
            run = _Run()

        assert run.response.status_code == 200
        assert mock_store.await_count == 1
        kwargs = mock_store.await_args.kwargs
        assert kwargs["kundli_id"] == "k-a"
        assert kwargs["year"] == YEAR
        assert kwargs["inputs_hash"]
        assert kwargs["content"]["degraded"] is False

    def test_degraded_generation_is_not_stored(self):
        from app.services import precomputed_results

        with (
            patch.object(precomputed_results, "get_yearly_result", AsyncMock(return_value=None)),
            patch.object(precomputed_results, "store_yearly_result", AsyncMock()) as mock_store,
        ):
            run = _Run(raw=json.dumps({"synthesis": ""}))

        assert run.response.status_code == 200
        assert run.response.json()["degraded"] is True
        assert mock_store.await_count == 0

    def test_inputs_hash_covers_birth_data_rules_model_and_algo(self):
        from types import SimpleNamespace

        from app.services import precomputed_results as pr

        async def _max_rules(_db):
            return datetime(2026, 1, 1, tzinfo=timezone.utc)

        import asyncio

        base = asyncio.run(_hash_with(SimpleNamespace(updated_at=datetime(2026, 5, 1, tzinfo=timezone.utc)), "m", _max_rules))
        changed_birth = asyncio.run(_hash_with(SimpleNamespace(updated_at=datetime(2026, 6, 1, tzinfo=timezone.utc)), "m", _max_rules))
        changed_model = asyncio.run(_hash_with(SimpleNamespace(updated_at=datetime(2026, 5, 1, tzinfo=timezone.utc)), "other", _max_rules))

        async def _max_rules_later(_db):
            return datetime(2026, 2, 1, tzinfo=timezone.utc)

        changed_rules = asyncio.run(_hash_with(SimpleNamespace(updated_at=datetime(2026, 5, 1, tzinfo=timezone.utc)), "m", _max_rules_later))
        same = asyncio.run(_hash_with(SimpleNamespace(updated_at=datetime(2026, 5, 1, tzinfo=timezone.utc)), "m", _max_rules))

        assert len({base, changed_birth, changed_model, changed_rules}) == 4
        assert base == same


async def _hash_with(kundli, model, max_fn):
    from unittest.mock import patch

    from app.services import precomputed_results as pr

    class _NoDB:
        async def execute(self, *_a, **_k):  # never called; max_fn is patched
            raise AssertionError("db should not be touched")

    with patch.object(pr, "_max_rule_updated_at", max_fn):
        return await pr.yearly_inputs_hash(_NoDB(), kundli, model)


from unittest.mock import MagicMock  # noqa: E402


class TestOwnership:
    def test_request_without_kundli_id_returns_422(self):
        run = _Run(body={})

        assert run.response.status_code == 422
        assert run.quota.await_count == 0

    def test_missing_year_returns_422(self):
        run = _Run(body={"kundli_id": "k-a"})

        assert run.response.status_code == 422
        assert run.quota.await_count == 0

    def test_missing_kundli_returns_404_without_touching_quota(self):
        run = _Run(db_returns=[None])

        assert run.response.status_code == 404
        assert run.quota.await_count == 0
        assert run.chart.await_count == 0
        assert run.ai.await_count == 0

    def test_non_owner_returns_403_without_touching_quota(self):
        run = _Run(db_returns=[_make_kundli(owner="someone-else")])

        assert run.response.status_code == 403
        assert run.quota.await_count == 0
        assert run.chart.await_count == 0
        assert run.ai.await_count == 0

    def test_admin_may_read_another_users_kundli(self):
        run = _Run(
            db_returns=[_make_kundli(owner="someone-else")],
            user=make_authenticated_user(role="ADMIN"),
        )

        assert run.response.status_code == 200
        assert run.quota.await_args.kwargs["is_admin"] is True
        assert run.quota.await_args.kwargs["feature"] == "yearly_report"


class TestYearValidation:
    def test_year_before_birth_returns_422_before_quota(self):
        run = _Run(body={"kundli_id": "k-a", "year": 1989})

        assert run.response.status_code == 422
        assert "birth year" in run.response.json()["detail"]
        assert run.quota.await_count == 0
        assert run.chart.await_count == 0
        assert run.ai.await_count == 0
        assert run.refund.await_count == 0

    def test_birth_year_itself_is_allowed(self):
        run = _Run(body={"kundli_id": "k-a", "year": 1990})

        # Passes year validation and quota; the request then fails at
        # facts-building (the fixture's Chara Dasha starts in 2000) with
        # a 422 + refund — which proves the year got past validation.
        assert run.response.status_code == 422
        assert "Chara Dasha" in run.response.json()["detail"]
        assert run.quota.await_count == 1
        assert run.refund.await_count == 1

    def test_year_far_ahead_returns_422_before_quota(self):
        run = _Run(body={"kundli_id": "k-a", "year": datetime.now(timezone.utc).year + 6})

        assert run.response.status_code == 422
        assert run.quota.await_count == 0

    def test_year_five_ahead_is_allowed(self):
        run = _Run(body={"kundli_id": "k-a", "year": datetime.now(timezone.utc).year + 5})

        # The chart fixture only covers 2026's dasha windows, so a far
        # year fails later at facts-building (422 + refund) — but it got
        # PAST year validation and quota, which is what this asserts.
        assert run.response.status_code in (200, 422)
        assert run.quota.await_count == 1


class TestQuota:
    def test_quota_exhausted_returns_402_before_chart_or_ai(self):
        run = _Run(
            quota_side_effect=HTTPException(
                status_code=402, detail={"error": "quota_exhausted"}
            )
        )

        assert run.response.status_code == 402
        assert run.response.json()["detail"] == {"error": "quota_exhausted"}
        assert run.quota.await_count == 1
        assert run.chart.await_count == 0
        assert run.ai.await_count == 0
        assert run.refund.await_count == 0

    def test_unusable_chart_returns_422_and_refunds_once(self):
        run = _Run(chart_side_effect=ValueError("Kundli not found: k-a"))

        assert run.response.status_code == 422
        assert run.quota.await_count == 1
        assert run.refund.await_count == 1
        assert run.refund.await_args.kwargs["feature"] == "yearly_report"
        assert run.ai.await_count == 0

    def test_chart_missing_report_inputs_returns_422_and_refunds_once(self):
        chart = _chart()
        chart["jaimini"]["karakas"] = []
        run = _Run(chart=chart)

        assert run.response.status_code == 422
        assert "Atmakaraka" in run.response.json()["detail"]
        assert run.refund.await_count == 1
        assert run.ai.await_count == 0

    def test_rules_failure_degrades_but_never_fails(self):
        run = _Run(rules_side_effect=RuntimeError("rules engine down"))

        assert run.response.status_code == 200
        data = run.response.json()
        assert data["degraded"] is False
        assert data["rules_matches"] == []
        assert run.refund.await_count == 0

    def test_unexpected_exception_returns_500_and_refunds_once(self):
        run = _Run(chart_side_effect=RuntimeError("boom"))

        assert run.response.status_code == 500
        assert run.quota.await_count == 1
        assert run.refund.await_count == 1


class TestSuccessfulReport:
    def test_response_matches_the_contract(self):
        run = _Run()

        assert run.response.status_code == 200
        data = run.response.json()
        assert set(data) == {
            "year",
            "framing",
            "identity",
            "highlights",
            "parashari",
            "jaimini",
            "rules_matches",
            "synthesis",
            "degraded",
            "engine",
            "free_questions_remaining",
            "token_balance",
        }
        assert data["year"] == YEAR
        assert data["framing"] == "current"
        assert data["identity"]["rashi"] == "Cancer"
        assert data["identity"]["nakshatra"] == "Pushya"
        assert data["degraded"] is False
        assert data["engine"] == "free_lite"
        assert data["free_questions_remaining"] == 7
        assert data["token_balance"] == 42
        assert data["synthesis"]["body"] == "The year turned in June."
        assert run.refund.await_count == 0

    def test_highlight_bodies_merge_by_id_and_unknown_ids_are_ignored(self):
        run = _Run()

        data = run.response.json()
        by_id = {h["id"]: h for h in data["highlights"]}
        assert by_id["h1"]["body"] == "The year opened with a long, steady chapter."
        assert by_id["h2"]["body"] == "Mid-year, fortune expanded."
        # Deterministic fields survived untouched.
        assert by_id["h1"]["driver"]
        assert by_id["h1"]["tag"] in {"strong", "moderate", "watchful"}

    def test_facts_are_present_even_without_ai_bodies(self):
        run = _Run(raw=json.dumps({"synthesis": "Only the synthesis."}))

        data = run.response.json()
        assert data["degraded"] is False
        assert all(h["body"] is None for h in data["highlights"])
        assert data["parashari"]["periods"]
        assert data["jaimini"]["chara_dasha"]
        assert data["parashari"]["sections"] == []

    def test_chart_is_requested_natal_only(self):
        run = _Run()

        kwargs = run.chart.await_args.kwargs
        assert kwargs["kundli_id"] == "k-a"
        assert kwargs["house_system"] == "P"
        assert kwargs["transit_date"] is None

    def test_cache_policy_is_per_user_and_rejects_degraded_answers(self):
        run = _Run()

        policy = run.ai.await_args.kwargs["cache"]
        assert (policy.feature, policy.scope) == ("yearly_report", "user")
        assert policy.user_id == make_authenticated_user().user_id
        assert policy.is_usable(FULL_REPLY) is True
        # Answers the report parser would call degraded are never replayed.
        assert policy.is_usable(json.dumps({"synthesis": ""})) is False
        assert policy.is_usable("not json") is False

    def test_user_payload_carries_real_facts_and_precomputed_houses(self):
        run = _Run()

        system_prompt, user_prompt = run.ai.await_args.args
        assert system_prompt == __import__(
            "app.services.yearly_report_service", fromlist=["x"]
        ).YEARLY_REPORT_SYSTEM_PROMPT
        sent = json.loads(user_prompt)
        assert sent["identity"]["lagna"] == "Scorpio"
        assert sent["parashari"]["periods"], "dasha windows reach the model"
        # Every transit in the payload has precomputed houses.
        for event in sent["parashari"]["transits"]:
            to_index = SIGN_NAMES.index(event["to_sign"])
            assert event["house_from_lagna"] == (to_index - 7) % 12 + 1
            assert event["house_from_moon"] == (to_index - 3) % 12 + 1
        # The real 2026 Jupiter → Cancer ingress is in the payload.
        assert any(
            e["planet"] == "Jupiter" and e["to_sign"] == "Cancer"
            for e in sent["parashari"]["transits"]
        )

    def test_premium_user_gets_premium_model_and_engine_marker(self):
        from app.config import settings

        run = _Run(tier="PREMIUM")

        assert run.response.status_code == 200
        assert run.ai.await_args.kwargs["model"] == settings.GEMINI_PREMIUM_MODEL
        assert run.response.json()["engine"] == "premium_thinking"

    def test_free_user_gets_default_model(self):
        from app.config import settings

        run = _Run(tier="FREE")

        assert run.ai.await_args.kwargs["model"] == settings.GEMINI_MODEL
        assert run.response.json()["engine"] == "free_lite"

    def test_admin_gets_premium_model_without_a_tier_lookup(self):
        from app.config import settings

        run = _Run(user=make_authenticated_user(role="ADMIN"))

        assert run.ai.await_args.kwargs["model"] == settings.GEMINI_PREMIUM_MODEL
        assert run.tier.await_count == 0


class TestDegradedReport:
    def test_canned_fallback_is_degraded_and_refunds_once(self):
        run = _Run(raw=FALLBACK_MARKER + '\n{"fallback": true}')

        assert run.response.status_code == 200
        data = run.response.json()
        assert data["degraded"] is True
        # Facts + cards survive; narrative fields are empty.
        assert data["highlights"]
        assert all(h["body"] is None for h in data["highlights"])
        assert data["parashari"]["sections"] == []
        assert data["jaimini"]["sections"] == []
        assert data["synthesis"] is None
        assert data["parashari"]["periods"]
        assert run.refund.await_count == 1

    def test_empty_provider_output_is_degraded_and_refunds_once(self):
        run = _Run(raw="")

        assert run.response.json()["degraded"] is True
        assert run.refund.await_count == 1

    def test_unusable_model_output_is_degraded_and_refunds_once(self):
        run = _Run(raw="Sorry, I cannot help with that.")

        assert run.response.status_code == 200
        assert run.response.json()["degraded"] is True
        assert run.refund.await_count == 1

    def test_partial_output_is_served_and_not_refunded(self):
        run = _Run(raw=json.dumps({"synthesis": "Only this."}))

        data = run.response.json()
        assert data["degraded"] is False
        assert data["synthesis"]["body"] == "Only this."
        assert run.refund.await_count == 0
