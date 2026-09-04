"""
Tests for the rule evaluation engine (Task 14): evaluate_tree's AND/OR/LEAF
semantics, each of the 11 leaf condition checkers, apply_divisional_chart's
varga substitution, and the POST /evaluate endpoint.

These tests build chart_data dicts directly (the same shape
app/services/chart_service.py::generate_chart returns — see its
_planet_data_to_dict / chalit serialisation) rather than running the real
Swiss Ephemeris pipeline, so no live database or ephemeris files are
required. Following test_kp.py's convention, planet fixtures are built with
simple int-division sign/nakshatra/pada math (mirroring
app/astro/ephemeris.py::_build_planet_data's formulas) instead of computed
dataclasses.

DB/auth mocking follows the same patterns as test_rules.py / test_chart_service.py:
  - app.dependency_overrides for get_current_user / get_db on end-to-end
    TestClient checks
  - a minimal fake AsyncSession double for service-level checks
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from app.astro.constants import NAKSHATRA_NAMES, SIGN_NAMES
from app.models.rule import Rule
from app.services.conditions import (
    aspect,
    house_lord,
    kp_significator,
    kp_sublord,
    planet_in_house,
    planet_in_nakshatra,
    planet_in_pada,
    planet_in_sign,
    planet_state,
    retrograde,
    yoga,
)
from app.services.evaluator import (
    apply_divisional_chart,
    evaluate_rule,
    evaluate_rules,
    evaluate_tree,
)

# ---------------------------------------------------------------------------
# Fixture helpers
# ---------------------------------------------------------------------------

_NAKSHATRA_SPAN = 360.0 / 27
_PADA_SPAN = _NAKSHATRA_SPAN / 4


def _planet(name: str, longitude: float, retrograde_: bool = False, speed: float = 1.0) -> dict:
    """
    Build a chart_data["planets"][i]-shaped dict from a longitude, mirroring
    app/astro/ephemeris.py::_build_planet_data's formulas (sign_index =
    int(longitude / 30), nakshatra span = 360/27, pada span = that / 4).
    """
    longitude = longitude % 360.0
    sign_index = int(longitude / 30)
    degree_in_sign = longitude % 30.0
    nakshatra_index = int(longitude / _NAKSHATRA_SPAN)
    degree_in_nakshatra = longitude % _NAKSHATRA_SPAN
    pada = int(degree_in_nakshatra / _PADA_SPAN) + 1
    return {
        "planet_id": 0,
        "name": name,
        "longitude": longitude,
        "sign_index": sign_index,
        "sign_name": SIGN_NAMES[sign_index],
        "degree_in_sign": degree_in_sign,
        "nakshatra_index": nakshatra_index,
        "nakshatra_name": NAKSHATRA_NAMES[nakshatra_index],
        "pada": pada,
        "retrograde": retrograde_,
        "speed": speed,
    }


def _chalit_entry(planet: str, natal_house: int, chalit_house: Optional[int] = None) -> dict:
    return {
        "planet": planet,
        "natal_house": natal_house,
        "chalit_house": chalit_house if chalit_house is not None else natal_house,
    }


def _make_chart_data(
    *,
    planets: Optional[List[dict]] = None,
    chalit: Optional[List[dict]] = None,
    kp_cusps: Optional[List[dict]] = None,
    kp_planet_sublords: Optional[List[dict]] = None,
    kp_significators: Optional[Dict[str, List[str]]] = None,
    divisional_charts: Optional[Dict[str, List[dict]]] = None,
) -> Dict[str, Any]:
    """Build a full chart_data dict, matching generate_chart's output shape."""
    return {
        "kundli_id": "kundli-1",
        "house_system": "P",
        "planets": planets if planets is not None else [],
        "house_cusps": {
            "cusps": [i * 30.0 for i in range(12)],
            "ascendant": 0.0,
            "mc": 90.0,
            "house_system": "P",
            "fallback": False,
        },
        "divisional_charts": divisional_charts if divisional_charts is not None else {},
        "dashas": {},
        "kp_cusps": kp_cusps if kp_cusps is not None else [],
        "kp_planet_sublords": kp_planet_sublords if kp_planet_sublords is not None else [],
        "kp_significators": kp_significators if kp_significators is not None else {},
        "chalit": chalit if chalit is not None else [],
    }


def _make_rule(
    *,
    rule_id: str = "rule-1",
    user_id: str = "user-1",
    is_admin_rule: bool = False,
    tier: str = "FREE",
    category_id: Optional[str] = None,
    condition_tree: Optional[dict] = None,
    strength: int = 5,
    name: str = "Test rule",
) -> Rule:
    return Rule(
        id=rule_id,
        user_id=user_id,
        name=name,
        category_id=category_id,
        condition_tree=condition_tree if condition_tree is not None else {"type": "AND", "children": []},
        sentiment="positive",
        strength=strength,
        summary="Some interpretation text.",
        is_admin_rule=is_admin_rule,
        tier=tier,
        created_at=datetime.now(timezone.utc),
        updated_at=datetime.now(timezone.utc),
    )


