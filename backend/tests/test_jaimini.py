from __future__ import annotations

from datetime import datetime, timedelta

import pytest

from app.astro.constants import SIGN_NAMES
from app.astro.ephemeris import _build_planet_data
from app.astro.jaimini import (
    _antardasha_sequence,
    _chara_dasha_years,
    _sign_sequence,
    compute_chara_dasha,
    compute_jaimini,
    rashi_drishti_signs,
)

BIRTH = datetime(1990, 1, 1, 6, 0, 0)
IST = timedelta(hours=5, minutes=30)

_IDS = {"Sun": 0, "Moon": 1, "Mercury": 2, "Venus": 3, "Mars": 4, "Jupiter": 5,
        "Saturn": 6, "Rahu": 11, "Ketu": -2, "Ascendant": -1}


def P(name: str, sign: int, deg: float):
    return _build_planet_data(_IDS[name], name, sign * 30.0 + deg, 1.0)


def chart(lagna: int, **placements):
    """placements: name=(sign_index, degree). Unlisted grahas default to Aries 1°."""
    names = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Rahu", "Ketu"]
    planets = [P(n, *placements.get(n, (0, 1.0))) for n in names]
    planets.append(P("Ascendant", lagna, 15.0))
    return planets


class TestRashiDrishti:
    @pytest.mark.parametrize(
        "sign,expected",
        [
            (0, [4, 7, 10]),    # Aries: Leo, Scorpio, Aquarius (not adjacent Taurus)
            (3, [1, 7, 10]),    # Cancer: Taurus, Scorpio, Aquarius (not adjacent Leo)
            (1, [3, 6, 9]),     # Taurus: Cancer, Libra, Capricorn (not adjacent Aries)
            (4, [0, 6, 9]),     # Leo: Aries, Libra, Capricorn (not adjacent Cancer)
            (2, [5, 8, 11]),    # Gemini: other duals
            (11, [2, 5, 8]),    # Pisces: other duals
        ],
    )
    def test_known_signs(self, sign, expected):
        assert rashi_drishti_signs(sign) == expected

    def test_every_sign_aspects_three_and_relation_is_symmetric(self):
        for s in range(12):
            targets = rashi_drishti_signs(s)
            assert len(targets) == 3
            assert s not in targets
            for t in targets:
                assert s in rashi_drishti_signs(t)


class TestKarakas:
    def test_seven_karakas_ranked_by_degree_and_nodes_excluded(self):
        planets = chart(
            0,
            Sun=(0, 25.0), Moon=(1, 20.0), Mars=(2, 15.0), Mercury=(3, 12.0),
            Jupiter=(4, 9.0), Venus=(5, 5.0), Saturn=(6, 2.0),
            Rahu=(7, 29.9), Ketu=(1, 29.9),
        )
        result = compute_jaimini(planets, BIRTH)
        assert [(k["abbr"], k["planet"]) for k in result["karakas"]] == [
            ("AK", "Sun"), ("AmK", "Moon"), ("BK", "Mars"), ("MK", "Mercury"),
            ("PK", "Jupiter"), ("GK", "Venus"), ("DK", "Saturn"),
        ]

    def test_karaka_aspects_follow_rashi_drishti(self):
        # AK Sun in Aries sees Leo / Scorpio / Aquarius but not adjacent Taurus.
        planets = chart(
            6,
            Sun=(0, 25.0), Moon=(4, 20.0), Mars=(7, 15.0), Mercury=(10, 12.0),
            Jupiter=(1, 9.0), Venus=(5, 5.0), Saturn=(2, 2.0),
            Rahu=(11, 1.0), Ketu=(5, 1.0),
        )
        result = compute_jaimini(planets, BIRTH)
        sun = result["karakas"][0]
        assert sun["planet"] == "Sun"
        assert sun["aspects_signs"] == [4, 7, 10]
        assert sun["aspects_planets"] == ["Moon", "Mars", "Mercury"]
        assert "Jupiter" not in sun["aspects_planets"]

    def test_lagna_can_be_aspected_but_never_aspects(self):
        # Lagna in Leo is aspected by a karaka in Aries.
        planets = chart(4, Sun=(0, 25.0))
        result = compute_jaimini(planets, BIRTH)
        assert "Ascendant" in result["karakas"][0]["aspects_planets"]
        assert all(p["name"] != "Ascendant" for p in result["rashi_drishti"]["planets"])

    def test_karakamsa_is_navamsa_sign_of_atmakaraka(self):
        # Gemini 29deg -> navamsa part 8 -> (2*9 + 8) % 12 = Gemini
        planets = chart(0, Moon=(2, 29.0))
        result = compute_jaimini(planets, BIRTH)
        assert result["karakas"][0]["planet"] == "Moon"
        assert result["karakamsa"]["sign_index"] == 2
        assert "Moon" in result["karakamsa"]["planets"]


