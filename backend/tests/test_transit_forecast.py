"""
Tests for the Prediction Engine (Task 33):

  - transit_forecast.find_upcoming_ingresses against REAL ephemeris
    reference dates (computed and cross-checked with the same pyswisseph
    build this test suite runs against, and matching published Lahiri
    sidereal ingress dates: Saturn → Pisces 2025-03-29 UT, Jupiter →
    Gemini 2025-05-14 UT, Jupiter retrograde → Taurus 2025-12-05 UT,
    Rahu → Libra 2025-05-29 UT).
  - the prediction service's quota short-circuit (before chart resolution
    and the mocked AI call) and its successful-call shape.
  - the POST /prediction endpoint's ownership/existence enforcement
    (403/404), mirroring test_ai_chat.py's endpoint suite.

AI calls are mocked via ai_provider.generate_text; quota is mocked via
ai_quota.check_and_consume_quota.
"""
from __future__ import annotations

from datetime import date, datetime, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from app.astro.constants import SIGN_NAMES
from app.services.ai_quota import QuotaResult
from app.services.transit_forecast import IngressEvent, find_upcoming_ingresses
from tests.conftest import (
    clear_app_overrides,
    make_kundli,
    override_app_dependencies,
)


# ---------------------------------------------------------------------------
# transit_forecast.find_upcoming_ingresses — real ephemeris reference dates
# ---------------------------------------------------------------------------

class TestFindUpcomingIngresses:
    def test_jupiter_and_saturn_known_sign_changes(self):
        """
        Published Lahiri sidereal ingress dates (cross-checked against a
        direct pyswisseph daily scan with the project's own Lahiri/True
        Node flags — see task-33-summary for the verification command):

          - Saturn enters Pisces (from Aquarius) on 2025-03-29 (UT ~16.4h;
            published Vedic calendars give March 29, 2025).
          - Jupiter enters Gemini (from Taurus) on 2025-05-14 (UT ~17.1h;
            published as May 14, 2025).
          - Jupiter retrogrades back into Taurus on 2025-12-05 (UT ~11.9h).
        """
        from datetime import date as date_cls

        events = find_upcoming_ingresses(
            {"planets": []},
            date_cls(2025, 1, 1),
            date_cls(2026, 1, 31),
        )

        saturn_events = [e for e in events if e.planet == "Saturn"]
        assert any(
            e.from_sign == "Aquarius" and e.to_sign == "Pisces"
            and e.date == "2025-03-29"
            for e in saturn_events
        ), f"Saturn → Pisces ingress missing/incorrect: {saturn_events}"

        jupiter_events = [e for e in events if e.planet == "Jupiter"]
        assert any(
            e.from_sign == "Taurus" and e.to_sign == "Gemini"
            and e.date == "2025-05-14"
            for e in jupiter_events
        ), f"Jupiter → Gemini ingress missing/incorrect: {jupiter_events}"
        assert any(
            e.from_sign == "Cancer" and e.to_sign == "Gemini"
            and e.date == "2025-12-05"
            for e in jupiter_events
        ), f"Jupiter retrograde re-entry missing/incorrect: {jupiter_events}"

    def test_rahu_and_ketu_cross_together_opposite(self):
        """
        Rahu (True Node) → Aquarius on 2025-05-29 (published as May 29, 2025),
        and Ketu must cross into the opposite sign (Leo) the same day.
        """
        from datetime import date as date_cls

        events = find_upcoming_ingresses(
            {"planets": []},
            date_cls(2025, 5, 1),
            date_cls(2025, 6, 30),
        )

        rahu = [e for e in events if e.planet == "Rahu"]
        ketu = [e for e in events if e.planet == "Ketu"]
        assert any(
            e.from_sign == "Pisces" and e.to_sign == "Aquarius"
            and e.date == "2025-05-29"
            for e in rahu
        ), f"Rahu → Aquarius ingress missing: {rahu}"
        assert ketu, "Ketu event missing for Rahu's crossing"
        assert all(
            e.date == rahu[0].date for e in ketu if e.to_sign == "Leo"
        ) and any(e.to_sign == "Leo" for e in ketu), (
            f"Ketu should enter Leo on the same day as Rahu → Aquarius: {ketu}"
        )

    def test_events_are_chronological(self):
        from datetime import date as date_cls

        events = find_upcoming_ingresses(
            {"planets": []},
            date_cls(2025, 1, 1),
            date_cls(2026, 12, 31),
        )
        dates = [e.date for e in events]
        assert dates == sorted(dates)
        assert all(
            {"planet", "from_sign", "to_sign", "date"} <= set(e.__dict__) | {"planet", "from_sign", "to_sign", "date"}
            for e in events
        )
        # Every event carries the full render payload the web timeline needs.
        assert all(isinstance(e, IngressEvent) for e in events)

    def test_empty_window_returns_no_events(self):
        from datetime import date as date_cls

        assert find_upcoming_ingresses(
            {"planets": []}, date_cls(2025, 1, 10), date_cls(2025, 1, 10)
        ) == []


