"""Pure-logic tests for app.astro.transit_lenses (no DB, no ephemeris)."""
from __future__ import annotations

from datetime import datetime, timezone

import pytest

from app.astro.transit_lenses import (
    BAV_CONTRIBUTORS,
    BAV_PLANETS,
    BAV_TABLE,
    FAVORABLE_HOUSES,
    VEDHA_HOUSES,
    active_dasha_lords,
    bav_score,
    check_vedha,
    classify_conflict,
    compute_natal_bav,
    get_house_from_lagna,
    get_house_from_moon,
    is_favorable,
)

EXPECTED_TOTALS = {
    "sun": 48, "moon": 49, "mars": 39, "mercury": 54,
    "jupiter": 56, "venus": 52, "saturn": 39,
}


class TestHouseOffsets:
    def test_spec_examples(self):
        assert get_house_from_lagna(1, 8) == 6
        assert get_house_from_moon(1, 1) == 1

    def test_wraps_around_zodiac(self):
        assert get_house_from_lagna(12, 1) == 12
        assert get_house_from_lagna(1, 12) == 2
        assert get_house_from_moon(3, 11) == 5

    @pytest.mark.parametrize("ref", range(1, 13))
    def test_all_twelve_houses_reachable(self, ref):
        assert sorted(get_house_from_moon(s, ref) for s in range(1, 13)) == list(range(1, 13))

    def test_zero_based_signs_give_same_houses(self):
        assert get_house_from_lagna(0, 7) == get_house_from_lagna(1, 8)


class TestBavTables:
    def test_per_planet_totals(self):
        for planet, expected in EXPECTED_TOTALS.items():
            total = sum(len(h) for h in BAV_TABLE[planet].values())
            assert total == expected, planet

    def test_grand_total_is_337(self):
        assert sum(EXPECTED_TOTALS.values()) == 337
        assert sum(len(h) for t in BAV_TABLE.values() for h in t.values()) == 337

    def test_every_planet_has_all_contributors(self):
        for planet in BAV_PLANETS:
            assert set(BAV_TABLE[planet]) == set(BAV_CONTRIBUTORS)

    def test_computed_bav_sums_to_table_totals_for_any_natal_chart(self):
        # Each contributor/house pair lands on exactly one sign, so the sum of
        # a planet's 12 scores always equals its table total.
        natal = {"sun": 5, "moon": 2, "mars": 9, "mercury": 5, "jupiter": 12,
                 "venus": 6, "saturn": 8, "lagna": 3}
        bav = compute_natal_bav(natal)
        for planet, expected in EXPECTED_TOTALS.items():
            assert len(bav[planet]) == 12
            assert sum(bav[planet]) == expected
            assert all(0 <= s <= 8 for s in bav[planet])

    def test_known_score(self):
        # All contributors in Aries: sign S sits in house S from each of them,
        # so the score is the number of contributors whose set contains S.
        natal = {c: 1 for c in BAV_CONTRIBUTORS}
        bav = compute_natal_bav(natal)
        # House 1 is in the Sun BAV sets of Sun, Mars and Saturn only.
        assert bav["sun"][0] == 3
        assert bav_score(bav, "sun", 1) == 3

    def test_nodes_have_no_bav(self):
        bav = compute_natal_bav({c: 1 for c in BAV_CONTRIBUTORS})
        assert bav_score(bav, "rahu", 3) is None
        assert bav_score(bav, "ketu", 3) is None

    def test_missing_contributor_rejected(self):
        with pytest.raises(ValueError):
            compute_natal_bav({"sun": 1})


