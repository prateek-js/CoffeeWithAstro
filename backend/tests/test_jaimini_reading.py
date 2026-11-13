"""
Tests for the Jaimini AI life reading (POST /jaimini/reading).

Covers:
  - build_reading_input: exact input schema, all 12 drishti entries, the
    current Chara Dasha (incl. second cycle and boundary dates), only the
    four slow-planet transits, and every ValueError case
  - parse_sections: canned fallback, empty, non-JSON, partial and full output
  - the endpoint: 404/403 before any quota, 402 short-circuit before chart/AI,
    422 + refund for an unusable chart, success shape and prompt assertions,
    degraded responses refunding, admin bypass and premium model selection

Patches are applied at the import site (app.routers.jaimini_reading.X).
"""
from __future__ import annotations

import copy
import json
from contextlib import ExitStack
from datetime import datetime, timezone
from unittest.mock import AsyncMock, patch

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.astro.constants import SIGN_NAMES
from app.astro.jaimini import rashi_drishti_signs
from app.services.ai_provider import FALLBACK_MARKER
from app.services.ai_quota import QuotaResult
from app.services.jaimini_reading_service import (
    READING_SYSTEM_PROMPT,
    SECTION_TITLES,
    build_reading_input,
    compute_layers,
    parse_sections,
)

from tests.conftest import (
    FakeDB,
    clear_app_overrides as _clear_overrides,
    make_authenticated_user,
    make_kundli as _make_kundli,
    override_app_with_db,
)

NOW = datetime(2026, 10, 27, 9, 30, tzinfo=timezone.utc)

KARAKAS = [
    ("Atmakaraka", "AK", "Sun", 1),
    ("Amatyakaraka", "AmK", "Moon", 4),
    ("Bhratrikaraka", "BK", "Mars", 9),
    ("Matrikaraka", "MK", "Mercury", 5),
    ("Putrakaraka", "PK", "Jupiter", 8),
    ("Gnatikaraka", "GK", "Venus", 1),
    ("Darakaraka", "DK", "Saturn", 11),
]


def _chart() -> dict:
    """A hand-built chart with the Jaimini block and a transit snapshot."""
    return {
        "jaimini": {
            "karaka_scheme": 7,
            "lagna_sign_index": 7,
            "lagna_sign_name": "Scorpio",
            "karakas": [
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
            ],
            "rashi_drishti": {
                "sign_aspects": [rashi_drishti_signs(s) for s in range(12)],
                "planets": [],
            },
            "karakamsa": {"sign_index": 5, "sign_name": "Virgo", "planets": ["Sun"]},
            "chara_dasha": {
                "direction": "forward",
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
                        "antardashas": [],
                    },
                    {
                        "sign_index": 0,
                        "sign": "Aries",
                        "cycle": 2,
                        "years": 8,
                        "start_date": "2034-06-25",
                        "end_date": "2042-06-25",
                        "antardashas": [],
                    },
                ],
            },
        },
        "transit_planets": [
            {"name": "Sun", "sign_name": "Libra"},
            {"name": "Moon", "sign_name": "Aries"},
            {"name": "Jupiter", "sign_name": "Cancer"},
            {"name": "Saturn", "sign_name": "Pisces"},
            {"name": "Rahu", "sign_name": "Aquarius"},
            {"name": "Ketu", "sign_name": "Leo"},
        ],
    }


# ---------------------------------------------------------------------------
# build_reading_input
# ---------------------------------------------------------------------------