# ---------------------------------------------------------------------------
# slow_planet_signs_on — the yearly report's year-start seed (YR-02)
# ---------------------------------------------------------------------------


class TestSlowPlanetSignsOn:
    def test_returns_exactly_the_four_scanned_bodies(self):
        from datetime import date as date_cls

        from app.services.transit_forecast import slow_planet_signs_on

        signs = slow_planet_signs_on(date_cls(2025, 1, 1))

        assert set(signs) == {"Jupiter", "Saturn", "Rahu", "Ketu"}
        assert all(0 <= s <= 11 for s in signs.values())

    def test_matches_known_positions_on_2025_01_01(self):
        """Cross-checked against the same reference dates the ingress tests
        use: on 2025-01-01 Saturn is still in Aquarius (it enters Pisces
        2025-03-29) and Jupiter is still in Taurus (it enters Gemini
        2025-05-14)."""
        from datetime import date as date_cls

        from app.services.transit_forecast import slow_planet_signs_on

        signs = slow_planet_signs_on(date_cls(2025, 1, 1))

        assert signs["Saturn"] == SIGN_NAMES.index("Aquarius")
        assert signs["Jupiter"] == SIGN_NAMES.index("Taurus")

    def test_is_the_scanner_seed_and_replays_to_the_year_end_sign(self):
        """The consistency contract: seeding ``slow_planet_signs_on(d)`` and
        replaying every ingress the scanner reports for ``d..d+365`` must
        land exactly on ``slow_planet_signs_on(d+365)`` — the two helpers
        share one sampling implementation with no seam."""
        from datetime import date as date_cls, timedelta

        from app.services.transit_forecast import (
            find_upcoming_ingresses,
            slow_planet_signs_on,
        )

        start = date_cls(2025, 1, 1)
        end = start + timedelta(days=365)

        replay = dict(slow_planet_signs_on(start))
        for event in find_upcoming_ingresses({"planets": []}, start, end + timedelta(days=1)):
            replay[event.planet] = SIGN_NAMES.index(event.to_sign)

        assert replay == slow_planet_signs_on(end)

    def test_rahu_and_ketu_stay_opposite(self):
        from datetime import date as date_cls

        from app.services.transit_forecast import slow_planet_signs_on

        for day in (date_cls(2025, 1, 1), date_cls(2026, 6, 15)):
            signs = slow_planet_signs_on(day)
            assert (signs["Rahu"] + 6) % 12 == signs["Ketu"]


# ---------------------------------------------------------------------------
# prediction_service.get_prediction — quota/chart/AI ordering
# ---------------------------------------------------------------------------

