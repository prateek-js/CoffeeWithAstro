"""
Tests for the Yearly Report schemas (YR-03): the response model
round-trips the plan §1 contract, unknown lens/tag values are rejected,
and the degraded-optional fields are truly optional.
"""
from __future__ import annotations

import pytest
from pydantic import ValidationError

from app.schemas.yearly_report import (
    JaiminiLens,
    ParashariLens,
    YearlyHighlight,
    YearlyReportResponse,
)


def _highlight(**overrides) -> dict:
    base = {
        "id": "h1",
        "title": "Saturn changes sign in your 10th from Moon",
        "when": "2026-07-14",
        "lens": "parashari",
        "tag": "watchful",
        "driver": "Saturn enters Aries (10th from your Moon)",
    }
    base.update(overrides)
    return base


def _response(**overrides) -> dict:
    base = {
        "year": 2026,
        "framing": "current",
        "identity": {
            "rashi": "Cancer",
            "nakshatra": "Pushya",
            "pada": 2,
            "lagna": "Scorpio",
            "atmakaraka_planet": "Sun",
            "atmakaraka_sign": "Leo",
        },
        "highlights": [_highlight(body="A year of steady pressure.")],
        "parashari": {
            "periods": [{"level": "maha", "lord": "Venus", "start": "2026-01-01", "end": "2026-12-31"}],
            "transits": [
                {
                    "planet": "Saturn",
                    "date": "2026-07-14",
                    "from_sign": "Pisces",
                    "to_sign": "Aries",
                    "house_from_lagna": 6,
                    "house_from_moon": 10,
                }
            ],
            "sade_sati": {"phase_at_start": "Inactive", "phase_at_end": "Rising", "changed": True},
            "sections": [{"key": "dasha", "title": "Dasha story", "body": "Text."}],
        },
        "jaimini": {
            "chara_dasha": [
                {"sign": "Sagittarius", "level": "maha", "start": "2026-01-01", "end": "2026-12-31", "house_from_lagna": 2}
            ],
            "gochar": [
                {
                    "karaka": "AmK",
                    "planet": "Jupiter",
                    "sign": "Cancer",
                    "starts_on": "2026-01-01",
                    "ends_on": "2026-06-30",
                    "relation": "aspects",
                    "target": "karaka sign",
                    "kind": "success",
                }
            ],
            "sections": [],
        },
        "rules_matches": [{"name": "Gajakesari", "sentiment": "positive", "strength": 4, "summary": "Jupiter with Moon."}],
        "synthesis": {"body": "Why it happened."},
        "degraded": False,
        "engine": "free_lite",
        "free_questions_remaining": 7,
        "token_balance": 42,
    }
    base.update(overrides)
    return base


class TestResponseContract:
    def test_round_trips_the_plan_contract(self):
        data = YearlyReportResponse(**_response())

        assert data.year == 2026
        assert data.framing == "current"
        assert data.identity.rashi == "Cancer"
        assert data.highlights[0].body == "A year of steady pressure."
        assert data.parashari.periods[0].level == "maha"
        assert data.parashari.transits[0].house_from_moon == 10
        assert data.jaimini.gochar[0].kind == "success"
        assert data.synthesis.body == "Why it happened."
        assert data.degraded is False
        assert data.engine == "free_lite"

    def test_synthesis_is_optional_and_null_when_degraded(self):
        data = YearlyReportResponse(
            **_response(synthesis=None, degraded=True, jaimini={"chara_dasha": [], "gochar": [], "sections": []})
        )

        assert data.synthesis is None
        assert data.degraded is True

    def test_highlight_body_defaults_to_none(self):
        card = YearlyHighlight(**_highlight())

        assert card.body is None

    @pytest.mark.parametrize("field", ["lens", "tag"])
    @pytest.mark.parametrize("value", ["excellent", "STRONG", "", "unknown"])
    def test_highlight_enums_are_strict(self, field, value):
        with pytest.raises(ValidationError):
            YearlyHighlight(**_highlight(**{field: value}))

    @pytest.mark.parametrize("value", ["retrograde", "Mars", 1])
    def test_transit_planet_is_one_of_the_four_slow_bodies(self, value):
        with pytest.raises(ValidationError):
            YearlyReportResponse(
                **_response(
                    parashari={
                        "periods": [],
                        "transits": [
                            {
                                "planet": value,
                                "date": "2026-07-14",
                                "from_sign": "Pisces",
                                "to_sign": "Aries",
                                "house_from_lagna": 6,
                                "house_from_moon": 10,
                            }
                        ],
                        "sade_sati": {"phase_at_start": "a", "phase_at_end": "b", "changed": False},
                        "sections": [],
                    }
                )
            )

    def test_lens_containers_reject_unknown_trigger_kinds(self):
        with pytest.raises(ValidationError):
            JaiminiLens(
                chara_dasha=[],
                gochar=[
                    {
                        "karaka": "AK",
                        "planet": "Jupiter",
                        "sign": "Cancer",
                        "starts_on": "2026-01-01",
                        "ends_on": "2026-06-30",
                        "relation": "occupies",
                        "target": "dasha sign",
                        "kind": "blessing",
                    }
                ],
                sections=[],
            )

    def test_premium_engine_marker_is_accepted(self):
        data = YearlyReportResponse(**_response(engine="premium_thinking"))

        assert data.engine == "premium_thinking"