class TestBuildReadingInput:
    def test_matches_the_documented_schema(self):
        data = build_reading_input(_chart(), NOW)

        assert set(data) == {
            "meta",
            "chara_karakas",
            "rasi_drishti_map",
            "chara_dasha_timeline",
            "current_transits",
            "computed_layers",
        }
        assert data["meta"] == {
            "ascendant_rasi": "Scorpio",
            "karakamsha_lagna": "Virgo",
        }
        assert list(data["chara_karakas"]) == ["AK", "AmK", "BK", "MK", "PK", "GK", "DK"]
        assert data["chara_karakas"]["BK"] == {
            "planet": "Mars",
            "domain": "Siblings, mentors, father figure, efforts",
            "rasi_sign": "Capricorn",
        }
        assert data["chara_karakas"]["GK"]["rasi_sign"] == "Taurus"

    def test_rasi_drishti_map_has_all_twelve_signs_by_name(self):
        drishti = build_reading_input(_chart(), NOW)["rasi_drishti_map"]

        assert list(drishti) == SIGN_NAMES
        # Dual sign aspects the other dual signs; movable skips the adjacent fixed one.
        assert sorted(drishti["Sagittarius"]) == ["Gemini", "Pisces", "Virgo"]
        assert sorted(drishti["Cancer"]) == ["Aquarius", "Scorpio", "Taurus"]

    def test_current_dasha_is_the_period_containing_today(self):
        data = build_reading_input(_chart(), NOW)

        assert data["chara_dasha_timeline"]["current_dasha"] == {
            "sign": "Sagittarius",
            "start_date": "2024-06-25",
            "end_date": "2034-06-25",
        }

    def test_dasha_start_date_is_inclusive_and_end_date_exclusive(self):
        on_start = build_reading_input(_chart(), datetime(2024, 6, 25, tzinfo=timezone.utc))
        on_end = build_reading_input(_chart(), datetime(2034, 6, 25, tzinfo=timezone.utc))

        assert on_start["chara_dasha_timeline"]["current_dasha"]["sign"] == "Sagittarius"
        # The boundary day belongs to the next period (the second-cycle Aries).
        end_dasha = on_end["chara_dasha_timeline"]["current_dasha"]
        assert end_dasha["sign"] == "Aries"
        assert end_dasha["start_date"] == "2034-06-25"

    def test_second_cycle_period_is_found(self):
        data = build_reading_input(_chart(), datetime(2040, 1, 1, tzinfo=timezone.utc))

        assert data["chara_dasha_timeline"]["current_dasha"] == {
            "sign": "Aries",
            "start_date": "2034-06-25",
            "end_date": "2042-06-25",
        }

    def test_only_the_four_slow_planets_are_included_with_fixed_natures(self):
        transits = build_reading_input(_chart(), NOW)["current_transits"]

        assert list(transits) == ["Jupiter", "Saturn", "Rahu", "Ketu"]
        assert transits["Jupiter"] == {
            "sign": "Cancer",
            "nature": "Benefic - Expansion, Success, Grace",
        }
        assert transits["Saturn"]["sign"] == "Pisces"
        assert transits["Saturn"]["nature"] == "Malefic - Delay, Friction, Reality Check"
        assert transits["Rahu"]["nature"] == "Malefic - Obsession, Sudden shifts, Illusion"
        assert transits["Ketu"]["nature"] == "Malefic - Detachment, Loss, Spiritual routing"

    def test_is_json_serialisable(self):
        json.dumps(build_reading_input(_chart(), NOW))

    @pytest.mark.parametrize(
        "mutate, message",
        [
            (lambda c: c.pop("jaimini"), "no Jaimini data"),
            (lambda c: c["jaimini"].update(karakamsa=None), "no Karakamsa"),
            (lambda c: c["jaimini"]["karakas"].pop(), "missing chara karakas: DK"),
            (lambda c: c["jaimini"]["rashi_drishti"].update(sign_aspects=[]), "Rashi Drishti"),
            (lambda c: c["jaimini"]["chara_dasha"].update(dashas=[]), "No Chara Dasha period"),
            (lambda c: c.pop("transit_planets"), "Transit position for Jupiter"),
            (
                lambda c: c.update(
                    transit_planets=[p for p in c["transit_planets"] if p["name"] != "Ketu"]
                ),
                "Transit position for Ketu",
            ),
        ],
    )
    def test_missing_pieces_raise_value_error(self, mutate, message):
        chart = copy.deepcopy(_chart())
        mutate(chart)

        with pytest.raises(ValueError, match=message):
            build_reading_input(chart, NOW)


