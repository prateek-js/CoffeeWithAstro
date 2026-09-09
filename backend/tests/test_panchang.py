"""
Tests for backend/app/astro/panchang.py (TASK-002): Tithi / Nakshatra / Yoga
from sidereal Sun+Moon longitudes, and the transit-aspect gauge scores.

Reference values hand-verified against an independent panchang source
(Drik Panchang, New Delhi, 2026-09-07):
  Sun sidereal longitude 140.1937° (Leo), Moon 86.0363° (Gemini)
    → Tithi: Ekadashi (Krishna), #26/30
    → Nakshatra: Punarvasu, #7/27
    → Yoga: Vyatipata, #17/27
"""
from __future__ import annotations

import math

import pytest
import swisseph as swe

from app.astro.ephemeris import get_planet_positions
from app.astro.panchang import (
    TITHI_NAMES,
    YOGA_NAMES,
    calculate_energy_barometers,
    calculate_panchang,
    compute_gauge_score,
)


# ---------------------------------------------------------------------------
# calculate_panchang — hand-verified reference
# ---------------------------------------------------------------------------

class TestPanchangReferenceValues:
    def test_reference_date_tithi_nakshatra_yoga(self):
        """2026-09-07 ~06:00 IST, New Delhi — verified vs Drik Panchang."""
        swe.set_ephe_path("./ephe")
        jd = swe.julday(2026, 9, 7, 0.5)  # 00:30 UT = 06:00 IST
        positions = get_planet_positions(jd, swe.SIDM_LAHIRI)
        sun = next(p for p in positions if p.name == "Sun")
        moon = next(p for p in positions if p.name == "Moon")

        result = calculate_panchang(sun.longitude, moon.longitude)

        assert result["tithi"] == "Ekadashi (Krishna)"
        assert result["tithi_num"] == 26
        assert result["nakshatra"] == "Punarvasu"
        assert result["nakshatra_num"] == 7
        assert result["yoga"] == "Vyatipata"
        assert result["yoga_num"] == 17


class TestCalculatePanchangRules:
    def test_tithi_one_starts_at_conjunction(self):
        """Exact Sun-Moon conjunction (diff 0°) starts tithi 1 (Shukla Pratipat)."""
        result = calculate_panchang(100.0, 100.0)
        assert result["tithi_num"] == 1
        assert result["tithi"] == "Pratipat (Shukla)"

    def test_new_moon_is_amavasya(self):
        """Tithi 30 (Amavasya) spans 348°-360° of Sun-Moon separation."""
        result = calculate_panchang(100.0, 100.0 + 350.0)
        assert result["tithi_num"] == 30
        assert result["tithi"] == "Amavasya"

    def test_full_moon_is_purnima(self):
        """Tithi 15 (Purnima) spans 168°-180° of separation."""
        result = calculate_panchang(100.0, 100.0 + 172.0)
        assert result["tithi_num"] == 15
        assert result["tithi"] == "Purnima"

    def test_krishna_pratipat_starts_at_opposition(self):
        """Exact 180° separation starts tithi 16 (Krishna Pratipat)."""
        result = calculate_panchang(100.0, 280.0)
        assert result["tithi_num"] == 16
        assert result["tithi"] == "Pratipat (Krishna)"

    def test_nakshatra_boundary_at_zero(self):
        """Moon at 0° → nakshatra 1 (Ashwini)."""
        result = calculate_panchang(0.0, 0.0)
        assert result["nakshatra_num"] == 1
        assert result["nakshatra"] == "Ashwini"

    def test_tithi_wraps_across_zero_difference(self):
        """Moon just behind the Sun (diff ≈ 359°) → last tithi, not 0."""
        result = calculate_panchang(10.0, 9.5)
        assert result["tithi_num"] == 30

    def test_all_names_covered(self):
        """Every tithi index 0-29 and yoga index 0-26 maps to a name."""
        assert len(TITHI_NAMES) == 30
        assert len(YOGA_NAMES) == 27
        for tithi_num in range(1, 31):
            diff = (tithi_num - 0.5) * 12.0
            result = calculate_panchang(0.0, diff)
            assert result["tithi"] == TITHI_NAMES[tithi_num - 1]

    def test_outputs_are_contiguous_integers(self):
        for sun, moon in [(0, 0), (45.7, 233.2), (200.5, 80.1)]:
            result = calculate_panchang(sun, moon)
            assert 1 <= result["tithi_num"] <= 30
            assert 1 <= result["nakshatra_num"] <= 27
            assert 1 <= result["yoga_num"] <= 27