def _make_subscription(*, user_id: str = "user-1", tier: str = "FREE"):
    from app.models.subscription import Subscription

    return Subscription(
        id=f"sub-{user_id}",
        user_id=user_id,
        tier=tier,
        token_balance=0,
        free_questions_used=0,
        started_at=datetime.now(timezone.utc),
        expires_at=None,
    )


# ===========================================================================
# evaluate_tree — AND / OR / LEAF semantics
# ===========================================================================

class TestEvaluateTreeAndOr:
    def test_and_true_when_all_children_true(self):
        node = {
            "type": "AND",
            "children": [
                {"type": "LEAF", "conditionType": "yoga", "params": {}},
                {"type": "LEAF", "conditionType": "yoga", "params": {}},
            ],
        }
        assert evaluate_tree(node, {}) is True

    def test_and_false_when_any_child_false(self):
        node = {
            "type": "AND",
            "children": [
                {"type": "LEAF", "conditionType": "retrograde", "params": {"planet": "Mars"}},
                {"type": "LEAF", "conditionType": "yoga", "params": {}},
            ],
        }
        chart_data = _make_chart_data(planets=[_planet("Mars", 10.0, retrograde_=False)])
        assert evaluate_tree(node, chart_data) is False

    def test_or_true_with_one_passing_and_one_failing_child(self):
        """Plan-mandated case: an OR rule with a passing and a failing child matches."""
        node = {
            "type": "OR",
            "children": [
                {"type": "LEAF", "conditionType": "retrograde", "params": {"planet": "Mars"}},
                {"type": "LEAF", "conditionType": "yoga", "params": {}},
            ],
        }
        chart_data = _make_chart_data(planets=[_planet("Mars", 10.0, retrograde_=False)])
        assert evaluate_tree(node, chart_data) is True

    def test_or_false_when_all_children_false(self):
        node = {
            "type": "OR",
            "children": [
                {"type": "LEAF", "conditionType": "retrograde", "params": {"planet": "Mars"}},
                {"type": "LEAF", "conditionType": "retrograde", "params": {"planet": "Venus"}},
            ],
        }
        chart_data = _make_chart_data(
            planets=[_planet("Mars", 10.0, retrograde_=False), _planet("Venus", 20.0, retrograde_=False)]
        )
        assert evaluate_tree(node, chart_data) is False

    def test_and_with_empty_children_is_vacuously_true(self):
        assert evaluate_tree({"type": "AND", "children": []}, {}) is True

    def test_or_with_empty_children_is_vacuously_false(self):
        assert evaluate_tree({"type": "OR", "children": []}, {}) is False

    def test_nested_and_or_tree(self):
        node = {
            "type": "AND",
            "children": [
                {"type": "LEAF", "conditionType": "yoga", "params": {}},
                {
                    "type": "OR",
                    "children": [
                        {"type": "LEAF", "conditionType": "retrograde", "params": {"planet": "Mars"}},
                        {"type": "LEAF", "conditionType": "yoga", "params": {}},
                    ],
                },
            ],
        }
        chart_data = _make_chart_data(planets=[_planet("Mars", 10.0, retrograde_=False)])
        assert evaluate_tree(node, chart_data) is True

    def test_unknown_node_type_raises_value_error(self):
        with pytest.raises(ValueError):
            evaluate_tree({"type": "XOR", "children": []}, {})

    def test_leaf_unknown_condition_type_raises_value_error(self):
        with pytest.raises(ValueError):
            evaluate_tree({"type": "LEAF", "conditionType": "not_a_real_type", "params": {}}, {})

    def test_evaluate_rule_is_an_alias_for_evaluate_tree(self):
        node = {"type": "LEAF", "conditionType": "yoga", "params": {}}
        assert evaluate_rule(node, {}) is True


class TestEvaluateRules:
    def test_returns_only_matched_rules(self):
        passing = _make_rule(rule_id="r1", condition_tree={"type": "AND", "children": []})
        failing = _make_rule(
            rule_id="r2",
            condition_tree={
                "type": "LEAF",
                "conditionType": "retrograde",
                "params": {"planet": "Mars"},
            },
        )
        chart_data = _make_chart_data(planets=[_planet("Mars", 10.0, retrograde_=False)])

        matched = evaluate_rules([passing, failing], chart_data)

        assert [r.id for r in matched] == ["r1"]

    def test_malformed_rule_is_skipped_not_aborting_others(self):
        malformed = _make_rule(rule_id="bad", condition_tree={"type": "LEAF", "conditionType": "nope", "params": {}})
        passing = _make_rule(rule_id="good", condition_tree={"type": "AND", "children": []})

        matched = evaluate_rules([malformed, passing], {})

        assert [r.id for r in matched] == ["good"]


# ===========================================================================
# Leaf condition checkers
# ===========================================================================