# ---------------------------------------------------------------------------
# compute_layers
#
# Fixture: Lagna Scorpio, Karakamsa Virgo, running Chara Dasha Sagittarius;
# transits Jupiter=Cancer (aspects Taurus, Scorpio, Aquarius), Saturn=Pisces
# (aspects Gemini, Virgo, Sagittarius), Rahu=Aquarius (aspects Aries, Cancer,
# Libra), Ketu=Leo (aspects Aries, Libra, Capricorn).
# ---------------------------------------------------------------------------


class TestComputedLayers:
    def _layers(self):
        return build_reading_input(_chart(), NOW)["computed_layers"]

    def test_every_karaka_has_all_four_layers_in_order(self):
        layers = self._layers()

        assert list(layers) == ["AK", "AmK", "BK", "MK", "PK", "GK", "DK"]
        for layer in layers.values():
            assert list(layer) == ["natal_promise", "soul_karma", "dasha_baseline", "gochar"]

    def test_atmakaraka_in_taurus_is_fully_worked_out(self):
        assert self._layers()["AK"] == {
            "natal_promise": {"house_from_ascendant": 7},
            "soul_karma": {"house_from_karakamsha": 9},
            "dasha_baseline": {"house_from_dasha_sign": 6, "quality": "challenging"},
            "gochar": {
                "on_karaka_sign": {
                    "Jupiter": "aspects",
                    "Saturn": "none",
                    "Rahu": "none",
                    "Ketu": "none",
                },
                "on_dasha_sign": {
                    "Jupiter": "none",
                    "Saturn": "aspects",
                    "Rahu": "none",
                    "Ketu": "none",
                },
                "success_triggers": ["Jupiter aspects the karaka's sign"],
                "friction_triggers": ["Saturn aspects the Dasha sign"],
            },
        }

    def test_house_counts_are_inclusive_from_each_reference_sign(self):
        layers = self._layers()

        # Mercury (MK) sits in the Karakamsa sign itself: house 1 from it.
        assert layers["MK"]["soul_karma"] == {"house_from_karakamsha": 1}
        # Jupiter (PK) sits in the Dasha sign itself: house 1, auspicious.
        assert layers["PK"]["dasha_baseline"] == {"house_from_dasha_sign": 1, "quality": "auspicious"}
        # Moon (AmK) in Leo: 10th from Scorpio, 12th from Virgo, 9th from Sagittarius.
        assert layers["AmK"]["natal_promise"] == {"house_from_ascendant": 10}
        assert layers["AmK"]["soul_karma"] == {"house_from_karakamsha": 12}
        assert layers["AmK"]["dasha_baseline"]["house_from_dasha_sign"] == 9

    def test_a_planet_in_the_same_sign_occupies_and_is_not_also_counted_as_aspecting(self):
        layer = self._layers()["DK"]["gochar"]

        assert layer["on_karaka_sign"]["Saturn"] == "occupies"
        assert layer["friction_triggers"] == [
            "Saturn occupies the karaka's sign",
            "Saturn aspects the Dasha sign",
        ]
        assert layer["success_triggers"] == []

    def test_aspect_from_a_different_sign_is_reported_as_aspects(self):
        # Mars (BK) in Capricorn is aspected by Ketu in Leo; Mars (BK) is house 2 from Sagittarius.
        layer = self._layers()["BK"]
        assert layer["gochar"]["on_karaka_sign"]["Ketu"] == "aspects"
        assert layer["gochar"]["friction_triggers"][0] == "Ketu aspects the karaka's sign"
        assert layer["dasha_baseline"] == {"house_from_dasha_sign": 2, "quality": "neutral"}

    def test_karaka_in_the_ketu_sign_is_occupied(self):
        assert self._layers()["AmK"]["gochar"]["friction_triggers"] == [
            "Ketu occupies the karaka's sign",
            "Saturn aspects the Dasha sign",
        ]

    @pytest.mark.parametrize(
        "house, quality",
        [
            (1, "auspicious"), (2, "neutral"), (3, "neutral"), (4, "auspicious"),
            (5, "auspicious"), (6, "challenging"), (7, "auspicious"), (8, "challenging"),
            (9, "auspicious"), (10, "auspicious"), (11, "auspicious"), (12, "challenging"),
        ],
    )
    def test_dasha_house_quality_follows_the_stated_rule(self, house, quality):
        data = build_reading_input(_chart(), NOW)
        karaka_sign = SIGN_NAMES.index(data["chara_karakas"]["AK"]["rasi_sign"])
        data["chara_dasha_timeline"]["current_dasha"]["sign"] = SIGN_NAMES[(karaka_sign - (house - 1)) % 12]

        baseline = compute_layers(data)["AK"]["dasha_baseline"]

        assert baseline == {"house_from_dasha_sign": house, "quality": quality}

    def test_only_jupiter_counts_as_success_and_only_saturn_rahu_ketu_as_friction(self):
        for layer in self._layers().values():
            for trigger in layer["gochar"]["success_triggers"]:
                assert trigger.startswith("Jupiter ")
            for trigger in layer["gochar"]["friction_triggers"]:
                assert trigger.split()[0] in {"Saturn", "Rahu", "Ketu"}