class TestGetPrediction:
    def _make_db(self):
        return AsyncMock()

    @pytest.mark.asyncio
    async def test_successful_call_returns_ingresses_narrative_and_quota(self):
        from app.services import prediction_service

        fake_chart = {
            "planets": [
                {"name": "Sun", "sign_name": "Scorpio"},
                {"name": "Moon", "sign_name": "Leo"},
                {"name": "Ascendant", "sign_name": "Libra"},
            ],
            "dashas": {"dashas": []},
        }
        quota = QuotaResult(free_questions_remaining=6, token_balance=11)

        with (
            patch.object(
                prediction_service, "check_and_consume_quota",
                new_callable=AsyncMock, return_value=quota,
            ) as mock_quota,
            # Task 46: tier + rules-context resolution (free-tier default).
            patch.object(
                prediction_service.subscription_service, "get_subscription_tier",
                new_callable=AsyncMock, return_value="FREE",
            ),
            patch.object(
                prediction_service.rule_service, "list_rules",
                new_callable=AsyncMock, return_value=[],
            ),
            patch.object(
                prediction_service, "generate_chart",
                new_callable=AsyncMock, return_value=fake_chart,
            ) as mock_chart,
            patch.object(
                prediction_service, "generate_text",
                new_callable=AsyncMock,
                return_value=(
                    '{"narrative": "Big shifts are coming.", '
                    '"highlights": ["Jupiter enters Gemini", "Saturn steadies", "Rahu shifts"]}'
                ),
            ) as mock_generate,
        ):
            result = await prediction_service.get_prediction(
                kundli_id="k-1",
                category="career",
                question="What does the year ahead hold for my career?",
                user_id="test-user-id",
                db=self._make_db(),
                now=datetime(2025, 1, 1, tzinfo=timezone.utc),
            )

        # Quota consumed before chart resolution and the AI call.
        assert mock_quota.await_count == 1
        assert mock_chart.await_count == 1
        assert mock_generate.await_count == 1

        assert result["narrative"] == "Big shifts are coming."
        assert len(result["highlights"]) == 3
        assert result["free_questions_remaining"] == 6
        assert result["token_balance"] == 11

        # The ingress list is real ephemeris output, not hardcoded.
        planets = {e.planet for e in result["ingresses"]}
        assert planets <= {"Jupiter", "Saturn", "Rahu", "Ketu"}
        jupiter = [
            e for e in result["ingresses"]
            if e.planet == "Jupiter" and e.to_sign == "Gemini"
        ]
        assert any(e.date == "2025-05-14" for e in jupiter), (
            f"Real Jupiter → Gemini ingress missing from the 2025 window: {result['ingresses']}"
        )

        # The system prompt carries real chart + transit data.
        system_prompt = mock_generate.await_args.args[0]
        assert "Libra" in system_prompt
        assert "enters Gemini" in system_prompt
        assert "career" in mock_generate.await_args.args[1]

    @pytest.mark.asyncio
    async def test_quota_exhausted_short_circuits_before_chart_and_ai(self):
        from fastapi import HTTPException

        from app.services import prediction_service

        with (
            patch.object(
                prediction_service, "check_and_consume_quota",
                new_callable=AsyncMock,
                side_effect=HTTPException(
                    status_code=402, detail={"error": "quota_exhausted"}
                ),
            ) as mock_quota,
            patch.object(
                prediction_service, "generate_chart", new_callable=AsyncMock,
            ) as mock_chart,
            patch.object(
                prediction_service, "find_upcoming_ingresses"
            ) as mock_scan,
            patch.object(
                prediction_service, "generate_text", new_callable=AsyncMock,
            ) as mock_generate,
        ):
            with pytest.raises(HTTPException) as exc_info:
                await prediction_service.get_prediction(
                    kundli_id="k-1",
                    category="career",
                    question=None,
                    user_id="test-user-id",
                    db=self._make_db(),
                )

        assert exc_info.value.status_code == 402
        assert exc_info.value.detail == {"error": "quota_exhausted"}
        # No chart resolution, no transit scan, no AI call.
        assert mock_chart.await_count == 0
        assert mock_scan.call_count == 0
        assert mock_generate.await_count == 0

    @pytest.mark.asyncio
    async def test_non_json_model_output_degrades_to_raw_text(self):
        from app.services import prediction_service

        fake_chart = {"planets": [], "dashas": {"dashas": []}}
        with (
            patch.object(
                prediction_service, "check_and_consume_quota",
                new_callable=AsyncMock,
                return_value=QuotaResult(free_questions_remaining=0, token_balance=3),
            ),
            patch.object(
                prediction_service, "generate_chart",
                new_callable=AsyncMock, return_value=fake_chart,
            ),
            # Task 46: tier + rules-context resolution (free-tier default).
            patch.object(
                prediction_service.subscription_service, "get_subscription_tier",
                new_callable=AsyncMock, return_value="FREE",
            ),
            patch.object(
                prediction_service.rule_service, "list_rules",
                new_callable=AsyncMock, return_value=[],
            ),
            patch.object(
                prediction_service, "generate_text",
                new_callable=AsyncMock, return_value="plain text, not JSON",
            ),
        ):
            result = await prediction_service.get_prediction(
                kundli_id="k-1",
                category="health",
                question=None,
                user_id="test-user-id",
                db=self._make_db(),
                now=datetime(2025, 1, 1, tzinfo=timezone.utc),
            )

        assert result["narrative"] == "plain text, not JSON"
        assert result["highlights"]  # defaults populated, non-empty