class TestPlanetInHouse:
    def test_matches_natal_house_by_default(self):
        chart_data = _make_chart_data(chalit=[_chalit_entry("Mars", natal_house=3, chalit_house=4)])
        assert planet_in_house.check({"planet": "Mars", "house": 3}, chart_data) is True

    def test_natal_house_mismatch_is_false(self):
        chart_data = _make_chart_data(chalit=[_chalit_entry("Mars", natal_house=3, chalit_house=4)])
        assert planet_in_house.check({"planet": "Mars", "house": 4}, chart_data) is False

    def test_explicit_chalit_house_type_uses_chalit_house_field(self):
        chart_data = _make_chart_data(chalit=[_chalit_entry("Mars", natal_house=3, chalit_house=4)])
        assert planet_in_house.check(
            {"planet": "Mars", "house": 4, "house_type": "chalit"}, chart_data
        ) is True
        assert planet_in_house.check(
            {"planet": "Mars", "house": 3, "house_type": "chalit"}, chart_data
        ) is False

    def test_unknown_planet_is_false(self):
        chart_data = _make_chart_data(chalit=[_chalit_entry("Mars", natal_house=3)])
        assert planet_in_house.check({"planet": "Venus", "house": 3}, chart_data) is False


class TestPlanetInSign:
    def test_matches_by_sign_name_case_insensitive(self):
        chart_data = _make_chart_data(planets=[_planet("Venus", 190.0)])  # Libra
        assert planet_in_sign.check({"planet": "Venus", "sign": "libra"}, chart_data) is True

    def test_matches_by_sign_index(self):
        chart_data = _make_chart_data(planets=[_planet("Venus", 190.0)])  # sign_index 6
        assert planet_in_sign.check({"planet": "Venus", "sign_index": 6}, chart_data) is True

    def test_sign_name_mismatch_is_false(self):
        chart_data = _make_chart_data(planets=[_planet("Venus", 190.0)])
        assert planet_in_sign.check({"planet": "Venus", "sign": "Aries"}, chart_data) is False

    def test_unknown_planet_is_false(self):
        chart_data = _make_chart_data(planets=[])
        assert planet_in_sign.check({"planet": "Venus", "sign": "Libra"}, chart_data) is False


class TestPlanetInNakshatra:
    def test_matches_by_nakshatra_name_case_insensitive(self):
        moon = _planet("Moon", 100.0)
        chart_data = _make_chart_data(planets=[moon])
        assert planet_in_nakshatra.check(
            {"planet": "Moon", "nakshatra": moon["nakshatra_name"].lower()}, chart_data
        ) is True

    def test_matches_by_nakshatra_index(self):
        moon = _planet("Moon", 100.0)
        chart_data = _make_chart_data(planets=[moon])
        assert planet_in_nakshatra.check(
            {"planet": "Moon", "nakshatra_index": moon["nakshatra_index"]}, chart_data
        ) is True

    def test_mismatch_is_false(self):
        moon = _planet("Moon", 100.0)
        chart_data = _make_chart_data(planets=[moon])
        assert planet_in_nakshatra.check({"planet": "Moon", "nakshatra": "Ashwini"}, chart_data) is False


class TestPlanetInPada:
    def test_matches_own_computed_pada(self):
        moon = _planet("Moon", 100.0)
        chart_data = _make_chart_data(planets=[moon])
        assert planet_in_pada.check({"planet": "Moon", "pada": moon["pada"]}, chart_data) is True

    def test_wrong_pada_is_false(self):
        moon = _planet("Moon", 100.0)
        wrong_pada = 1 if moon["pada"] != 1 else 2
        chart_data = _make_chart_data(planets=[moon])
        assert planet_in_pada.check({"planet": "Moon", "pada": wrong_pada}, chart_data) is False


class TestPlanetState:
    def test_mars_exalted_in_capricorn(self):
        chart_data = _make_chart_data(planets=[_planet("Mars", 280.0)])  # sign_index 9 = Capricorn
        assert planet_state.check({"planet": "Mars", "state": "exalted"}, chart_data) is True

    def test_sun_debilitated_in_libra(self):
        chart_data = _make_chart_data(planets=[_planet("Sun", 190.0)])  # sign_index 6 = Libra
        assert planet_state.check({"planet": "Sun", "state": "debilitated"}, chart_data) is True

    def test_moon_own_sign_in_cancer(self):
        chart_data = _make_chart_data(planets=[_planet("Moon", 100.0)])  # sign_index 3 = Cancer
        assert planet_state.check({"planet": "Moon", "state": "own_sign"}, chart_data) is True

    def test_not_exalted_when_in_different_sign(self):
        chart_data = _make_chart_data(planets=[_planet("Mars", 10.0)])  # Aries, not exalted
        assert planet_state.check({"planet": "Mars", "state": "exalted"}, chart_data) is False

    def test_combust_within_orb(self):
        chart_data = _make_chart_data(
            planets=[_planet("Sun", 40.0), _planet("Mercury", 44.0)]  # 4 degrees apart
        )
        assert planet_state.check({"planet": "Mercury", "state": "combust"}, chart_data) is True

    def test_not_combust_outside_orb(self):
        chart_data = _make_chart_data(
            planets=[_planet("Sun", 40.0), _planet("Mercury", 60.0)]  # 20 degrees apart
        )
        assert planet_state.check({"planet": "Mercury", "state": "combust"}, chart_data) is False

    def test_sun_cannot_be_combust_with_itself(self):
        chart_data = _make_chart_data(planets=[_planet("Sun", 40.0)])
        assert planet_state.check({"planet": "Sun", "state": "combust"}, chart_data) is False


