"""
Tests for backend/app/astro/moon_phase.py (TASK-021): current lunar phase
(name, illumination, age, Paksha, sign, Nakshatra) and forward/backward
phase-crossing search for the four primary phases.

Reference instants hand-verified against independent public sources
(Griffith Observatory / PAGASA astronomical diary / Star Walk, September 2026):
  New Moon:  2026-09-11 03:27 UTC
  Full Moon: 2026-09-26 16:49 UTC

These are geocentric Sun-Moon phase-angle extrema. Because the Lahiri
ayanamsa offset is identical for Sun and Moon, it cancels out of the
Moon-minus-Sun sidereal longitude difference this module computes — so the
sidereal phase angle used here coincides with the tropical/astronomical one,
making these public instants directly usable as ground truth.
"""
from __future__ import annotations

import pytest
import swisseph as swe

from app.astro.moon_phase import (
    PHASE_NAMES,
    _find_phase_crossing,
    _phase_diff_deg,
    _phase_name_for_diff,
    _wrap180,
    get_current_moon_phase,
    get_upcoming_moon_phases,
)

_NEW_MOON_JD = swe.julday(2026, 9, 11, 3 + 27 / 60)
_FULL_MOON_JD = swe.julday(2026, 9, 26, 16 + 49 / 60)


# ---------------------------------------------------------------------------
# get_current_moon_phase / _find_phase_crossing — hand-verified reference
# ---------------------------------------------------------------------------

class TestMoonPhaseReferenceValues:
    def test_new_moon_reference_illumination_and_phase(self):
        swe.set_ephe_path("./ephe")
        result = get_current_moon_phase(_NEW_MOON_JD)
        assert result["phase_name"] == "New Moon"
        assert result["illumination_percent"] < 1.0
        assert result["age_days"] < 0.01

    def test_full_moon_reference_illumination_and_phase(self):
        swe.set_ephe_path("./ephe")
        result = get_current_moon_phase(_FULL_MOON_JD)
        assert result["phase_name"] == "Full Moon"
        assert result["illumination_percent"] > 99.0

    def test_find_phase_crossing_locates_new_moon(self):
        swe.set_ephe_path("./ephe")
        start = swe.julday(2026, 9, 5, 0.0)
        found = _find_phase_crossing(start, 0.0, 1)
        assert abs(found - _NEW_MOON_JD) < 0.02  # ~29 minutes

    def test_find_phase_crossing_locates_full_moon(self):
        swe.set_ephe_path("./ephe")
        start = swe.julday(2026, 9, 20, 0.0)
        found = _find_phase_crossing(start, 180.0, 1)
        assert abs(found - _FULL_MOON_JD) < 0.02  # ~29 minutes


# ---------------------------------------------------------------------------
# _phase_name_for_diff — 8-bucket boundaries
# ---------------------------------------------------------------------------

class TestPhaseBucketing:
    def test_bucket_centers(self):
        centers = [0.0, 45.0, 90.0, 135.0, 180.0, 225.0, 270.0, 315.0]
        for angle, name in zip(centers, PHASE_NAMES):
            assert _phase_name_for_diff(angle) == name

    def test_lower_boundary_rolls_into_next_bucket(self):
        """Each bucket spans [-22.5, 22.5) around its center — the upper
        edge belongs to the *next* named phase."""
        assert _phase_name_for_diff(22.5) == "Waxing Crescent"
        assert _phase_name_for_diff(67.5) == "First Quarter"

    def test_wraps_around_360(self):
        assert _phase_name_for_diff(337.5) == "New Moon"
        assert _phase_name_for_diff(359.9) == "New Moon"
        assert _phase_name_for_diff(337.4) == "Waning Crescent"


# ---------------------------------------------------------------------------
# Paksha boundary — flips exactly at the Full Moon (diff == 180°)
# ---------------------------------------------------------------------------

class TestPakshaBoundary:
    def test_paksha_flips_across_full_moon(self):
        swe.set_ephe_path("./ephe")
        before = get_current_moon_phase(_FULL_MOON_JD - 0.01)
        after = get_current_moon_phase(_FULL_MOON_JD + 0.01)
        assert before["paksha"] == "Shukla"
        assert after["paksha"] == "Krishna"


# ---------------------------------------------------------------------------
# _find_phase_crossing — forward/backward self-consistency + failure mode
# ---------------------------------------------------------------------------

class TestFindPhaseCrossing:
    def test_forward_search_lands_on_target(self):
        swe.set_ephe_path("./ephe")
        jd_start = swe.julday(2026, 9, 1, 0.0)
        found = _find_phase_crossing(jd_start, 90.0, 1)
        assert abs(_wrap180(_phase_diff_deg(found) - 90.0)) < 0.02

    def test_backward_search_lands_on_target(self):
        swe.set_ephe_path("./ephe")
        jd_start = swe.julday(2026, 9, 20, 0.0)
        found = _find_phase_crossing(jd_start, 0.0, -1)
        assert found < jd_start
        assert abs(_wrap180(_phase_diff_deg(found) - 0.0)) < 0.02

    def test_raises_when_no_crossing_exists(self, monkeypatch):
        import app.astro.moon_phase as moon_phase_module

        monkeypatch.setattr(moon_phase_module, "_phase_diff_deg", lambda jd: 10.0)
        with pytest.raises(ValueError):
            moon_phase_module._find_phase_crossing(swe.julday(2026, 9, 1, 0.0), 90.0, 1)


# ---------------------------------------------------------------------------
# get_upcoming_moon_phases — ordering and coverage of the 4 primary phases
# ---------------------------------------------------------------------------

class TestUpcomingPhasesOrdering:
    def test_returns_four_ascending_distinct_phases_within_window(self):
        swe.set_ephe_path("./ephe")
        jd_start = swe.julday(2026, 9, 15, 0.0)
        results = get_upcoming_moon_phases(jd_start)

        assert len(results) == 4
        assert {r["phase_name"] for r in results} == {
            "New Moon", "First Quarter", "Full Moon", "Last Quarter",
        }

        timestamps = [r["exact_timestamp"] for r in results]
        assert timestamps == sorted(timestamps)

        for r in results:
            assert r["exact_timestamp"].tzinfo is not None
            assert r["ritual_note"]
            assert r["sign"]