class TestVedha:
    def test_saturn_11th_with_planet_in_5th_is_blocked(self):
        result = check_vedha("saturn", 11, {"saturn": 11, "mars": 5, "venus": 2})
        assert result.is_blocked is True
        assert result.vedha_house == 5
        assert result.blocked_by == ["mars"]

    def test_saturn_11th_without_planet_in_5th_is_clear(self):
        result = check_vedha("saturn", 11, {"saturn": 11, "mars": 4, "venus": 2})
        assert result.is_blocked is False
        assert result.vedha_house == 5
        assert result.blocked_by == []

    def test_sun_saturn_exception(self):
        result = check_vedha("saturn", 11, {"saturn": 11, "sun": 5})
        assert result.is_blocked is False
        result = check_vedha("sun", 11, {"sun": 11, "saturn": 5})
        assert result.is_blocked is False

    def test_moon_mercury_exception(self):
        result = check_vedha("mercury", 2, {"mercury": 2, "moon": 5})
        assert result.is_blocked is False
        assert check_vedha("moon", 1, {"moon": 1, "mercury": 5}).is_blocked is False

    def test_non_favorable_house_is_never_blocked(self):
        # Saturn in 5th is not a favourable transit, so no vedha is evaluated
        # even though another planet shares the vedha-looking house.
        result = check_vedha("saturn", 5, {"saturn": 5, "mars": 5})
        assert (result.is_blocked, result.vedha_house, result.blocked_by) == (False, None, [])

    def test_planet_does_not_block_itself(self):
        result = check_vedha("venus", 12, {"venus": 12})
        assert result.is_blocked is False

    def test_nodes_have_no_vedha(self):
        result = check_vedha("rahu", 3, {"rahu": 3, "mars": 9})
        assert (result.is_blocked, result.vedha_house) == (False, None)

    def test_every_vedha_key_is_a_favorable_house(self):
        for planet, pairs in VEDHA_HOUSES.items():
            assert set(pairs) <= FAVORABLE_HOUSES[planet], planet


class TestFavorable:
    def test_membership(self):
        assert is_favorable("saturn", 11) is True
        assert is_favorable("saturn", 5) is False
        assert is_favorable("nonsense", 1) is False


class TestConflict:
    @pytest.mark.parametrize(
        "lagna,moon,expected",
        [
            (True, False, "bittersweet"),
            (False, True, "resilience"),
            (True, True, None),
            (False, False, None),
        ],
    )
    def test_matrix(self, lagna, moon, expected):
        assert classify_conflict(lagna, moon) == expected


def _tree():
    return {
        "dashas": [
            {
                "lord": "Venus", "start_date": "2010-01-01", "end_date": "2030-01-01",
                "antardashas": [
                    {"lord": "Venus", "start_date": "2010-01-01", "end_date": "2013-05-01"},
                    {"lord": "Sun", "start_date": "2013-05-01", "end_date": "2014-05-01"},
                ],
            },
            {
                "lord": "Sun", "start_date": "2030-01-01", "end_date": "2036-01-01",
                "antardashas": [
                    {"lord": "Sun", "start_date": "2030-01-01", "end_date": "2031-01-01"},
                ],
            },
        ]
    }


def _utc(y, m, d, h=0):
    return datetime(y, m, d, h, tzinfo=timezone.utc)


class TestActiveDasha:
    def test_inside_period(self):
        assert active_dasha_lords(_tree(), _utc(2013, 8, 1)) == ("venus", "sun")

    def test_start_boundary_belongs_to_new_period(self):
        assert active_dasha_lords(_tree(), _utc(2013, 5, 1)) == ("venus", "sun")
        assert active_dasha_lords(_tree(), _utc(2030, 1, 1)) == ("sun", "sun")

    def test_day_before_boundary_belongs_to_old_period(self):
        assert active_dasha_lords(_tree(), _utc(2013, 4, 30, 23)) == ("venus", "venus")
        assert active_dasha_lords(_tree(), _utc(2029, 12, 31)) == ("venus", None)

    def test_out_of_range(self):
        assert active_dasha_lords(_tree(), _utc(2009, 12, 31)) == (None, None)
        assert active_dasha_lords(_tree(), _utc(2036, 1, 1)) == (None, None)

    def test_empty_tree(self):
        assert active_dasha_lords(None, _utc(2020, 1, 1)) == (None, None)
        assert active_dasha_lords({}, _utc(2020, 1, 1)) == (None, None)

    def test_naive_and_offset_datetimes(self):
        assert active_dasha_lords(_tree(), datetime(2013, 8, 1)) == ("venus", "sun")
        # 2013-05-01 02:00 at +05:00 is still 2013-04-30 UTC
        from datetime import timedelta
        tz = timezone(timedelta(hours=5))
        assert active_dasha_lords(_tree(), datetime(2013, 5, 1, 2, tzinfo=tz)) == ("venus", "venus")