# ---------------------------------------------------------------------------
# parse_sections
# ---------------------------------------------------------------------------


class TestParseSections:
    def test_full_reading_is_returned_in_karaka_order_with_fixed_titles(self):
        raw = json.dumps({abbr: f"Text for {abbr}." for abbr in reversed(list(SECTION_TITLES))})

        sections, degraded = parse_sections(raw)

        assert degraded is False
        assert [s["key"] for s in sections] == ["AK", "AmK", "BK", "MK", "PK", "GK", "DK"]
        assert sections[0] == {
            "key": "AK",
            "title": "Soul & Purpose (Atmakaraka - AK)",
            "body": "Text for AK.",
        }
        assert sections[6]["title"] == "Partnership & Spouse (Darakaraka - DK)"

    def test_missing_and_blank_karakas_are_skipped(self):
        raw = json.dumps({"AK": "  Soul text  ", "BK": "   ", "GK": 42, "DK": "Spouse text"})

        sections, degraded = parse_sections(raw)

        assert degraded is False
        assert [(s["key"], s["body"]) for s in sections] == [
            ("AK", "Soul text"),
            ("DK", "Spouse text"),
        ]

    def test_list_of_paragraphs_is_joined(self):
        sections, degraded = parse_sections(json.dumps({"AK": ["One.", "", "Two."]}))

        assert degraded is False
        assert sections[0]["body"] == "One.\n\nTwo."

    @pytest.mark.parametrize(
        "raw",
        [
            "",
            "not json at all",
            "[1, 2]",
            '"just a string"',
            "{}",
            json.dumps({"AK": "", "unknown": "x"}),
            FALLBACK_MARKER + '\n{"fallback": true, "reply": "canned"}',
            "  " + FALLBACK_MARKER,
        ],
    )
    def test_unusable_output_is_one_degraded_section(self, raw):
        sections, degraded = parse_sections(raw)

        assert degraded is True
        assert len(sections) == 1
        assert sections[0]["key"] == "unavailable"
        assert sections[0]["title"] == "Reading unavailable"
        assert sections[0]["body"]


# ---------------------------------------------------------------------------
# Prompt
# ---------------------------------------------------------------------------


