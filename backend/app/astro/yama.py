"""
Yama of Night — the classical eight-part division of the night (TASK-010,
Swapna Prasna dream interpretation).

The night (sunset → next sunrise) is divided into 8 equal parts. The 1st
Yama begins just after sunset; the 8th ends just before sunrise. Dreams
occurring during a Yama are interpreted against that Yama's character
(e.g. the 4th, around midnight, and the 8th, just before sunrise, are the
classes Swapna Marga texts treat as most prophetic). Daytime dreams
(naps) sit outside the Yama system entirely.

Sunrise/sunset come from the same ``swe.rise_trans`` machinery the Hora
module (app/astro/hora.py) uses — the two features must agree on what
"night" means for a location. Circumpolar latitudes (no rising/setting
Sun) fall back to clock-anchored night boundaries (18:00 → 06:00 local
mean solar), flagged via ``fallback=True`` in the same spirit as hora's
equal-hour fallback.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Optional

import swisseph as swe

# Yama names 1..8 — descriptive classical labels (Prasna Marga ch. 31 /
# Swapna Prasna convention). Yama numbering runs from sunset.
YAMA_NAMES: list[str] = [
    "First Yama (just after sunset)",
    "Second Yama (early night)",
    "Third Yama (before midnight)",
    "Fourth Yama (around midnight)",
    "Fifth Yama (after midnight)",
    "Sixth Yama (deep night)",
    "Seventh Yama (pre-dawn)",
    "Eighth Yama (just before sunrise)",
]

_YAMAS_PER_NIGHT = 8

# Fallback night boundaries when the Sun is circumpolar: a clock-anchored
# 18:00–06:00 UT night, divided the same way. Flagged via `fallback`.
_FALLBACK_NIGHT_START_HOUR = 18
_FALLBACK_NIGHT_END_HOUR = 6


def _to_naive_utc(dt: datetime) -> datetime:
    if dt.tzinfo is not None:
        return dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def _jd_to_naive_utc(jd: float) -> datetime:
    year, month, day, hour_frac = swe.revjul(jd)
    hour = int(hour_frac)
    minute_frac = (hour_frac - hour) * 60
    minute = int(minute_frac)
    second = (minute_frac - minute) * 60
    whole_second = int(second)
    microsecond = int(round((second - whole_second) * 1_000_000))
    return datetime(year, month, day, hour, minute, whole_second) + timedelta(
        microseconds=microsecond
    )


def _naive_utc_to_jd(dt: datetime) -> float:
    dt = _to_naive_utc(dt)
    hour_ut = dt.hour + dt.minute / 60.0 + (dt.second + dt.microsecond / 1_000_000) / 3600.0
    return swe.julday(dt.year, dt.month, dt.day, hour_ut)


def _sun_event(jd_start: float, lat: float, lon: float, rise: bool) -> Optional[float]:
    """JD (UT) of the next sunrise/sunset at/after ``jd_start``; None if circumpolar."""
    geopos = (lon, lat, 0.0)
    rsmi = swe.CALC_RISE if rise else swe.CALC_SET
    res, tret = swe.rise_trans(jd_start, swe.SUN, rsmi, geopos)
    if res != 0:
        return None
    return tret[0]


def get_night_bounds(
    dream_utc: datetime,
    lat: float,
    lon: float,
) -> Optional[tuple]:
    """
    Return the (sunset, sunrise) pair bracketing ``dream_utc`` — the night
    that contains it — as naive-UTC datetimes.

    Searches for the most recent sunset at/before the dream instant and the
    next sunrise after that sunset. Returns None when the Sun is
    circumpolar at this location/date (caller applies the fallback night).
    """
    dream_naive = _to_naive_utc(dream_utc)
    jd_dream = _naive_utc_to_jd(dream_naive)

    geopos = (lon, lat, 0.0)

    # Find the sunset at/before the dream instant (or just before it — a
    # dream AT sunset is 1st Yama). Search back day by day for the most
    # recent set event at or before the dream.
    jd_search = jd_dream
    sunset_jd = None
    for _ in range(3):
        res, tret = swe.rise_trans(jd_search, swe.SUN, swe.CALC_SET, geopos)
        if res != 0:
            return None
        candidate = tret[0]
        if candidate <= jd_dream:
            sunset_jd = candidate
            break
        jd_search = candidate - 1.0
    else:
        return None

    res, tret = swe.rise_trans(sunset_jd, swe.SUN, swe.CALC_RISE, geopos)
    if res != 0:
        return None
    sunrise_jd = tret[0]

    if sunrise_jd <= sunset_jd:
        return None

    return (_jd_to_naive_utc(sunset_jd), _jd_to_naive_utc(sunrise_jd))


def _fallback_night_bounds(dream_utc: datetime) -> tuple:
    """Clock-anchored 18:00→06:00 UT night bracketing the dream instant."""
    dream_naive = _to_naive_utc(dream_utc)
    if dream_naive.hour >= _FALLBACK_NIGHT_START_HOUR:
        start = dream_naive.replace(
            hour=_FALLBACK_NIGHT_START_HOUR, minute=0, second=0, microsecond=0
        )
        end = start + timedelta(hours=12)
    else:
        end = dream_naive.replace(
            hour=_FALLBACK_NIGHT_END_HOUR, minute=0, second=0, microsecond=0
        )
        start = end - timedelta(hours=12)
    return (start, end)


@dataclass
class YamaInfo:
    """The Yama of Night containing a given dream instant."""

    yama_number: int  # 1..8
    yama_name: str
    night_start: datetime  # sunset (naive UTC)
    night_end: datetime  # sunrise (naive UTC)
    yama_start: datetime
    yama_end: datetime
    is_daytime: bool
    fallback: bool = False


def get_yama(dream_utc: datetime, lat: float, lon: float) -> YamaInfo:
    """
    Resolve the Yama of Night for a dream instant at the given location.

    A dream that falls between sunrise and sunset (a daytime nap) is
    outside the Yama system: ``is_daytime=True`` is returned with
    yama_number 0 and the bracketing sun events still attached (so the UI
    can show when the Sun rose/set), and no night division is applied.

    Circumpolar latitudes (no true rise/set) degrade to the clock-anchored
    fallback night with ``fallback=True``.
    """
    dream_naive = _to_naive_utc(dream_utc)
    jd_dream = _naive_utc_to_jd(dream_naive)

    # Daytime check first: is the Sun above the horizon at the dream instant?
    # Simple, robust proxy: compute the Sun's apparent position relative to
    # the horizon at the dream instant via the next rise/set events.
    geopos = (lon, lat, 0.0)
    res_rise, tret_rise = swe.rise_trans(jd_dream, swe.SUN, swe.CALC_RISE, geopos)
    res_set, tret_set = swe.rise_trans(jd_dream, swe.SUN, swe.CALC_SET, geopos)

    if res_rise == 0 and res_set == 0:
        next_rise = tret_rise[0]
        next_set = tret_set[0]
        # The Sun is up iff the next solar event is a SET (it will set while
        # still above the horizon). A dream is a daytime dream iff the next
        # event is the set — or the next rise comes after the next set.
        is_daytime = next_set < next_rise
    else:
        # Circumpolar: never a daytime dream in the classical sense.
        is_daytime = False

    if is_daytime:
        bounds = get_night_bounds(dream_utc, lat, lon)
        night_start = bounds[0] if bounds else _fallback_night_bounds(dream_naive)[0]
        night_end = bounds[1] if bounds else _fallback_night_bounds(dream_naive)[1]
        return YamaInfo(
            yama_number=0,
            yama_name="Daytime dream (outside the Yama of Night)",
            night_start=night_start,
            night_end=night_end,
            yama_start=dream_naive,
            yama_end=dream_naive,
            is_daytime=True,
            fallback=False,
        )

    bounds = get_night_bounds(dream_utc, lat, lon)
    if bounds is None:
        night_start, night_end = _fallback_night_bounds(dream_naive)
        fallback = True
    else:
        night_start, night_end = bounds
        fallback = False

    night_span = (night_end - night_start).total_seconds()
    if night_span <= 0:
        night_start, night_end = _fallback_night_bounds(dream_naive)
        night_span = (night_end - night_start).total_seconds()
        fallback = True

    dream_offset = (dream_naive - night_start).total_seconds()
    yama_number = int(dream_offset // (night_span / _YAMAS_PER_NIGHT)) + 1
    # Clamp: a dream a hair before sunrise can land at index 9 through
    # rounding; the 8th Yama owns everything up to sunrise.
    yama_number = max(1, min(_YAMAS_PER_NIGHT, yama_number))

    yama_duration = night_span / _YAMAS_PER_NIGHT
    yama_start = night_start + timedelta(seconds=(yama_number - 1) * yama_duration)
    yama_end = night_start + timedelta(seconds=yama_number * yama_duration)

    return YamaInfo(
        yama_number=yama_number,
        yama_name=YAMA_NAMES[yama_number - 1],
        night_start=night_start,
        night_end=night_end,
        yama_start=yama_start,
        yama_end=yama_end,
        is_daytime=False,
        fallback=fallback,
    )