class TestRetrograde:
    def test_retrograde_true_matches_retrograde_planet(self):
        chart_data = _make_chart_data(planets=[_planet("Saturn", 100.0, retrograde_=True)])
        assert retrograde.check({"planet": "Saturn"}, chart_data) is True

    def test_retrograde_true_is_default(self):
        chart_data = _make_chart_data(planets=[_planet("Saturn", 100.0, retrograde_=False)])
        assert retrograde.check({"planet": "Saturn"}, chart_data) is False

    def test_retrograde_false_matches_direct_planet(self):
        chart_data = _make_chart_data(planets=[_planet("Saturn", 100.0, retrograde_=False)])
        assert retrograde.check({"planet": "Saturn", "retrograde": False}, chart_data) is True

    def test_retrograde_false_does_not_match_retrograde_planet(self):
        chart_data = _make_chart_data(planets=[_planet("Saturn", 100.0, retrograde_=True)])
        assert retrograde.check({"planet": "Saturn", "retrograde": False}, chart_data) is False


class TestAspectVedic:
    def test_mars_special_aspect_on_8th_house_from_self(self):
        chart_data = _make_chart_data(
            chalit=[_chalit_entry("Mars", natal_house=1), _chalit_entry("Moon", natal_house=8)]
        )
        assert aspect.check(
            {"planet1": "Mars", "planet2": "Moon", "aspectSystem": "vedic"}, chart_data
        ) is True

    def test_universal_seventh_house_aspect(self):
        chart_data = _make_chart_data(
            chalit=[_chalit_entry("Venus", natal_house=2), _chalit_entry("Jupiter", natal_house=8)]
        )
        assert aspect.check(
            {"planet1": "Venus", "planet2": "Jupiter", "aspectSystem": "vedic"}, chart_data
        ) is True

    def test_no_aspect_when_diff_not_special_or_universal(self):
        chart_data = _make_chart_data(
            chalit=[_chalit_entry("Mercury", natal_house=1), _chalit_entry("Venus", natal_house=5)]
        )
        assert aspect.check(
            {"planet1": "Mercury", "planet2": "Venus", "aspectSystem": "vedic"}, chart_data
        ) is False


class TestAspectWestern:
    def test_conjunction_within_orb(self):
        chart_data = _make_chart_data(planets=[_planet("Sun", 40.0), _planet("Moon", 45.0)])
        assert aspect.check(
            {"planet1": "Sun", "planet2": "Moon", "aspectSystem": "western", "aspectType": "conjunction"},
            chart_data,
        ) is True

    def test_sextile_within_orb(self):
        chart_data = _make_chart_data(planets=[_planet("Sun", 0.0), _planet("Moon", 60.0)])
        assert aspect.check(
            {"planet1": "Sun", "planet2": "Moon", "aspectSystem": "western", "aspectType": "sextile"},
            chart_data,
        ) is True

    def test_square_within_orb(self):
        chart_data = _make_chart_data(planets=[_planet("Sun", 0.0), _planet("Moon", 90.0)])
        assert aspect.check(
            {"planet1": "Sun", "planet2": "Moon", "aspectSystem": "western", "aspectType": "square"},
            chart_data,
        ) is True

    def test_trine_within_orb(self):
        chart_data = _make_chart_data(planets=[_planet("Sun", 0.0), _planet("Moon", 120.0)])
        assert aspect.check(
            {"planet1": "Sun", "planet2": "Moon", "aspectSystem": "western", "aspectType": "trine"},
            chart_data,
        ) is True

    def test_opposition_within_orb(self):
        chart_data = _make_chart_data(planets=[_planet("Sun", 0.0), _planet("Moon", 180.0)])
        assert aspect.check(
            {"planet1": "Sun", "planet2": "Moon", "aspectSystem": "western", "aspectType": "opposition"},
            chart_data,
        ) is True

    def test_no_aspect_type_matches_any(self):
        chart_data = _make_chart_data(planets=[_planet("Sun", 0.0), _planet("Moon", 120.0)])
        assert aspect.check({"planet1": "Sun", "planet2": "Moon", "aspectSystem": "western"}, chart_data) is True

    def test_outside_all_orbs_is_false(self):
        chart_data = _make_chart_data(planets=[_planet("Sun", 0.0), _planet("Moon", 40.0)])
        assert aspect.check({"planet1": "Sun", "planet2": "Moon", "aspectSystem": "western"}, chart_data) is False


class TestHouseLord:
    def test_lord_of_house_correctly_placed(self):
        # Ascendant at 5.0 -> sign_index 0 (Aries). House 10 -> house_sign_index
        # (0 + 9) % 12 = 9 (Capricorn) -> lord = Saturn.
        chart_data = _make_chart_data(
            planets=[_planet("Ascendant", 5.0)],
            chalit=[_chalit_entry("Saturn", natal_house=3)],
        )
        assert house_lord.check({"house": 10, "placed_in_house": 3}, chart_data) is True

    def test_lord_not_in_expected_house_is_false(self):
        chart_data = _make_chart_data(
            planets=[_planet("Ascendant", 5.0)],
            chalit=[_chalit_entry("Saturn", natal_house=3)],
        )
        assert house_lord.check({"house": 10, "placed_in_house": 5}, chart_data) is False

    def test_missing_ascendant_is_false(self):
        chart_data = _make_chart_data(planets=[], chalit=[_chalit_entry("Saturn", natal_house=3)])
        assert house_lord.check({"house": 10, "placed_in_house": 3}, chart_data) is False