class TestPrompt:
    def test_prompt_carries_the_rules_and_output_contract(self):
        for marker in (
            "Jaimini Sutras",
            "Do not use Parashari aspects",
            "ascendant_rasi",
            "karakamsha_lagna",
            "current_dasha sign as House 1",
            "1, 4, 5, 7, 9, 10, 11",
            "6, 8, 12",
            "rasi_drishti_map",
            "Success/Relief Trigger",
            "Problem/Friction Trigger",
            "inclusive and zodiacal",
            "computed_layers",
            "authoritative",
            '"AK"',
            '"DK"',
        ):
            assert marker in READING_SYSTEM_PROMPT


# ---------------------------------------------------------------------------
# Endpoint
# ---------------------------------------------------------------------------

FULL_REPLY = json.dumps({abbr: f"Reading for {abbr}." for abbr in SECTION_TITLES})


def _post(client, body=None):
    return client.post(
        "/jaimini/reading", json={"kundli_id": "k-a"} if body is None else body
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
        body=None,
    ):
        from app.main import app

        override_app_with_db(
            app,
            FakeDB(db_returns if db_returns is not None else [_make_kundli("k-a")]),
            user=user,
        )
        with ExitStack() as stack:
            self.quota = stack.enter_context(
                patch(
                    "app.routers.jaimini_reading.check_and_consume_quota",
                    new_callable=AsyncMock,
                    return_value=QuotaResult(free_questions_remaining=7, token_balance=42),
                    side_effect=quota_side_effect,
                )
            )
            self.refund = stack.enter_context(
                patch("app.routers.jaimini_reading.refund_quota", new_callable=AsyncMock)
            )
            self.chart = stack.enter_context(
                patch(
                    "app.routers.jaimini_reading.generate_chart",
                    new_callable=AsyncMock,
                    return_value=chart if chart is not None else _chart(),
                )
            )
            self.ai = stack.enter_context(
                patch(
                    "app.routers.jaimini_reading.generate_text",
                    new_callable=AsyncMock,
                    return_value=raw,
                )
            )
            self.tier = stack.enter_context(
                patch(
                    "app.routers.jaimini_reading.subscription_service.get_subscription_tier",
                    new_callable=AsyncMock,
                    return_value=tier,
                )
            )
            try:
                client = TestClient(app, raise_server_exceptions=False)
                self.response = _post(client, body)
            finally:
                _clear_overrides(app)


class TestOwnership:
    def test_request_without_kundli_id_returns_422(self):
        run = _Run(body={})

        assert run.response.status_code == 422
        assert run.quota.await_count == 0

    def test_missing_kundli_returns_404_without_touching_quota(self):
        run = _Run(db_returns=[None])

        assert run.response.status_code == 404
        assert run.quota.await_count == 0
        assert run.chart.await_count == 0
        assert run.ai.await_count == 0

    def test_non_owner_returns_403_without_touching_quota(self):
        run = _Run(db_returns=[_make_kundli("k-a", owner="someone-else")])

        assert run.response.status_code == 403
        assert run.quota.await_count == 0
        assert run.chart.await_count == 0
        assert run.ai.await_count == 0

    def test_admin_may_read_another_users_kundli(self):
        run = _Run(
            db_returns=[_make_kundli("k-a", owner="someone-else")],
            user=make_authenticated_user(role="ADMIN"),
        )

        assert run.response.status_code == 200
        assert run.quota.await_args.kwargs["is_admin"] is True
        assert run.quota.await_args.kwargs["feature"] == "jaimini_reading"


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

    def test_unusable_chart_returns_422_and_refunds(self):
        chart = _chart()
        chart["jaimini"]["karakamsa"] = None
        run = _Run(chart=chart)

        assert run.response.status_code == 422
        assert "Karakamsa" in run.response.json()["detail"]
        assert run.quota.await_count == 1
        assert run.refund.await_count == 1
        assert run.refund.await_args.kwargs["feature"] == "jaimini_reading"
        assert run.ai.await_count == 0


