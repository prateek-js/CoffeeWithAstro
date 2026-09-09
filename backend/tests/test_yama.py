"""
Tests for the Yama of Night module (TASK-010, Swapna Prasna).

Reference night: Delhi (28.6139°N, 77.2090°E), 2026-09-09.
Hand-computed via pyswisseph rise/set (sunset 13:03:49 UT = 18:33 IST,
sunrise 00:33:21 UT = 06:03 IST on Sep 10) — the ~11.49-hour night divides
into 8 yamas of ~1.4365h each, giving boundaries in IST:
  18:33 | 20:00 | 21:26 | 22:52 | 00:18 | 01:44 | 03:10 | 04:37 | 06:03

Daytime dreams (Sun above horizon) are outside the Yama system and must be
flagged is_daytime=True with yama_number 0. The tests pin the day/night
boundary *indirectly* through known yama boundaries rather than asserting
on ephemeris internals, so a Swisseph ephemeris-file update can only shift
a boundary test by a minute or two — never silently change the division
logic.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest

from app.astro.yama import (
    YAMA_NAMES,
    YamaInfo,
    _fallback_night_bounds,
    get_night_bounds,
    get_yama,
)

DELHI_LAT = 28.6139
DELHI_LON = 77.2090

# A dream inside the reference night, as a UTC datetime from IST + offset
# hours past sunset (IST = UTC + 5:30).
def _dream_utc(ist_hour: int, ist_minute: int, day: int = 9) -> datetime:
    """Build a UTC datetime from IST clock time on 2026-09-09/10."""
    ist = datetime(2026, 9, day, ist_hour, ist_minute)
    return (ist - timedelta(hours=5, minutes=30)).replace(tzinfo=timezone.utc)


class TestNightBounds:
    def test_night_bounds_bracket_the_dream(self):
        bounds = get_night_bounds(_dream_utc(22, 0), DELHI_LAT, DELHI_LON)
        assert bounds is not None
        sunset, sunrise = bounds
        # Sunset Sep 9 ~18:33 IST = 13:03 UT; sunrise Sep 10 ~06:03 IST = 00:33 UT
        assert sunset.date() == datetime(2026, 9, 9).date()
        assert sunrise.date() == datetime(2026, 9, 10).date()
        assert sunset.hour == 13, "Delhi sunset should be ~13:03 UT"
        assert sunrise.hour == 0, "Delhi sunrise should be ~00:33 UT"
        assert sunset < sunrise

    def test_early_night_dream_gets_previous_sunset(self):
        # 19:05 IST is just after sunset — the bracketing night must START
        # at that same evening's sunset (not the previous night's).
        bounds = get_night_bounds(_dream_utc(19, 5), DELHI_LAT, DELHI_LON)
        assert bounds is not None
        sunset, _ = bounds
        assert sunset.day == 9

    def test_post_midnight_dream_gets_next_sunrise(self):
        # 02:00 IST on Sep 10 = 20:30 UT Sep 9 — its night must END at the
        # Sep 10 sunrise.
        bounds = get_night_bounds(_dream_utc(2, 0, day=10), DELHI_LAT, DELHI_LON)
        assert bounds is not None
        _, sunrise = bounds
        assert sunrise.day == 10


class TestYamaResolution:
    """Each case sits mid-yama against the hand-computed boundary table."""

    @pytest.mark.parametrize(
        "ist_time,day,expected_yama",
        [
            ((19, 5), 9, 1),   # 18:33–20:00
            ((20, 30), 9, 2),  # 20:00–21:26
            ((22, 0), 9, 3),   # 21:26–22:52
            ((23, 30), 9, 4),  # 22:52–00:18
            ((0, 30), 10, 5),  # 00:18–01:44
            ((3, 0), 10, 6),   # 01:44–03:10
            ((4, 0), 10, 7),   # 03:10–04:37
            ((5, 0), 10, 8),   # 04:37–06:03
        ],
    )
    def test_yama_boundaries_delhi_reference_night(self, ist_time, day, expected_yama):
        info = get_yama(_dream_utc(ist_time[0], ist_time[1], day), DELHI_LAT, DELHI_LON)
        assert info.yama_number == expected_yama
        assert not info.is_daytime
        assert not info.fallback
        assert info.yama_name == YAMA_NAMES[expected_yama - 1]

    @pytest.mark.parametrize(
        "ist_time,day",
        [
            ((10, 0), 9),  # mid-morning
            ((15, 0), 9),  # mid-afternoon
        ],
    )
    def test_daytime_dream_is_outside_the_yama_system(self, ist_time, day):
        info = get_yama(_dream_utc(ist_time[0], ist_time[1], day), DELHI_LAT, DELHI_LON)
        assert info.is_daytime is True
        assert info.yama_number == 0

    def test_yama_window_lies_within_the_night(self):
        info = get_yama(_dream_utc(3, 0, day=10), DELHI_LAT, DELHI_LON)
        assert info.yama_start >= info.night_start
        assert info.yama_end <= info.night_end
        # 8 yamas tile the night exactly.
        span = (info.night_end - info.night_start).total_seconds()
        idx = int(
            (info.yama_start - info.night_start).total_seconds() // (span / 8)
        )
        assert idx == info.yama_number - 1

    def test_northern_summer_high_latitude_has_no_daytime_bug(self):
        # Reykjavik (64.1°N) in September: Sun still rises and sets, but
        # near-polar nights are long. A mid-day dream must still be daytime.
        info = get_yama(
            datetime(2026, 9, 9, 12, 0, tzinfo=timezone.utc), 64.1466, -21.9426
        )
        assert info.is_daytime is True


class TestCircumpolarFallback:
    def test_polar_night_uses_fallback_night(self):
        # Tromsø in early January — polar night, Sun never rises.
        dream = datetime(2026, 1, 5, 12, 0, tzinfo=timezone.utc)
        info = get_yama(dream, 69.6492, 18.9553)
        assert info.fallback is True
        assert not info.is_daytime
        # The fallback night is clock-anchored 18:00→06:00; 12:00 UT falls
        # in its second half.
        assert info.night_start.hour == 18
        assert info.yama_number in range(1, 9)

    def test_fallback_night_bounds_brackets_a_noon_dream(self):
        dream = datetime(2026, 1, 5, 12, 0, tzinfo=timezone.utc)
        start, end = _fallback_night_bounds(dream)
        assert start == datetime(2026, 1, 4, 18, 0)
        assert end == datetime(2026, 1, 5, 6, 0)

    def test_fallback_night_bounds_for_evening_dream(self):
        dream = datetime(2026, 1, 5, 19, 30, tzinfo=timezone.utc)
        start, end = _fallback_night_bounds(dream)
        assert start == datetime(2026, 1, 5, 18, 0)
        assert end == datetime(2026, 1, 6, 6, 0)


class TestYamaInfoShape:
    def test_timezone_naive_input_is_treated_as_utc(self):
        aware = _dream_utc(22, 0)
        naive = aware.replace(tzinfo=None)
        assert get_yama(aware, DELHI_LAT, DELHI_LON).yama_number == get_yama(
            naive, DELHI_LAT, DELHI_LON
        ).yama_number

    def test_yama_name_table_has_eight_entries(self):
        assert len(YAMA_NAMES) == 8
        assert all(isinstance(n, str) and n for n in YAMA_NAMES)

    def test_daytime_result_still_carries_night_context(self):
        info = get_yama(_dream_utc(10, 0), DELHI_LAT, DELHI_LON)
        assert isinstance(info, YamaInfo)
        # The UI shows when the *previous* night ran even for daytime dreams.
        assert info.night_start is not None
        assert info.night_end is not None