# ---------------------------------------------------------------------------
# compute_gauge_score — deterministic aspect wave
# ---------------------------------------------------------------------------

class TestComputeGaugeScore:
    def test_conjunction_scores_high(self):
        assert compute_gauge_score(100.0, 100.0) == 75

    def test_opposition_scores_low(self):
        assert compute_gauge_score(280.0, 100.0) == 25

    def test_shortest_arc_is_used(self):
        """350° apart is treated as a tight 10° aspect — still scores high."""
        assert compute_gauge_score(10.0, 350.0) >= 90

    def test_score_within_bounds_for_sweep(self):
        """Scores stay in 0-100 across a full 0-180° sweep."""
        for diff in range(0, 181, 5):
            score = compute_gauge_score(float(diff), 0.0)
            assert 0 <= score <= 100

    def test_score_is_symmetric(self):
        assert compute_gauge_score(80.0, 20.0) == compute_gauge_score(20.0, 80.0)

    def test_sextile_scores_above_square(self):
        """Harmonious 60° must score well above the tense 90° square."""
        assert compute_gauge_score(60.0, 0.0) > compute_gauge_score(90.0, 0.0)

    def test_trine_scores_above_square(self):
        """Harmonious 120° must score above the 90° square."""
        assert compute_gauge_score(120.0, 0.0) > compute_gauge_score(90.0, 0.0)


# ---------------------------------------------------------------------------
# calculate_energy_barometers — gauge composition
# ---------------------------------------------------------------------------

def _planets(**overrides):
    base = {
        "Sun": 120.0,
        "Moon": 240.0,
        "Mercury": 122.0,
        "Venus": 140.0,
        "Mars": 80.0,
        "Saturn": 300.0,
    }
    base.update(overrides)
    return [{"name": name, "longitude": lon} for name, lon in base.items()]


class TestCalculateEnergyBarometers:
    def test_returns_all_four_gauges_in_range(self):
        scores = calculate_energy_barometers(_planets(), _planets())
        assert set(scores.keys()) == {"focus", "creativity", "serenity", "vitality"}
        for value in scores.values():
            assert 0 <= value <= 100

    def test_identical_transits_to_natal_max_out(self):
        """Transit planets conjunct their natal counterparts → every gauge 75."""
        scores = calculate_energy_barometers(_planets(), _planets())
        assert all(value == 75 for value in scores.values())

    def test_opposed_saturn_lowers_focus(self):
        natal = _planets(Saturn=300.0)
        transits = _planets(Saturn=120.0)  # 180° from natal Saturn
        baseline = calculate_energy_barometers(_planets(Saturn=300.0), natal)
        assert (
            calculate_energy_barometers(transits, natal)["focus"] < baseline["focus"]
        )

    def test_opposed_mars_lowers_vitality(self):
        natal = _planets(Mars=80.0)
        transits = _planets(Mars=260.0)  # 180° from natal Mars
        baseline = calculate_energy_barometers(_planets(Mars=80.0), natal)
        assert (
            calculate_energy_barometers(transits, natal)["vitality"] < baseline["vitality"]
        )

    def test_scores_change_as_transits_move(self):
        natal = _planets()
        morning = calculate_energy_barometers(_planets(Sun=122.0, Moon=245.0), natal)
        evening = calculate_energy_barometers(_planets(Sun=130.0, Moon=260.0), natal)
        assert morning != evening