class TestCachePolicy:
    def test_reading_is_cached_shared_and_only_when_parseable(self):
        run = _Run()

        policy = run.ai.await_args.kwargs["cache"]
        assert (policy.feature, policy.scope, policy.user_id) == ("jaimini_reading", "shared", None)
        assert policy.is_usable(FULL_REPLY) is True
        assert policy.is_usable("Sorry, I cannot help with that.") is False
        assert policy.is_usable("{}") is False


class TestSuccessfulReading:
    def test_response_matches_the_contract(self):
        run = _Run()

        assert run.response.status_code == 200
        data = run.response.json()
        assert set(data) == {
            "sections",
            "degraded",
            "current_dasha",
            "free_questions_remaining",
            "token_balance",
        }
        assert data["degraded"] is False
        assert [s["key"] for s in data["sections"]] == ["AK", "AmK", "BK", "MK", "PK", "GK", "DK"]
        assert data["sections"][2] == {
            "key": "BK",
            "title": "Siblings, Mentors & Efforts (Bhratrikaraka - BK)",
            "body": "Reading for BK.",
        }
        assert data["current_dasha"] == {
            "sign": "Sagittarius",
            "start_date": "2024-06-25",
            "end_date": "2034-06-25",
        }
        assert data["free_questions_remaining"] == 7
        assert data["token_balance"] == 42
        assert run.refund.await_count == 0

    def test_chart_is_requested_with_todays_transits(self):
        run = _Run()

        kwargs = run.chart.await_args.kwargs
        assert kwargs["kundli_id"] == "k-a"
        assert kwargs["house_system"] == "P"
        assert kwargs["transit_date"] == datetime.now(timezone.utc).date().isoformat()

    def test_prompts_carry_the_rules_and_the_input_document(self):
        run = _Run()

        system_prompt, user_prompt = run.ai.await_args.args
        assert system_prompt == READING_SYSTEM_PROMPT
        sent = json.loads(user_prompt)
        assert sent["meta"] == {"ascendant_rasi": "Scorpio", "karakamsha_lagna": "Virgo"}
        assert len(sent["rasi_drishti_map"]) == 12
        assert sent["current_transits"]["Saturn"]["sign"] == "Pisces"
        assert sent["computed_layers"]["AK"]["gochar"]["success_triggers"] == [
            "Jupiter aspects the karaka's sign"
        ]

    def test_premium_user_gets_premium_model(self):
        from app.config import settings

        run = _Run(tier="PREMIUM")

        assert run.response.status_code == 200
        assert run.ai.await_args.kwargs["model"] == settings.GEMINI_PREMIUM_MODEL

    def test_free_user_gets_default_model(self):
        from app.config import settings

        run = _Run(tier="FREE")

        assert run.ai.await_args.kwargs["model"] == settings.GEMINI_MODEL

    def test_admin_gets_premium_model_without_a_tier_lookup(self):
        from app.config import settings

        run = _Run(user=make_authenticated_user(role="ADMIN"))

        assert run.ai.await_args.kwargs["model"] == settings.GEMINI_PREMIUM_MODEL
        assert run.tier.await_count == 0


class TestDegradedReading:
    def test_canned_fallback_is_degraded_and_refunds_once(self):
        run = _Run(raw=FALLBACK_MARKER + '\n{"fallback": true}')

        assert run.response.status_code == 200
        data = run.response.json()
        assert data["degraded"] is True
        assert [s["key"] for s in data["sections"]] == ["unavailable"]
        assert data["current_dasha"]["sign"] == "Sagittarius"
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

    def test_partial_output_is_a_served_reading_and_not_refunded(self):
        run = _Run(raw=json.dumps({"AK": "Only the soul."}))

        data = run.response.json()
        assert data["degraded"] is False
        assert [s["key"] for s in data["sections"]] == ["AK"]
        assert run.refund.await_count == 0