class TestCharaDashaRules:
    def test_sequence_direction_by_lagna_sign(self):
        assert _sign_sequence(0) == list(range(12))
        assert _sign_sequence(1) == [1, 0, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2]
        for s in (0, 4, 5, 6, 10, 11):
            assert _sign_sequence(s)[1] == (s + 1) % 12
        for s in (1, 2, 3, 7, 8, 9):
            assert _sign_sequence(s)[1] == (s - 1) % 12

    def test_antardasha_starts_next_sign_and_ends_with_dasha_sign(self):
        assert _antardasha_sequence(0) == [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0]
        assert _antardasha_sequence(1) == [0, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]

    def test_years_count_forward_for_aries(self):
        by_name = {p.name: p for p in chart(0, Mars=(4, 5.0))}
        assert _chara_dasha_years(0, by_name) == 4  # Aries -> Leo is 5th sign, minus 1

    def test_years_count_backward_for_cancer(self):
        by_name = {p.name: p for p in chart(0, Moon=(1, 5.0))}
        assert _chara_dasha_years(3, by_name) == 2  # Cancer back to Taurus is 3rd, minus 1

    def test_lord_in_own_sign_gives_twelve(self):
        by_name = {p.name: p for p in chart(1, Venus=(1, 5.0))}
        assert _chara_dasha_years(1, by_name) == 12

    def test_scorpio_lord_in_sign_wins(self):
        by_name = {p.name: p for p in chart(0, Mars=(2, 5.0), Ketu=(7, 5.0))}
        # Ketu sits in Scorpio, so Ketu is the stronger lord -> 12 years.
        assert _chara_dasha_years(7, by_name) == 12

    def test_aquarius_more_conjunctions_wins_when_neither_in_sign(self):
        # Rahu has two companions in Gemini; Saturn is alone in Virgo.
        by_name = {
            p.name: p
            for p in chart(0, Saturn=(5, 5.0), Rahu=(2, 5.0), Sun=(2, 6.0), Moon=(2, 7.0), Ketu=(8, 5.0))
        }
        # Aquarius counts backwards to Gemini: 10 -> 2 is 8 -> 8 years.
        assert _chara_dasha_years(10, by_name) == 8

    def test_dual_lord_tie_breaks_on_degree(self):
        by_name = {p.name: p for p in chart(0, Mars=(3, 20.0), Ketu=(9, 10.0))}
        # No lord in Scorpio, equal (zero-ish) conjunctions -> Mars (higher degree).
        # Scorpio counts forward to Cancer: 7 -> 3 is 8 -> 8 years.
        assert _chara_dasha_years(7, by_name) == 8


class TestCharaDashaTree:
    def setup_method(self):
        self.planets = chart(
            0,
            Sun=(4, 20.0), Moon=(3, 10.0), Mars=(4, 5.0), Mercury=(1, 8.0),
            Jupiter=(8, 12.0), Venus=(1, 22.0), Saturn=(9, 3.0),
            Rahu=(2, 4.0), Ketu=(8, 4.0),
        )
        self.tree = compute_chara_dasha(self.planets, 0, BIRTH, IST)

    def test_first_dasha_is_lagna_and_starts_at_birth_local_date(self):
        first = self.tree["dashas"][0]
        assert first["sign_index"] == 0
        assert first["cycle"] == 1
        assert first["start_date"] == "1990-01-01"
        assert self.tree["direction"] == "forward"

    def test_total_is_144_years_and_periods_are_contiguous(self):
        dashas = self.tree["dashas"]
        assert sum(d["years"] for d in dashas) == 144
        for prev, nxt in zip(dashas, dashas[1:]):
            assert prev["end_date"] == nxt["start_date"]

    def test_second_cycle_uses_twelve_minus_years(self):
        dashas = self.tree["dashas"]
        first = {d["sign_index"]: d["years"] for d in dashas if d["cycle"] == 1}
        second = {d["sign_index"]: d["years"] for d in dashas if d["cycle"] == 2}
        for sign, years in second.items():
            assert years == 12 - first[sign]
        assert all(0 < y < 12 + 1 for y in second.values())

    def test_antardashas_cover_the_mahadasha(self):
        for d in self.tree["dashas"]:
            subs = d["antardashas"]
            assert len(subs) == 12
            assert subs[0]["start_date"] == d["start_date"]
            assert subs[-1]["end_date"] == d["end_date"]
            assert subs[-1]["sign_index"] == d["sign_index"]
            for prev, nxt in zip(subs, subs[1:]):
                assert prev["end_date"] == nxt["start_date"]

    def test_sign_names_attached(self):
        for d in self.tree["dashas"]:
            assert d["sign"] == SIGN_NAMES[d["sign_index"]]

    def test_reverse_lagna_runs_backwards(self):
        tree = compute_chara_dasha(chart(1, Venus=(1, 5.0)), 1, BIRTH, IST)
        assert tree["direction"] == "reverse"
        assert [d["sign_index"] for d in tree["dashas"][:3]] == [1, 0, 11]


class TestComputeJaimini:
    def test_payload_shape(self):
        planets = chart(
            2,
            Sun=(4, 20.0), Moon=(3, 10.0), Mars=(4, 5.0), Mercury=(1, 8.0),
            Jupiter=(8, 12.0), Venus=(1, 22.0), Saturn=(9, 3.0),
            Rahu=(2, 4.0), Ketu=(8, 4.0),
        )
        result = compute_jaimini(planets, BIRTH, IST)
        assert result["karaka_scheme"] == 7
        assert result["lagna_sign_index"] == 2
        assert result["lagna_sign_name"] == "Gemini"
        assert len(result["karakas"]) == 7
        assert len({k["planet"] for k in result["karakas"]}) == 7
        assert len(result["rashi_drishti"]["sign_aspects"]) == 12
        assert len(result["rashi_drishti"]["planets"]) == 9
        assert result["chara_dasha"]["dashas"][0]["sign_index"] == 2