class TestKPSublord:
    def _chart(self):
        return _make_chart_data(
            kp_cusps=[
                {"cusp_number": 1, "cusp_longitude": 0.0, "star_lord": "Ketu", "sub_lord": "Venus", "sub_sub_lord": "Mars"},
            ],
            kp_planet_sublords=[
                {"planet": "Sun", "longitude": 40.0, "star_lord": "Rahu", "sub_lord": "Mercury", "sub_sub_lord": "Jupiter"},
            ],
        )

    def test_house_cusp_sub_lord_default(self):
        assert kp_sublord.check({"lord": "Venus", "house": 1}, self._chart()) is True

    def test_house_cusp_star_lord(self):
        assert kp_sublord.check({"lord": "Ketu", "lord_type": "star_lord", "house": 1}, self._chart()) is True

    def test_house_cusp_sub_sub_lord(self):
        assert kp_sublord.check({"lord": "Mars", "lord_type": "sub_sub_lord", "house": 1}, self._chart()) is True

    def test_house_cusp_wrong_lord_is_false(self):
        assert kp_sublord.check({"lord": "Saturn", "house": 1}, self._chart()) is False

    def test_planet_sub_lord(self):
        assert kp_sublord.check({"lord": "Mercury", "planet": "Sun"}, self._chart()) is True

    def test_planet_star_lord(self):
        assert kp_sublord.check({"lord": "Rahu", "lord_type": "star_lord", "planet": "Sun"}, self._chart()) is True

    def test_neither_house_nor_planet_given_is_false(self):
        assert kp_sublord.check({"lord": "Mercury"}, self._chart()) is False


class TestKPSignificator:
    def test_planet_present_in_house_significators(self):
        chart_data = _make_chart_data(kp_significators={"5": ["Jupiter", "Mercury"]})
        assert kp_significator.check({"house": 5, "planet": "Jupiter"}, chart_data) is True

    def test_planet_absent_from_house_significators(self):
        chart_data = _make_chart_data(kp_significators={"5": ["Jupiter", "Mercury"]})
        assert kp_significator.check({"house": 5, "planet": "Mars"}, chart_data) is False

    def test_missing_house_key_is_false(self):
        chart_data = _make_chart_data(kp_significators={})
        assert kp_significator.check({"house": 5, "planet": "Jupiter"}, chart_data) is False


class TestYoga:
    def test_always_returns_true(self):
        assert yoga.check({}, {}) is True

    def test_always_true_even_with_yoga_name(self):
        assert yoga.check({"yogaName": "Gajakesari Yoga"}, {"anything": "here"}) is True


# ===========================================================================
# apply_divisional_chart
# ===========================================================================

class TestApplyDivisionalChart:
    def _varga_planets(self):
        return [
            _planet("Ascendant", 40.0),  # sign_index 1 (Taurus)
            _planet("Mars", 100.0),      # sign_index 3 (Cancer) -> natal_house (3-1)%12+1 = 3
            _planet("Venus", 220.0),     # sign_index 7 (Scorpio) -> natal_house (7-1)%12+1 = 7
        ]

    def test_substitutes_planets_with_varga_positions(self):
        chart_data = _make_chart_data(
            planets=[_planet("Mars", 10.0)],
            divisional_charts={"D9": self._varga_planets()},
        )
        result = apply_divisional_chart(chart_data, "D9")
        assert result["planets"] == self._varga_planets()

    def test_rebuilds_whole_sign_chalit_from_varga_ascendant(self):
        chart_data = _make_chart_data(divisional_charts={"D9": self._varga_planets()})
        result = apply_divisional_chart(chart_data, "D9")

        chalit_by_planet = {c["planet"]: c for c in result["chalit"]}
        assert chalit_by_planet["Mars"]["natal_house"] == 3
        assert chalit_by_planet["Mars"]["chalit_house"] == 3
        assert chalit_by_planet["Venus"]["natal_house"] == 7

    def test_does_not_mutate_input_chart_data(self):
        original_planets = [_planet("Mars", 10.0)]
        chart_data = _make_chart_data(
            planets=original_planets, divisional_charts={"D9": self._varga_planets()}
        )
        apply_divisional_chart(chart_data, "D9")
        assert chart_data["planets"] == original_planets

    def test_unknown_chart_name_raises_value_error(self):
        chart_data = _make_chart_data(divisional_charts={"D9": self._varga_planets()})
        with pytest.raises(ValueError):
            apply_divisional_chart(chart_data, "D99")

    def test_missing_ascendant_entry_raises_value_error(self):
        chart_data = _make_chart_data(divisional_charts={"D9": [_planet("Mars", 10.0)]})
        with pytest.raises(ValueError):
            apply_divisional_chart(chart_data, "D9")


