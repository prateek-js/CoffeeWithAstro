"""
Classical planetary hour ("Hora") sequence.

The Hora system divides each sunrise-to-sunrise day into 24 unequal hours:
12 "day horas" (sunrise → sunset, each 1/12 of daylight duration) and 12
"night horas" (sunset → next sunrise, each 1/12 of night duration). The
first hora of a given weekday is ruled by that weekday's own planetary
ruler; every subsequent hora cycles through the classical seven-planet
"Chaldean order" (Saturn, Jupiter, Mars, Sun, Venus, Mercury, Moon),
repeating indefinitely. Only the seven classical grahas participate in the
Hora sequence — Rahu, Ketu, Uranus, Neptune, and Pluto have no hora of
their own.

Sunrise/sunset for a given latitude/longitude are computed via
``swe.rise_trans`` (pyswisseph), so the sequence is anchored to the real
solar day at the supplied location rather than a fixed clock-hour scheme.
At circumpolar latitudes where the Sun does not rise or set (``rise_trans``
returns a non-zero result), the module falls back to 24 equal one-hour
slots anchored at UTC midnight — the same graceful-fallback philosophy
used for Placidus house cusps at polar latitudes elsewhere in this codebase.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import List, Optional

import swisseph as swe

# ---------------------------------------------------------------------------
# Classical Hora constants
# ---------------------------------------------------------------------------

# The seven classical grahas, in the fixed "Chaldean order" used to assign
# successive planetary hours (descending apparent orbital period).
HORA_CHALDEAN_ORDER: List[str] = [
    "Saturn",
    "Jupiter",
    "Mars",
    "Sun",
    "Venus",
    "Mercury",
    "Moon",
]

# Weekday ruler, keyed by Python's date.weekday() (Monday=0 ... Sunday=6).
# The first hora of each weekday is ruled by that weekday's own planet.
WEEKDAY_RULERS: dict[int, str] = {
    0: "Moon",     # Monday
    1: "Mars",     # Tuesday
    2: "Mercury",  # Wednesday
    3: "Jupiter",  # Thursday
    4: "Venus",    # Friday
    5: "Saturn",   # Saturday
    6: "Sun",      # Sunday
}

_HORAS_PER_PERIOD = 12  # day horas and night horas each divide their span into 12


@dataclass
class HoraInfo:
    """The hora (planetary hour) containing a given instant."""

    planet: str
    start: datetime
    end: datetime
    is_day: bool
    weekday_ruler: str
    fallback: bool = False


@dataclass
class HoraWindow:
    """A hora window ruled by a specific planet, used for "next auspicious hour"."""

    planet: str
    start: datetime
    end: datetime
    is_current: bool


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
    base = datetime(year, month, day, hour, minute, whole_second)
    return base + timedelta(microseconds=microsecond)


def _naive_utc_to_jd(dt: datetime) -> float:
    dt = _to_naive_utc(dt)
    hour_ut = dt.hour + dt.minute / 60.0 + (dt.second + dt.microsecond / 1_000_000) / 3600.0
    return swe.julday(dt.year, dt.month, dt.day, hour_ut)


def _sun_event(jd_start: float, lat: float, lon: float, rise: bool) -> Optional[float]:
    """
    Return the Julian Day (UT) of the next sunrise/sunset at/after ``jd_start``.

    Returns ``None`` if the event cannot be found (circumpolar Sun).
    """
    geopos = (lon, lat, 0.0)
    rsmi = swe.CALC_RISE if rise else swe.CALC_SET
    res, tret = swe.rise_trans(jd_start, swe.SUN, rsmi, geopos)
    if res != 0:
        return None
    return tret[0]


def _sun_events(jd_reference: float, lat: float, lon: float, n_events: int) -> Optional[List[tuple]]:
    """
    Build a chronological list of ``n_events`` alternating (jd, "rise"/"set")
    sunrise/sunset events, starting with a sunrise that is at or before
    ``jd_reference``.

    Returns ``None`` if the Sun is circumpolar at this latitude (caller
    should use the equal-hour fallback).
    """
    # Search from a day earlier to guarantee we capture the sunrise most
    # recently preceding jd_reference (sunrise recurs roughly every 24h).
    search_start = jd_reference - 1.0
    events: List[tuple] = []
    jd = search_start
    rise = True
    # Small safety margin: if the first found sunrise is still after
    # jd_reference (can happen near the search boundary), search further back.
    for _ in range(3):
        first = _sun_event(jd, lat, lon, rise=True)
        if first is None:
            return None
        if first <= jd_reference:
            jd = first
            break
        jd -= 1.0
    else:
        jd = first  # best effort

    for _ in range(n_events):
        event_jd = _sun_event(jd, lat, lon, rise=rise)
        if event_jd is None:
            return None
        events.append((event_jd, "rise" if rise else "set"))
        jd = event_jd
        rise = not rise

    return events


def _local_mean_solar_weekday(jd_ut: float, lon: float) -> int:
    """
    Return the Python ``date.weekday()`` index (Monday=0 ... Sunday=6) of the
    local mean solar calendar day at longitude ``lon`` for a UT Julian Day.

    The weekday that seeds the Hora sequence is the weekday *experienced at
    the location*, not the UTC calendar date of the sunrise instant. Local
    mean solar time differs from UT by ``lon / 15`` hours (east positive),
    so shifting the JD by ``lon / 360`` days before reading the calendar
    date gives the local date.
    """
    year, month, day, _ = swe.revjul(jd_ut + lon / 360.0)
    return datetime(year, month, day).weekday()


def _fallback_hora_slots(now: datetime, lon: float = 0.0) -> List[dict]:
    """
    Equal-hour fallback for circumpolar latitudes: 24 one-hour slots per
    UTC calendar day, first slot ruled by the weekday's own planet —
    using the local mean solar weekday at ``lon``, consistent with the
    sunrise-anchored path.
    """
    day_start = datetime(now.year, now.month, now.day)
    jd_day_start = _naive_utc_to_jd(day_start)
    weekday = _local_mean_solar_weekday(jd_day_start, lon)
    weekday_ruler = WEEKDAY_RULERS[weekday]
    start_index = HORA_CHALDEAN_ORDER.index(weekday_ruler)

    slots = []
    for h in range(24):
        start = day_start + timedelta(hours=h)
        end = start + timedelta(hours=1)
        planet = HORA_CHALDEAN_ORDER[(start_index + h) % 7]
        slots.append(
            {
                "planet": planet,
                "start": start,
                "end": end,
                "is_day": 6 <= h < 18,
                "weekday_ruler": weekday_ruler,
                "fallback": True,
            }
        )
    return slots


def _build_hora_slots(events: List[tuple], lon: float = 0.0) -> List[dict]:
    """
    Turn an alternating rise/set event list into a flat, chronologically
    ordered list of hora slot dicts, each carrying its assigned planet.
    """
    slots: List[dict] = []
    day_index = -1
    running_k = 0
    weekday_ruler = ""
    start_index = 0

    for i in range(len(events) - 1):
        jd_a, kind_a = events[i]
        jd_b, _kind_b = events[i + 1]
        is_day = kind_a == "rise"

        if is_day:
            day_index += 1
            running_k = 0
            # Seed from the weekday experienced at the location (local mean
            # solar date), not the UTC calendar date of the sunrise instant —
            # for longitudes east of UTC the sunrise instant can fall on the
            # previous UTC date while it is locally still "today".
            weekday = _local_mean_solar_weekday(jd_a, lon)
            weekday_ruler = WEEKDAY_RULERS[weekday]
            start_index = HORA_CHALDEAN_ORDER.index(weekday_ruler)

        duration = (jd_b - jd_a) / _HORAS_PER_PERIOD
        for h in range(_HORAS_PER_PERIOD):
            slot_start_jd = jd_a + h * duration
            slot_end_jd = jd_a + (h + 1) * duration
            planet = HORA_CHALDEAN_ORDER[(start_index + running_k) % 7]
            slots.append(
                {
                    "planet": planet,
                    "start": _jd_to_naive_utc(slot_start_jd),
                    "end": _jd_to_naive_utc(slot_end_jd),
                    "is_day": is_day,
                    "weekday_ruler": weekday_ruler,
                    "fallback": False,
                }
            )
            running_k += 1

    return slots


def get_current_hora(now: datetime, lat: float, lon: float) -> HoraInfo:
    """
    Return the Hora (planetary hour) containing ``now`` at the given location.

    Args:
        now: The instant to resolve (naive or timezone-aware; normalised to UTC).
        lat: Latitude in degrees (northern positive).
        lon: Longitude in degrees (eastern positive).

    Returns:
        HoraInfo with the ruling planet, the hora's start/end (naive UTC),
        whether it is a day or night hora, and the weekday's own ruler.
    """
    now_naive = _to_naive_utc(now)
    jd_now = _naive_utc_to_jd(now_naive)

    events = _sun_events(jd_now, lat, lon, n_events=4)
    if events is None:
        slots = _fallback_hora_slots(now_naive, lon=lon)
    else:
        slots = _build_hora_slots(events, lon=lon)

    for slot in slots:
        if slot["start"] <= now_naive < slot["end"]:
            return HoraInfo(
                planet=slot["planet"],
                start=slot["start"],
                end=slot["end"],
                is_day=slot["is_day"],
                weekday_ruler=slot["weekday_ruler"],
                fallback=slot["fallback"],
            )

    # Should not happen (slots span the full bracketing day), but fall back
    # to the closest slot rather than raising.
    closest = min(slots, key=lambda s: abs((s["start"] - now_naive).total_seconds()))
    return HoraInfo(
        planet=closest["planet"],
        start=closest["start"],
        end=closest["end"],
        is_day=closest["is_day"],
        weekday_ruler=closest["weekday_ruler"],
        fallback=closest["fallback"],
    )


def get_next_auspicious_window(
    planet: str,
    now: datetime,
    lat: float,
    lon: float,
    search_days: int = 8,
) -> HoraWindow:
    """
    Find the next Hora window ruled by ``planet`` at/after ``now``.

    If ``now`` already falls within a Hora ruled by ``planet``, that
    (currently active) window is returned with ``is_current=True``.

    Args:
        planet: One of the seven classical Hora rulers (see
                ``HORA_CHALDEAN_ORDER``). Rahu/Ketu are not valid inputs —
                callers must map shadow planets to a classical co-ruler
                before calling this function.
        now: The instant to search from.
        lat, lon: Location for sunrise/sunset computation.
        search_days: How many calendar days forward to search before giving up.

    Raises:
        ValueError: if ``planet`` is not one of the seven classical Hora rulers.
    """
    if planet not in HORA_CHALDEAN_ORDER:
        raise ValueError(
            f"{planet!r} has no Hora of its own; expected one of {HORA_CHALDEAN_ORDER}"
        )

    now_naive = _to_naive_utc(now)
    jd_now = _naive_utc_to_jd(now_naive)

    # 2 events per day (rise + set) plus a little headroom.
    n_events = search_days * 2 + 4
    events = _sun_events(jd_now, lat, lon, n_events=n_events)

    if events is None:
        # Circumpolar fallback: build enough equal-hour days to cover the search window.
        slots: List[dict] = []
        for day_offset in range(search_days + 1):
            slots.extend(
                _fallback_hora_slots(now_naive + timedelta(days=day_offset), lon=lon)
            )
    else:
        slots = _build_hora_slots(events, lon=lon)

    for slot in slots:
        if slot["end"] <= now_naive:
            continue
        if slot["planet"] != planet:
            continue
        is_current = slot["start"] <= now_naive < slot["end"]
        return HoraWindow(
            planet=planet,
            start=slot["start"],
            end=slot["end"],
            is_current=is_current,
        )

    # No match within the search window — extremely unlikely (at most 7
    # horas apart), but return a clearly-flagged empty window rather than
    # raising, so callers can decide how to degrade.
    raise ValueError(
        f"No Hora window for {planet!r} found within {search_days} days of {now_naive.isoformat()}"
    )