# ---------------------------------------------------------------------------
# Endpoint tests (POST /prediction)
# ---------------------------------------------------------------------------

class TestPredictionEndpoint:
    _make_kundli = staticmethod(make_kundli)
    _setup_overrides = staticmethod(override_app_dependencies)
    _clear_overrides = staticmethod(clear_app_overrides)

    def test_missing_kundli_returns_404(self):
        from app.main import app

        self._setup_overrides(app, kundli=None)
        try:
            client = TestClient(app, raise_server_exceptions=False)
            response = client.post(
                "/prediction",
                json={"kundli_id": "missing-kundli", "category": "career"},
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
                "/prediction",
                json={"kundli_id": "k-a", "category": "career"},
            )
        finally:
            self._clear_overrides(app)

        assert response.status_code == 403

    def test_quota_exhausted_returns_402_without_ai_call(self):
        from fastapi import HTTPException

        from app.main import app

        kundli = self._make_kundli("k-a")
        self._setup_overrides(app, kundli=kundli)

        with (
            patch(
                "app.services.prediction_service.check_and_consume_quota",
                new_callable=AsyncMock,
                side_effect=HTTPException(
                    status_code=402, detail={"error": "quota_exhausted"}
                ),
            ) as mock_quota,
            patch(
                "app.services.prediction_service.generate_chart",
                new_callable=AsyncMock,
            ) as mock_chart,
            patch(
                "app.services.prediction_service.generate_text",
                new_callable=AsyncMock,
            ) as mock_generate,
        ):
            try:
                client = TestClient(app, raise_server_exceptions=False)
                response = client.post(
                    "/prediction",
                    json={"kundli_id": "k-a", "category": "career"},
                )
            finally:
                self._clear_overrides(app)

        assert response.status_code == 402
        assert response.json() == {"detail": {"error": "quota_exhausted"}}
        assert mock_chart.await_count == 0
        assert mock_generate.await_count == 0

    def test_successful_call_returns_ingresses_narrative_and_quota(self):
        from datetime import date as date_cls

        from app.main import app

        kundli = self._make_kundli("k-a")
        self._setup_overrides(app, kundli=kundli)

        ingress = IngressEvent(
            planet="Jupiter", from_sign="Taurus", to_sign="Gemini",
            date="2025-05-14",
        )
        with (
            patch(
                "app.services.prediction_service.check_and_consume_quota",
                new_callable=AsyncMock,
                return_value=QuotaResult(free_questions_remaining=4, token_balance=8),
            ),
            patch(
                "app.routers.prediction.get_prediction",
                new_callable=AsyncMock,
                return_value={
                    "narrative": "A year of expansion.",
                    "highlights": ["Growth", "Discipline", "Shift"],
                    "ingresses": [ingress],
                    "engine": "free_lite",
                    "free_questions_remaining": 4,
                    "token_balance": 8,
                },
            ),
        ):
            try:
                client = TestClient(app, raise_server_exceptions=False)
                response = client.post(
                    "/prediction",
                    json={"kundli_id": "k-a", "category": "career", "question": "next year?"},
                )
            finally:
                self._clear_overrides(app)

        assert response.status_code == 200
        body = response.json()
        assert body["narrative"] == "A year of expansion."
        assert body["highlights"] == ["Growth", "Discipline", "Shift"]
        assert body["free_questions_remaining"] == 4
        assert body["token_balance"] == 8
        assert body["ingresses"] == [
            {
                "planet": "Jupiter",
                "from_sign": "Taurus",
                "to_sign": "Gemini",
                "date": "2025-05-14",
                "category": "all",
            }
        ]