# ===========================================================================
# POST /evaluate endpoint
# ===========================================================================

class _EvaluateDB:
    """
    Fake AsyncSession dispatched by the compiled statement's target table:
    `rules` for rule_service.list_rules's Rule select, `subscriptions` for
    its Task 20 tier lookup, and `categories` for everything else
    (evaluate.py's _resolve_category_names).

    Dispatching by table name (rather than call-count position, as an
    earlier version of this fake did) keeps this fake correct regardless of
    how many queries list_rules issues internally — Task 20 added a second
    one (the subscription lookup) between the original two call sites.
    """

    def __init__(self, rules, categories=None, subscription=None, kundli=None):
        self._rules = rules
        self._categories = categories if categories is not None else []
        self._subscription = subscription
        # Kundli row returned by POST /evaluate's ownership check
        # (404-before-403 gate). Defaults to an owned row for the default
        # test user so existing endpoint tests exercise the happy path.
        self._kundli = kundli if kundli is not None else _owned_kundli()
        self.call_count = 0

    async def execute(self, stmt):
        self.call_count += 1
        result = MagicMock()
        compiled = str(stmt)
        if "FROM rules" in compiled:
            result.scalars.return_value.all.return_value = self._rules
        elif "FROM subscriptions" in compiled:
            result.scalar_one_or_none.return_value = self._subscription
        elif "FROM kundlis" in compiled:
            result.scalar_one_or_none.return_value = self._kundli
        else:
            result.scalars.return_value.all.return_value = self._categories
        return result


def _owned_kundli(user_id: str = "user-1", kundli_id: str = "k1"):
    kundli = MagicMock()
    kundli.id = kundli_id
    kundli.user_id = user_id
    return kundli


def _override_user(role: str, user_id: str = "test-user-id"):
    from app.auth import UserContext

    def _override():
        return UserContext(user_id=user_id, role=role)

    return _override


def _mock_get_db_factory(db):
    async def _mock_get_db():
        yield db

    return _mock_get_db


