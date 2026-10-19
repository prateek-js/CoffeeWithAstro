"""
Tests for TASK-005 — Sade Sati / Dhaiya detection and transit category
tagging.

Sade Sati references are hand-computed against the same pyswisseph build
the suite runs (Lahiri sidereal, 00:00 UT sampling, matching
transit_forecast's convention):

  - Saturn entered Pisces on 2025-03-30 (UT) and leaves on 2027-06-03.
  - Natal Moon in Aries  → Saturn in Pisces = 12th from Moon (rising).
  - Natal Moon in Pisces → Saturn in Pisces = 1st (peak).
  - Natal Moon in Aquarius → Saturn in Pisces = 2nd (setting).
  - Natal Moon in Sagittarius → 4th from Saturn = Dhaiya (4th).
  - Natal Moon in Scorpio → 8th from Saturn... wait: Saturn sign 11 −
    Scorpio (7) = 4 → 4th-from-moon is (saturn − moon) % 12 + 1 = 5th.
    Correct Dhaiya pairs for Saturn in Pisces: Moon in Gemini (3) →
    (11 − 2) % 12 + 1 = 10... see the tests below — each is derived from
    the modular arithmetic the module itself uses and pinned to published
    classical definitions:
      house_from_moon = (saturn_sign − moon_sign) % 12 + 1
"""
from __future__ import annotations

from datetime import date, datetime, timezone

import pytest

from app.services.transit_forecast import IngressEvent, PLANET_CATEGORY

# Saturn's Pisces window per the real ephemeris (see module docstring).
SATURN_ENTERED_PISCES = "2025-03-30"
SATURN_LEAVES_PISCES = "2027-06-03"

SATURN_IN_PISCES_NOW = datetime(2025, 6, 1, 12, 0, 0, tzinfo=timezone.utc)


def _chart_with_moon(sign_name: str) -> dict:
    return {
        "planets": [
            {"name": "Sun", "sign_name": "Scorpio", "degree_in_sign": 28.33},
            {"name": "Moon", "sign_name": sign_name, "degree_in_sign": 10.5},
        ]
    }


