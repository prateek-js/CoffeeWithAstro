"""
Tests for the Yearly Report service (YR-04) — pure, no I/O.

Covers the deterministic facts builder (YR-04a): dasha windows clipped to
the year, transit events with sign-based houses, transit segments incl.
retrograde re-entries, Chara Dasha rows, gochar triggers, Sade Sati span,
and every ValueError path.
"""
from __future__ import annotations

import copy
import json
from datetime import date, datetime, timedelta, timezone

import pytest

from app.astro.constants import SIGN_NAMES
from app.astro.jaimini import rashi_drishti_signs
from app.services.yearly_report_service import (
    build_yearly_facts,
    framing_for_year,
)

NOW = datetime(2026, 10, 27, 9, 30, tzinfo=timezone.utc)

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
    """A hand-built chart: Lagna Scorpio (7), Moon Cancer (3), dasha tree
    and Chara Dasha tree covering 2026."""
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
                                {
                                    "lord": "Saturn",
                                    "start_date": "2026-02-10",
                                    "end_date": "2026-05-11",
                                },
                                {
                                    "lord": "Mercury",
                                    "start_date": "2026-05-11",
                                    "end_date": "2026-08-10",
                                },
                            ],
                        },
                        {
                            "lord": "Ketu",
                            "start_date": "2026-06-15",
                            "end_date": "2027-02-01",
                            "pratyantars": [
                                {
                                    "lord": "Venus",
                                    "start_date": "2026-06-15",
                                    "end_date": "2026-09-13",
                                },
                                {
                                    "lord": "Sun",
                                    "start_date": "2026-09-13",
                                    "end_date": "2026-12-12",
                                },
                                {
                                    "lord": "Moon",
                                    "start_date": "2026-12-12",
                                    "end_date": "2027-02-01",
                                },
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
                                {
                                    "lord": "Moon",
                                    "start_date": "2026-06-15",
                                    "end_date": "2026-08-14",
                                }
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


def _facts(year: int = 2026, rules_matches=None, **overrides) -> dict:
    chart = copy.deepcopy(_chart())
    for key, value in overrides.items():
        if value is None:
            chart.pop(key, None)
        else:
            chart[key] = value
    return build_yearly_facts(chart, year, NOW, rules_matches=rules_matches)


class TestFraming:
    def test_past_current_future(self):
        assert framing_for_year(2024, NOW) == "past"
        assert framing_for_year(2026, NOW) == "current"
        assert framing_for_year(2027, NOW) == "future"


class TestIdentity:
    def test_identity_block_comes_from_the_chart(self):
        facts = _facts()

        assert facts["identity"] == {
            "rashi": "Cancer",
            "nakshatra": "Pushya",
            "pada": 2,
            "lagna": "Scorpio",
            "atmakaraka_planet": "Sun",
            "atmakaraka_sign": "Leo",
        }


class TestVimshottariPeriods:
    def test_windows_overlapping_the_year_are_clipped_to_it(self):
        periods = _facts()["vimshottari"]["periods"]

        maha = next(p for p in periods if p["level"] == "maha" and p["lord"] == "Ketu")
        assert (maha["start"], maha["end"]) == ("2026-01-01", "2026-06-14")
        venus = next(p for p in periods if p["level"] == "maha" and p["lord"] == "Venus")
        assert (venus["start"], venus["end"]) == ("2026-06-15", "2026-12-31")
        # The 2026-06-15 boundary belongs to the new antardasha.
        antars = [p for p in periods if p["level"] == "antar"]
        assert (antars[0]["start"], antars[0]["end"]) == ("2026-01-01", "2026-06-14")
        assert (antars[1]["start"], antars[1]["end"]) == ("2026-06-15", "2026-12-31")

    def test_pratyantars_inside_the_year_are_kept(self):
        periods = [
            p for p in _facts()["vimshottari"]["periods"]
            if p["level"] == "pratyantar"
        ]

        lords = [p["lord"] for p in periods]
        assert "Saturn" in lords      # 2026-02-10..05-11
        assert "Mercury" in lords     # 2026-05-11..08-10 (clipped)
        assert "Venus" in lords       # Venus maha first pratyantar
        mercury = next(p for p in periods if p["lord"] == "Mercury")
        assert (mercury["start"], mercury["end"]) == ("2026-05-11", "2026-08-09")

    def test_facts_carry_the_transit_segments(self):
        facts = _facts()

        assert facts["segments"], "slow-planet segments are part of the facts"

    def test_windows_outside_the_year_are_dropped(self):
        periods = _facts(2025)["vimshottari"]["periods"]

        assert all(p["start"].startswith("2025") for p in periods)
        assert all(p["end"].startswith("2025") for p in periods)

    def test_leap_year_end_is_respected(self):
        periods = _facts(2024)["vimshottari"]["periods"]

        venus_like = [p for p in periods if p["end"] == "2024-12-31"]
        assert venus_like  # the last window clips to Dec 31 of a leap year

    def test_missing_dasha_tree_raises_value_error(self):
        with pytest.raises(ValueError, match="dasha tree"):
            _facts(dashas=None)

    def test_year_outside_the_tree_raises_value_error(self):
        with pytest.raises(ValueError, match="does not cover 2100"):
            _facts(2100)


class TestTransitEvents:
    def test_events_carry_sign_based_houses(self):
        # Real ephemeris: Saturn → Aries on 2026-05-20-ish; regardless of
        # exact date, houses must be inclusive-zodiacal from Lagna/Moon.
        events = _facts()["transits"]

        assert events, "2026 has Saturn/Jupiter/Rahu crossings"
        for event in events:
            assert 1 <= event["house_from_lagna"] <= 12
            assert 1 <= event["house_from_moon"] <= 12
            to_index = SIGN_NAMES.index(event["to_sign"])
            assert event["house_from_lagna"] == (to_index - 7) % 12 + 1
            assert event["house_from_moon"] == (to_index - 3) % 12 + 1

    def test_known_2026_jupiter_ingress_is_present_with_houses(self):
        """Jupiter enters sidereal Cancer on 2026-06-01 (UT, per the same
        pyswisseph build the suite runs against)."""
        facts = _facts()

        jupiter = [
            e for e in facts["transits"]
            if e["planet"] == "Jupiter" and e["to_sign"] == "Cancer"
        ]
        assert jupiter and jupiter[0]["date"] == "2026-06-01"
        # Cancer from Scorpio lagna = 9th; from Cancer Moon = 1st.
        assert jupiter[0]["house_from_lagna"] == 9
        assert jupiter[0]["house_from_moon"] == 1

    def test_december_31_crossing_stays_in_the_year(self):
        # A window ending exactly at the year end (the scanner is asked for
        # one extra day) must not swallow a Dec-31-dated crossing.
        events = _facts(2025)["transits"]

        for event in events:
            assert event["date"] <= "2025-12-31"


class TestSegments:
    def test_each_planet_gets_segments_covering_the_whole_year(self):
        facts = _facts()

        for planet in ("Jupiter", "Saturn", "Rahu", "Ketu"):
            segments = [
                s for s in facts["segments"] if s["planet"] == planet
            ]
            assert segments, planet
            assert segments[0]["starts_on"] == "2026-01-01"
            assert segments[-1]["ends_on"] == "2026-12-31"
            for earlier, later in zip(segments, segments[1:]):
                assert earlier["ends_on"] < later["starts_on"]

    def test_segment_signs_follow_the_year_ingresses(self):
        facts = _facts()

        jupiter_segments = [
            s for s in facts["segments"] if s["planet"] == "Jupiter"
        ]
        # Jupiter starts 2026 in Gemini and enters Cancer on 2026-06-01.
        assert jupiter_segments[0]["sign"] == "Gemini"
        crossed = [s for s in jupiter_segments if s["sign"] == "Cancer"]
        assert crossed and crossed[0]["starts_on"] == "2026-06-01"

    def test_a_zero_length_final_segment_is_not_emitted(self):
        facts = _facts()

        for planet in ("Jupiter", "Saturn", "Rahu", "Ketu"):
            segments = [s for s in facts["segments"] if s["planet"] == planet]
            for segment in segments:
                assert segment["starts_on"] <= segment["ends_on"]


class TestCharaDashaRows:
    def test_overlapping_windows_with_house_from_lagna(self):
        rows = _facts()["jaimini"]["chara_dasha"]

        maha = next(r for r in rows if r["level"] == "maha")
        assert maha["sign"] == "Sagittarius"
        assert (maha["start"], maha["end"]) == ("2026-01-01", "2026-12-31")
        # Sagittarius (8) from Scorpio (7) lagna = 2nd.
        assert maha["house_from_lagna"] == 2
        antar = next(r for r in rows if r["level"] == "antar")
        assert antar["sign"] == "Taurus"
        assert antar["house_from_lagna"] == 7

    def test_missing_chara_dasha_raises_value_error(self):
        with pytest.raises(ValueError, match="Chara Dasha"):
            chart = copy.deepcopy(_chart())
            chart["jaimini"]["chara_dasha"]["dashas"] = []
            build_yearly_facts(chart, 2026, NOW)

    def test_year_outside_chara_dasha_raises_value_error(self):
        with pytest.raises(ValueError, match="does not cover 2050"):
            _facts(2050)


class TestGochar:
    def test_triggers_reference_karakas_segments_and_kinds(self):
        facts = _facts()

        for trigger in facts["jaimini"]["gochar"]:
            assert trigger["karaka"] in {"AK", "AmK", "BK", "MK", "PK", "GK", "DK"}
            assert trigger["planet"] in {"Jupiter", "Saturn", "Rahu", "Ketu"}
            assert trigger["kind"] == (
                "success" if trigger["planet"] == "Jupiter" else "friction"
            )
            assert trigger["relation"] in {"occupies", "aspects"}
            assert trigger["target"] in {"karaka sign", "dasha sign"}

    def test_occupies_beats_aspects_and_never_both(self):
        # Jupiter (PK) sits in Sagittarius and the 2026 Chara Dasha antar
        # sign is Taurus... neither occupied; but Saturn (DK) sits in
        # Cancer and transits Cancer from 2026-06-01 (Ketu's opposite
        # crossing aside, Jupiter enters Cancer too) — the segment in
        # Cancer must record "occupies" against DK's karaka sign.
        facts = _facts()

        occupying = [
            t for t in facts["jaimini"]["gochar"]
            if t["karaka"] == "DK"
            and t["planet"] == "Jupiter"
            and t["target"] == "karaka sign"
        ]
        assert occupying
        assert all(t["relation"] == "occupies" and t["sign"] == "Cancer" for t in occupying)
        # A planet in the target's own sign is never ALSO counted as
        # aspecting that same target (the dasha-sign trigger above is a
        # different target — Cancer aspects Taurus by rashi drishti).
        aspects = [
            t for t in facts["jaimini"]["gochar"]
            if t["karaka"] == "DK"
            and t["planet"] == "Jupiter"
            and t["target"] == "karaka sign"
        ]
        assert all(t["relation"] == "occupies" for t in aspects)


class TestSadeSati:
    def test_span_carries_both_end_phases(self):
        span = _facts()["sade_sati"]

        assert set(span) == {"phase_at_start", "phase_at_end", "changed"}
        assert span["phase_at_start"]
        assert span["phase_at_end"]
        assert isinstance(span["changed"], bool)


class TestValueErrorPaths:
    @pytest.mark.parametrize(
        "mutate, message",
        [
            (lambda c: c.pop("planets"), "no Moon position"),
            (lambda c: c["jaimini"].update(karakas=[]), "no Atmakaraka"),
            (lambda c: c["jaimini"].pop("rashi_drishti"), "Rashi Drishti"),
            (lambda c: c["jaimini"].pop("chara_dasha"), "Chara Dasha"),
        ],
    )
    def test_missing_pieces_raise_value_error(self, mutate, message):
        chart = copy.deepcopy(_chart())
        mutate(chart)

        with pytest.raises(ValueError, match=message):
            build_yearly_facts(chart, 2026, NOW)

    def test_missing_ascendant_raises_value_error(self):
        chart = copy.deepcopy(_chart())
        chart["planets"] = [p for p in chart["planets"] if p["name"] != "Ascendant"]

        with pytest.raises(ValueError, match="Ascendant"):
            build_yearly_facts(chart, 2026, NOW)


class TestRulesPayload:
    def test_rules_render_visible_fields_only(self):
        class Rule:
            name = "Gajakesari"
            sentiment = "positive"
            strength = 4
            summary = "Jupiter conjunct Moon"
            condition_tree = {"should": "never appear"}

        facts = _facts(rules_matches=[Rule()])

        assert facts["rules_matches"] == [
            {
                "name": "Gajakesari",
                "sentiment": "positive",
                "strength": 4,
                "summary": "Jupiter conjunct Moon",
            }
        ]

    def test_no_rules_means_empty_list(self):
        assert _facts(rules_matches=None)["rules_matches"] == []


# ---------------------------------------------------------------------------
# build_highlights (YR-04b)
# ---------------------------------------------------------------------------

from app.services.yearly_report_service import build_highlights


class TestBuildHighlights:
    def test_deterministic_same_facts_same_cards(self):
        facts = _facts()

        assert build_highlights(facts) == build_highlights(facts)

    def test_at_most_five_cards_with_stable_ids(self):
        cards = build_highlights(_facts())

        assert 1 <= len(cards) <= 5
        assert [c["id"] for c in cards] == [f"h{i+1}" for i in range(len(cards))]

    def test_every_card_is_complete(self):
        for card in build_highlights(_facts()):
            assert card["title"]
            assert card["when"]
            assert card["driver"]
            assert card["lens"] in {"parashari", "jaimini", "both"}
            assert card["tag"] in {"strong", "moderate", "watchful"}
            assert card["body"] is None  # AI layer fills this later

    def test_quiet_year_still_yields_one_card(self):
        # 2025: no dasha boundary inside the year in the fixture tree... but
        # the fixture has a 2026-06-15 maha boundary, so use 2025 and check
        # the fallback path instead by stripping events via a bare chart.
        facts = _facts(2025)
        facts["transits"] = []
        facts["jaimini"]["gochar"] = []
        facts["sade_sati"] = {
            "phase_at_start": "Inactive",
            "phase_at_end": "Inactive",
            "changed": False,
        }
        facts["vimshottari"]["periods"] = [
            p for p in facts["vimshottari"]["periods"] if p["start"] == "2025-01-01"
        ]

        cards = build_highlights(facts)

        assert cards, "never an empty highlight list"

    def test_sade_sati_change_outranks_other_events(self):
        facts = _facts()
        facts["sade_sati"] = {
            "phase_at_start": "Rising",
            "phase_at_end": "Peak",
            "changed": True,
        }

        cards = build_highlights(facts)

        assert any("demanding chapter" in c["title"] for c in cards)

    def test_tag_follows_the_planet_table(self):
        from app.services.yearly_report_service import _tag_for

        assert _tag_for("Jupiter") == "strong"
        for planet in ("Saturn", "Rahu", "Ketu"):
            assert _tag_for(planet) == "watchful"
        assert _tag_for(None) == "moderate"

    def test_ingress_card_tag_comes_from_the_moving_planet(self):
        facts = _facts()
        facts["sade_sati"] = {"phase_at_start": "Inactive", "phase_at_end": "Inactive", "changed": False}
        facts["jaimini"]["gochar"] = []
        facts["vimshottari"]["periods"] = [
            p for p in facts["vimshottari"]["periods"] if p["start"] == "2026-01-01"
        ]
        facts["transits"] = [
            {"planet": "Jupiter", "date": "2026-03-01", "from_sign": "Gemini", "to_sign": "Cancer",
             "house_from_lagna": 6, "house_from_moon": 1},
            {"planet": "Saturn", "date": "2026-07-01", "from_sign": "Pisces", "to_sign": "Aries",
             "house_from_lagna": 6, "house_from_moon": 10},
        ]

        by_when = {c["when"]: c for c in build_highlights(facts)}

        assert by_when["2026-03-01"]["tag"] == "strong"
        assert by_when["2026-07-01"]["tag"] == "watchful"

    def test_card_text_is_free_of_astrological_jargon(self):
        from app.services.yearly_report_service import find_jargon

        facts = _facts()
        facts["sade_sati"] = {"phase_at_start": "Rising", "phase_at_end": "Peak", "changed": True}
        facts["rules_matches"] = [{"name": "gaja_kesari_yoga", "sentiment": "positive", "strength": 4,
                                   "summary": "Jupiter conjunct Moon"}]

        for card in build_highlights(facts):
            text = " ".join([card["title"], card["when"], card["driver"]])
            assert find_jargon(text) == [], text
            assert "yoga" not in text.lower() and "house" not in text.lower()

    def test_card_timing_is_calendar_dates_only(self):
        import re

        facts = _facts()
        facts["sade_sati"] = {"phase_at_start": "Rising", "phase_at_end": "Peak", "changed": True}

        for card in build_highlights(facts):
            assert card["when"].startswith("throughout") or re.match(
                r"^\d{4}-\d{2}-\d{2}( → \d{4}-\d{2}-\d{2})?$", card["when"]
            ), card["when"]

    def test_cards_are_ordered_by_date(self):
        facts = _facts()

        cards = build_highlights(facts)

        dates = [c["when"].split(" → ")[0] for c in cards]
        assert dates == sorted(dates)

    def test_ketu_ingresses_do_not_duplicate_rahu_cards(self):
        facts = _facts()
        facts["sade_sati"] = {"phase_at_start": "Inactive", "phase_at_end": "Inactive", "changed": False}
        facts["jaimini"]["gochar"] = []
        facts["vimshottari"]["periods"] = [
            p for p in facts["vimshottari"]["periods"] if p["start"] == "2026-01-01"
        ]
        facts["transits"] = [
            {"planet": "Ketu", "date": "2026-05-01", "from_sign": "Leo", "to_sign": "Cancer",
             "house_from_lagna": 6, "house_from_moon": 1},
        ]

        cards = build_highlights(facts)

        # Only the quiet-year fallback card: the Ketu crossing made no card.
        assert [c["title"] for c in cards] == ["A steady year"]


# ---------------------------------------------------------------------------
# Prompt + parser (YR-04c)
# ---------------------------------------------------------------------------

import json as _json

from app.services.ai_provider import FALLBACK_MARKER
from app.services.yearly_report_service import (
    YEARLY_REPORT_SYSTEM_PROMPT,
    build_user_payload,
    parse_report,
)


class TestPrompt:
    def test_prompt_carries_the_contract(self):
        for marker in (
            "knows nothing about astrology",
            "authoritative",
            "Never invent positions",
            "Never use astrological vocabulary",
            "Describe timing ONLY with the calendar",
            "everyday topics",
            "reread your text",
            "internal labels",
            "Name tensions honestly",
            "guidance and tendencies, not fate",
            "medical, legal or financial",
            '"highlights"',
            '"synthesis"',
        ):
            assert marker in YEARLY_REPORT_SYSTEM_PROMPT, marker

    def test_prompt_forbids_the_jargon_the_guard_catches(self):
        from app.services.yearly_report_service import _JARGON_RE  # noqa: F401

        for term in ("dasha", "Sade Sati", "nakshatra", "karaka", "Saturn", "Jupiter", "Rahu", "Ketu"):
            assert term in YEARLY_REPORT_SYSTEM_PROMPT, term

    def test_prompt_no_longer_invites_parenthetical_jargon(self):
        assert "in parentheses only when it helps" not in YEARLY_REPORT_SYSTEM_PROMPT
        assert "(Sade Sati peak)" not in YEARLY_REPORT_SYSTEM_PROMPT


class TestBuildUserPayload:
    def test_payload_carries_facts_highlight_ids_and_framing(self):
        facts = _facts()
        highlights = build_highlights(facts)

        sent = _json.loads(build_user_payload(facts, highlights))

        assert sent["identity"]["rashi"] == "Cancer"
        assert sent["parashari"]["periods"], "dasha windows must reach the model"
        assert sent["jaimini"]["gochar"], "gochar triggers must reach the model"
        assert [h["id"] for h in sent["highlights"]] == [c["id"] for c in highlights]
        # Houses are precomputed in the payload — the model never counts.
        saturn_event = next(
            (e for e in sent["parashari"]["transits"] if e["planet"] == "Jupiter"), None
        )
        assert saturn_event and saturn_event["house_from_moon"] == 1

    @pytest.mark.parametrize(
        "year, expected_line",
        [
            (2025, "looking BACK"),
            (2026, "RUNNING year"),
            (2032, "looks AHEAD"),
        ],
    )
    def test_framing_line_matches_the_year(self, year, expected_line):
        facts = _facts(year)

        assert expected_line in _json.loads(build_user_payload(facts, []))["framing"]


class TestParseReport:
    _FULL = _json.dumps(
        {
            "highlights": {"h1": "Card one body.", "h9": "Unknown id body."},
            "parashari": {"sections": [{"key": "dasha", "title": "Work and money", "body": "Para text."}]},
            "jaimini": {"sections": [{"key": "ak", "title": "Soul", "body": "Soul text."}]},
            "synthesis": "Why it happened.",
        }
    )

    def _cards(self):
        return [
            {"id": "h1", "title": "t", "when": "w", "lens": "parashari", "tag": "moderate", "driver": "d", "body": None}
        ]

    def test_full_output_is_parsed_and_known_ids_survive(self):
        narrative, degraded = parse_report(self._FULL, self._cards())

        assert degraded is False
        assert narrative["highlight_bodies"] == {"h1": "Card one body."}
        assert narrative["parashari_sections"][0]["key"] == "dasha"
        assert narrative["jaimini_sections"][0]["body"] == "Soul text."
        assert narrative["synthesis"] == "Why it happened."

    def test_items_with_astrological_jargon_are_dropped_not_shown(self, caplog):
        raw = _json.dumps(
            {
                "highlights": {"h1": "Saturn presses on your career."},
                "parashari": {
                    "sections": [
                        {"key": "a", "title": "Your dasha story", "body": "Plain body."},
                        {"key": "b", "title": "Work and money", "body": "A Mahadasha begins in May."},
                        {"key": "c", "title": "Relationships", "body": "Calm until mid-June."},
                    ]
                },
                "jaimini": {"sections": [{"key": "d", "title": "Home", "body": "The Jupiter transit helps."}]},
                "synthesis": "It is the Sade Sati that explains the year.",
            }
        )

        with caplog.at_level("WARNING"):
            narrative, degraded = parse_report(raw, self._cards())

        assert narrative["highlight_bodies"] == {}
        assert [s["key"] for s in narrative["parashari_sections"]] == ["c"]
        assert narrative["jaimini_sections"] == []
        assert narrative["synthesis"] is None
        # Something clean survived, so the report is served, not degraded.
        assert degraded is False
        assert "dropped AI text containing astrological jargon" in caplog.text
        assert "saturn" in caplog.text and "dasha" in caplog.text

    def test_all_jargon_output_degrades_to_facts_only(self):
        raw = _json.dumps({"synthesis": "Rahu and Ketu explain it all."})

        narrative, degraded = parse_report(raw, self._cards())

        assert degraded is True
        assert narrative["synthesis"] is None

    def test_everyday_words_are_not_flagged(self):
        from app.services.yearly_report_service import find_jargon

        text = "The sun is out, a full moon in March, cancer screening, leo the cat, a mercurial boss."
        assert find_jargon(text) == []
        assert find_jargon("Saturn and RAHU, the Mahadasha") == ["mahadasha", "rahu", "saturn"]

    def test_unknown_highlight_ids_are_dropped(self):
        narrative, degraded = parse_report(
            _json.dumps({"highlights": {"h9": "Nope.", "h1": "Yes."}}), self._cards()
        )

        assert narrative["highlight_bodies"] == {"h1": "Yes."}
        assert degraded is False

    def test_partial_output_is_served_not_degraded(self):
        narrative, degraded = parse_report(_json.dumps({"synthesis": "Only this."}), self._cards())

        assert degraded is False
        assert narrative["synthesis"] == "Only this."
        assert narrative["parashari_sections"] == []

    @pytest.mark.parametrize(
        "raw",
        [
            "",
            "not json at all",
            "[1, 2]",
            '"just a string"',
            "{}",
            _json.dumps({"highlights": {"h1": ""}}),
            _json.dumps({"parashari": {"sections": [{"key": "x", "body": "  "}]}}, ),
            FALLBACK_MARKER + '\n{"fallback": true}',
            "  " + FALLBACK_MARKER,
        ],
    )
    def test_unusable_output_degrades_to_facts_only(self, raw):
        narrative, degraded = parse_report(raw, self._cards())

        assert degraded is True
        assert narrative["highlight_bodies"] == {}
        assert narrative["parashari_sections"] == []
        assert narrative["jaimini_sections"] == []
        assert narrative["synthesis"] is None