class TestEvaluateEndpoint:
    def _setup(self, db, role="USER", user_id="user-1"):
        from app.auth import get_current_user
        from app.database import get_db
        from app.main import app

        app.dependency_overrides[get_current_user] = _override_user(role, user_id=user_id)
        app.dependency_overrides[get_db] = _mock_get_db_factory(db)
        return app

    def _teardown(self):
        from app.main import app

        app.dependency_overrides = {}

    def test_returns_401_with_no_authorization_header(self):
        from app.main import app

        response = TestClient(app, raise_server_exceptions=False).post(
            "/evaluate", json={"kundli_id": "k1"}
        )
        assert response.status_code == 401

    def test_returns_422_for_invalid_house_system(self):
        db = _EvaluateDB(rules=[])
        app = self._setup(db)
        try:
            response = TestClient(app, raise_server_exceptions=False).post(
                "/evaluate", json={"kundli_id": "k1", "house_system": "X"}
            )
        finally:
            self._teardown()
        assert response.status_code == 422

    def test_returns_404_when_kundli_not_found(self):
        db = _EvaluateDB(rules=[])
        app = self._setup(db)
        try:
            with patch(
                "app.routers.evaluate.generate_chart",
                new=AsyncMock(side_effect=ValueError("Kundli not found")),
            ):
                response = TestClient(app, raise_server_exceptions=False).post(
                    "/evaluate", json={"kundli_id": "missing"}
                )
        finally:
            self._teardown()
        assert response.status_code == 404

    def test_returns_422_for_unknown_divisional_chart(self):
        db = _EvaluateDB(rules=[])
        chart_data = _make_chart_data()
        app = self._setup(db)
        try:
            with patch(
                "app.routers.evaluate.generate_chart", new=AsyncMock(return_value=chart_data)
            ):
                response = TestClient(app, raise_server_exceptions=False).post(
                    "/evaluate", json={"kundli_id": "k1", "divisional_chart": "D99"}
                )
        finally:
            self._teardown()
        assert response.status_code == 422

    def test_matched_rules_grouped_by_category_name(self):
        passing = _make_rule(
            rule_id="r1", category_id="cat-1", condition_tree={"type": "AND", "children": []}, strength=5
        )
        failing = _make_rule(
            rule_id="r2",
            category_id="cat-1",
            condition_tree={"type": "LEAF", "conditionType": "retrograde", "params": {"planet": "Mars"}},
            strength=9,
        )
        chart_data = _make_chart_data(planets=[_planet("Mars", 10.0, retrograde_=False)])

        category = MagicMock()
        category.id = "cat-1"
        category.name = "Career"

        db = _EvaluateDB(rules=[passing, failing], categories=[category])
        app = self._setup(db)
        try:
            with patch(
                "app.routers.evaluate.generate_chart", new=AsyncMock(return_value=chart_data)
            ):
                response = TestClient(app, raise_server_exceptions=False).post(
                    "/evaluate", json={"kundli_id": "k1"}
                )
        finally:
            self._teardown()

        assert response.status_code == 200
        body = response.json()
        assert list(body.keys()) == ["Career"]
        assert [r["id"] for r in body["Career"]] == ["r1"]

    def test_null_category_id_groups_under_uncategorized(self):
        passing = _make_rule(rule_id="r1", category_id=None, condition_tree={"type": "AND", "children": []})
        db = _EvaluateDB(rules=[passing])
        chart_data = _make_chart_data()
        app = self._setup(db)
        try:
            with patch(
                "app.routers.evaluate.generate_chart", new=AsyncMock(return_value=chart_data)
            ):
                response = TestClient(app, raise_server_exceptions=False).post(
                    "/evaluate", json={"kundli_id": "k1"}
                )
        finally:
            self._teardown()

        assert response.status_code == 200
        body = response.json()
        assert list(body.keys()) == ["Uncategorized"]

    def test_sorted_by_strength_descending_with_user_before_admin_tie(self):
        admin_rule = _make_rule(
            rule_id="admin-rule",
            category_id=None,
            is_admin_rule=True,
            strength=7,
            condition_tree={"type": "AND", "children": []},
        )
        user_rule = _make_rule(
            rule_id="user-rule",
            category_id=None,
            is_admin_rule=False,
            strength=7,
            condition_tree={"type": "AND", "children": []},
        )
        strongest_rule = _make_rule(
            rule_id="strongest-rule",
            category_id=None,
            is_admin_rule=False,
            strength=10,
            condition_tree={"type": "AND", "children": []},
        )
        db = _EvaluateDB(rules=[admin_rule, user_rule, strongest_rule])
        chart_data = _make_chart_data()
        app = self._setup(db)
        try:
            with patch(
                "app.routers.evaluate.generate_chart", new=AsyncMock(return_value=chart_data)
            ):
                response = TestClient(app, raise_server_exceptions=False).post(
                    "/evaluate", json={"kundli_id": "k1"}
                )
        finally:
            self._teardown()

        assert response.status_code == 200
        ids = [r["id"] for r in response.json()["Uncategorized"]]
        assert ids == ["strongest-rule", "user-rule", "admin-rule"]

    def test_divisional_chart_substitution_is_applied_before_evaluation(self):
        """
        A rule matching only the D9 varga's Mars sign (not the D1 sign) should
        match once divisional_chart="D9" causes substitution, and not
        otherwise. This exercises apply_divisional_chart's wiring inside the
        endpoint, not just the unit-tested function itself.
        """
        rule = _make_rule(
            rule_id="r1",
            category_id=None,
            condition_tree={
                "type": "LEAF",
                "conditionType": "planet_in_sign",
                "params": {"planet": "Mars", "sign_index": 7},  # Scorpio
            },
        )
        varga_planets = [
            _planet("Ascendant", 0.0),
            _planet("Mars", 220.0),  # sign_index 7 = Scorpio in the varga
        ]
        chart_data = _make_chart_data(
            planets=[_planet("Mars", 10.0)],  # sign_index 0 = Aries in D1
            divisional_charts={"D9": varga_planets},
        )
        db = _EvaluateDB(rules=[rule])
        app = self._setup(db)
        try:
            with patch(
                "app.routers.evaluate.generate_chart", new=AsyncMock(return_value=chart_data)
            ):
                response = TestClient(app, raise_server_exceptions=False).post(
                    "/evaluate", json={"kundli_id": "k1", "divisional_chart": "D9"}
                )
        finally:
            self._teardown()

        assert response.status_code == 200
        body = response.json()
        assert [r["id"] for r in body.get("Uncategorized", [])] == ["r1"]

    def test_non_admin_never_sees_matched_admin_rules_condition_tree(self):
        """
        requirements.md #19a: the condition tree of admin rules is never
        exposed to end users. A non-admin caller whose /evaluate call
        matches an admin rule must get a response with that rule's
        condition_tree stripped (None), not the real tree.
        """
        admin_rule = _make_rule(
            rule_id="admin-rule",
            user_id="admin-1",
            is_admin_rule=True,
            condition_tree={"type": "AND", "children": []},
        )
        db = _EvaluateDB(rules=[admin_rule])
        chart_data = _make_chart_data()
        app = self._setup(db, role="USER", user_id="user-1")
        try:
            with patch(
                "app.routers.evaluate.generate_chart", new=AsyncMock(return_value=chart_data)
            ):
                response = TestClient(app, raise_server_exceptions=False).post(
                    "/evaluate", json={"kundli_id": "k1"}
                )
        finally:
            self._teardown()

        assert response.status_code == 200
        rule_body = response.json()["Uncategorized"][0]
        assert rule_body["id"] == "admin-rule"
        assert rule_body["condition_tree"] is None
        assert "AND" not in str(rule_body)

    def test_admin_caller_still_sees_admin_rules_condition_tree(self):
        """
        requirements.md #19a restricts exposure to *end users*, not to
        admins. An admin caller must still receive the full condition_tree
        for a matched admin rule.
        """
        admin_rule = _make_rule(
            rule_id="admin-rule",
            user_id="admin-1",
            is_admin_rule=True,
            condition_tree={"type": "AND", "children": []},
        )
        db = _EvaluateDB(
            rules=[admin_rule], kundli=_owned_kundli(user_id="admin-2")
        )
        chart_data = _make_chart_data()
        app = self._setup(db, role="ADMIN", user_id="admin-2")
        try:
            with patch(
                "app.routers.evaluate.generate_chart", new=AsyncMock(return_value=chart_data)
            ):
                response = TestClient(app, raise_server_exceptions=False).post(
                    "/evaluate", json={"kundli_id": "k1"}
                )
        finally:
            self._teardown()

        assert response.status_code == 200
        rule_body = response.json()["Uncategorized"][0]
        assert rule_body["id"] == "admin-rule"
        assert rule_body["condition_tree"] == {"type": "AND", "children": []}

    def test_non_admin_still_sees_own_user_rules_condition_tree(self):
        """
        The #19a redaction is specific to admin rules — a non-admin caller's
        own matched user rule (is_admin_rule=False) must not be
        over-redacted; its condition_tree stays intact.
        """
        user_rule = _make_rule(
            rule_id="user-rule",
            user_id="user-1",
            is_admin_rule=False,
            condition_tree={"type": "AND", "children": []},
        )
        db = _EvaluateDB(rules=[user_rule])
        chart_data = _make_chart_data()
        app = self._setup(db, role="USER", user_id="user-1")
        try:
            with patch(
                "app.routers.evaluate.generate_chart", new=AsyncMock(return_value=chart_data)
            ):
                response = TestClient(app, raise_server_exceptions=False).post(
                    "/evaluate", json={"kundli_id": "k1"}
                )
        finally:
            self._teardown()

        assert response.status_code == 200
        rule_body = response.json()["Uncategorized"][0]
        assert rule_body["id"] == "user-rule"
        assert rule_body["condition_tree"] == {"type": "AND", "children": []}