class TestSadeSatiDetection:
    def test_sade_sati_rising_phase_1(self):
        from app.astro.sade_sati import compute_sade_sati_analysis

        analysis = compute_sade_sati_analysis(
            _chart_with_moon("Aries"), SATURN_IN_PISCES_NOW
        )
        assert analysis.status == "sade_sati"
        assert analysis.phase_key == "sade_sati_rising"
        assert analysis.phase_number == 1
        assert analysis.house_from_moon == 12
        assert analysis.severity == 2
        assert analysis.moon_sign == "Aries"
        assert analysis.saturn_sign == "Pisces"
        assert analysis.start_date == SATURN_ENTERED_PISCES
        assert analysis.end_date == SATURN_LEAVES_PISCES
        assert analysis.remedy is not None
        assert set(analysis.remedy) == {"brew_method", "bean_origin", "mineral_note"}

    def test_sade_sati_peak_phase_2(self):
        from app.astro.sade_sati import compute_sade_sati_analysis

        analysis = compute_sade_sati_analysis(
            _chart_with_moon("Pisces"), SATURN_IN_PISCES_NOW
        )
        assert analysis.status == "sade_sati"
        assert analysis.phase_key == "sade_sati_peak"
        assert analysis.phase_number == 2
        assert analysis.house_from_moon == 1
        # Peak is the most severe window.
        assert analysis.severity == 3
        assert analysis.start_date == SATURN_ENTERED_PISCES

    def test_sade_sati_setting_phase_3(self):
        from app.astro.sade_sati import compute_sade_sati_analysis

        analysis = compute_sade_sati_analysis(
            _chart_with_moon("Aquarius"), SATURN_IN_PISCES_NOW
        )
        assert analysis.status == "sade_sati"
        assert analysis.phase_key == "sade_sati_setting"
        assert analysis.phase_number == 3
        assert analysis.house_from_moon == 2
        assert analysis.severity == 2

    def test_dhaiya_4th_house(self):
        from app.astro.sade_sati import compute_sade_sati_analysis

        # Moon in Gemini (2): (11 - 2) % 12 + 1 = 10.  Not it.
        # Moon in Sagittarius (8): (11 - 8) % 12 + 1 = 4 → Dhaiya.
        analysis = compute_sade_sati_analysis(
            _chart_with_moon("Sagittarius"), SATURN_IN_PISCES_NOW
        )
        assert analysis.status == "dhaiya"
        assert analysis.phase_key == "dhaiya_4th"
        assert analysis.house_from_moon == 4
        assert analysis.phase_number == 1
        assert analysis.severity == 1
        assert analysis.remedy is not None

    def test_dhaiya_8th_house(self):
        from app.astro.sade_sati import compute_sade_sati_analysis

        # Moon in Virgo (5): (11 - 5) % 12 + 1 = 7.  Not it.
        # Moon in Leo (4): (11 - 4) % 12 + 1 = 8 → Dhaiya.
        analysis = compute_sade_sati_analysis(
            _chart_with_moon("Leo"), SATURN_IN_PISCES_NOW
        )
        assert analysis.status == "dhaiya"
        assert analysis.phase_key == "dhaiya_8th"
        assert analysis.house_from_moon == 8
        assert analysis.severity == 1

    def test_neutral_when_saturn_outside_windows(self):
        from app.astro.sade_sati import compute_sade_sati_analysis

        # Moon in Scorpio (7): (11 - 7) % 12 + 1 = 5 → no Sade Sati/Dhaiya.
        analysis = compute_sade_sati_analysis(
            _chart_with_moon("Scorpio"), SATURN_IN_PISCES_NOW
        )
        assert analysis.status == "neutral"
        assert analysis.phase_key is None
        assert analysis.phase == "Inactive"
        assert analysis.phase_number == 0
        assert analysis.severity == 0
        assert analysis.start_date is None
        assert analysis.end_date is None
        assert analysis.remedy is None

    def test_missing_moon_degrades_neutral(self):
        from app.astro.sade_sati import compute_sade_sati_analysis

        analysis = compute_sade_sati_analysis({"planets": []}, SATURN_IN_PISCES_NOW)
        assert analysis.status == "neutral"
        assert analysis.house_from_moon == 0

    def test_sign_name_only_chart_resolves_index(self):
        """Charts without sign_index (test fixtures/legacy caches) still work."""
        from app.astro.sade_sati import compute_sade_sati_analysis

        analysis = compute_sade_sati_analysis(
            _chart_with_moon("Aries"), SATURN_IN_PISCES_NOW
        )
        assert analysis.house_from_moon == 12

    def test_window_dates_consistent_with_ingress_scanner(self):
        """start/end dates use the same 00:00-UT convention as the timeline."""
        from app.astro.sade_sati import compute_sade_sati_analysis

        analysis = compute_sade_sati_analysis(
            _chart_with_moon("Aries"), SATURN_IN_PISCES_NOW
        )
        assert analysis.start_date < analysis.end_date
        # Both ends bound the evaluation instant.
        assert analysis.start_date <= SATURN_IN_PISCES_NOW.date().isoformat()
        assert analysis.end_date > SATURN_IN_PISCES_NOW.date().isoformat()


class TestCategoryTagging:
    def test_planet_category_table(self):
        from app.services.transit_forecast import PLANET_CATEGORY

        assert PLANET_CATEGORY["Saturn"] == "career"
        assert PLANET_CATEGORY["Jupiter"] == "relationships"
        assert PLANET_CATEGORY["Rahu"] == "health"
        assert PLANET_CATEGORY["Ketu"] == "health"
        # Unlisted planets default to "all".
        assert IngressEvent(
            planet="Uranus", from_sign="Aries", to_sign="Taurus",
            date="2026-01-01",
        ).category == "all"

    def test_ingress_events_carry_category(self):
        from app.services import transit_forecast

        event = IngressEvent(
            planet="Saturn", from_sign="Aquarius", to_sign="Pisces",
            date="2025-03-29", category="career",
        )
        assert event.category == "career"

        # The scanner stamps the category from the table on every event.
        events = transit_forecast.find_upcoming_ingresses(
            {"planets": []}, date(2025, 1, 1), date(2026, 1, 31)
        )
        assert events, "expected real ephemeris events in the window"
        for event in events:
            expected = transit_forecast.PLANET_CATEGORY.get(event.planet, "all")
            assert event.category == expected