class TestEvaluateTierFiltering:
    """
    POST /evaluate excludes premium (tier=PREMIUM) admin rules from
    evaluation for free-tier users (plan.md Task 20 acceptance criterion —
    this is exercised through rule_service.list_rules, which the endpoint
    calls before evaluate_rules).
    """

    def _setup(self, db, role="USER", user_id="user-1"):
        from app.auth import get_current_user
        from app.database import get_db
        from app.main import app

        app.dependency_overrides[get_current_user] = _override_user(role, user_id=user_id)
        app.dependency_overrides[get_db] = _mock_get_db_factory(db)
        return app

    def _teardown(self):
        from app.main import app

        app.dependency_overrides = {}

    def test_free_tier_user_never_matches_premium_admin_rule(self):
        premium_admin_rule = _make_rule(
            rule_id="premium-admin-rule",
            user_id="admin-1",
            is_admin_rule=True,
            tier="PREMIUM",
            condition_tree={"type": "AND", "children": []},
        )
        db = _EvaluateDB(
            rules=[premium_admin_rule],
            subscription=_make_subscription(user_id="user-1", tier="FREE"),
        )
        chart_data = _make_chart_data()
        app = self._setup(db, role="USER", user_id="user-1")
        try:
            with patch(
                "app.routers.evaluate.generate_chart", new=AsyncMock(return_value=chart_data)
            ):
                response = TestClient(app, raise_server_exceptions=False).post(
                    "/evaluate", json={"kundli_id": "k1"}
                )
        finally:
            self._teardown()

        assert response.status_code == 200
        assert response.json() == {}

    def test_premium_tier_user_matches_premium_admin_rule(self):
        premium_admin_rule = _make_rule(
            rule_id="premium-admin-rule",
            user_id="admin-1",
            is_admin_rule=True,
            tier="PREMIUM",
            condition_tree={"type": "AND", "children": []},
        )
        db = _EvaluateDB(
            rules=[premium_admin_rule],
            subscription=_make_subscription(user_id="user-1", tier="PREMIUM"),
        )
        chart_data = _make_chart_data()
        app = self._setup(db, role="USER", user_id="user-1")
        try:
            with patch(
                "app.routers.evaluate.generate_chart", new=AsyncMock(return_value=chart_data)
            ):
                response = TestClient(app, raise_server_exceptions=False).post(
                    "/evaluate", json={"kundli_id": "k1"}
                )
        finally:
            self._teardown()

        assert response.status_code == 200
        ids = [r["id"] for r in response.json().get("Uncategorized", [])]
        assert ids == ["premium-admin-rule"]

    def test_no_subscription_row_is_treated_as_free_and_excludes_premium_rule(self):
        premium_admin_rule = _make_rule(
            rule_id="premium-admin-rule",
            user_id="admin-1",
            is_admin_rule=True,
            tier="PREMIUM",
            condition_tree={"type": "AND", "children": []},
        )
        db = _EvaluateDB(rules=[premium_admin_rule], subscription=None)
        chart_data = _make_chart_data()
        app = self._setup(db, role="USER", user_id="user-1")
        try:
            with patch(
                "app.routers.evaluate.generate_chart", new=AsyncMock(return_value=chart_data)
            ):
                response = TestClient(app, raise_server_exceptions=False).post(
                    "/evaluate", json={"kundli_id": "k1"}
                )
        finally:
            self._teardown()

        assert response.status_code == 200
        assert response.json() == {}