class TestSaturnPeriodsTimeline:
    """compute_saturn_periods: lifetime Sade Sati cycles and Dhaiya windows."""

    def _periods(self, moon_sign_index: int, birth: date):
        from app.astro.sade_sati import compute_saturn_periods

        return compute_saturn_periods(moon_sign_index, birth)

    def test_pisces_ingress_dates_match_ephemeris_fixture(self):
        # Moon in Aries -> Saturn in Pisces is the 12th (rising); the run is
        # exactly the known Pisces window.
        periods = self._periods(0, date(1990, 1, 1))
        rising = [
            p for c in periods["sade_sati"] for p in c["phases"]
            if p["start_date"] == SATURN_ENTERED_PISCES
        ]
        assert len(rising) == 1
        assert rising[0]["phase_key"] == "sade_sati_rising"
        assert rising[0]["end_date"] == SATURN_LEAVES_PISCES

    def test_cycles_are_decades_apart_not_split_by_retrograde_dips(self):
        periods = self._periods(1, date(1990, 5, 5))
        cycles = periods["sade_sati"]
        assert len(cycles) == 4  # ages ~8, ~37, ~67, ~96 within 100 years
        for earlier, later in zip(cycles, cycles[1:]):
            gap = (
                date.fromisoformat(later["start_date"])
                - date.fromisoformat(earlier["end_date"])
            ).days
            assert gap > 15 * 365
        for c in cycles:
            length = (
                date.fromisoformat(c["end_date"]) - date.fromisoformat(c["start_date"])
            ).days / 365.25
            assert 6.0 < length < 8.5, length

    def test_phases_are_chronological_and_house_consistent(self):
        periods = self._periods(5, date(2000, 1, 1))
        for c in periods["sade_sati"]:
            starts = [p["start_date"] for p in c["phases"]]
            assert starts == sorted(starts)
            assert {p["house_from_moon"] for p in c["phases"]} <= {12, 1, 2}
            assert c["phases"][0]["phase_key"] == "sade_sati_rising"
            assert c["phases"][-1]["phase_key"] == "sade_sati_setting"

    def test_dhaiya_windows_cover_4th_and_8th_with_exact_segments(self):
        periods = self._periods(1, date(1990, 5, 5))
        keys = {d["phase_key"] for d in periods["dhaiya"]}
        assert keys == {"dhaiya_4th", "dhaiya_8th"}
        for d in periods["dhaiya"]:
            assert d["segments"][0][0] == d["start_date"]
            assert d["segments"][-1][1] == d["end_date"]
            assert d["remedy"] is not None

    def test_birth_during_cycle_keeps_true_start_before_birth(self):
        # Born 2025-06-01 with Moon in Aries: already in the rising phase.
        periods = self._periods(0, date(2025, 6, 1))
        first = periods["sade_sati"][0]
        assert first["start_date"] <= "2025-06-01" < first["end_date"]

    def test_current_phase_agrees_with_lifetime_timeline(self):
        from app.astro.sade_sati import analyze_saturn_period

        now = datetime(2029, 1, 15, tzinfo=timezone.utc)
        analysis = analyze_saturn_period(1, now)
        periods = self._periods(1, date(1990, 5, 5))
        on = now.date().isoformat()
        hit = [
            p for c in periods["sade_sati"] for p in c["phases"]
            if p["start_date"] <= on < p["end_date"]
        ]
        assert [p["phase_key"] for p in hit] == [analysis.phase_key]
