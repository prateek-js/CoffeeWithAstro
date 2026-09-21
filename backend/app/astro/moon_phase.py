"""
Lunar phase calculations.

Computes the current Moon phase (name, illumination, age, Paksha, sign,
Nakshatra) and forward phase-crossing timestamps for the four primary lunar
phases (New Moon, First Quarter, Full Moon, Last Quarter), independent of
any Kundli — geocentric Sun/Moon sidereal longitudes only.
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Dict, List

import swisseph as swe

from app.astro.ephemeris import get_planet_positions

_SIDEREAL_FLAGS = swe.FLG_SIDEREAL | swe.FLG_SWIEPH | swe.FLG_SPEED

# 8 phase buckets of 45°, offset by 22.5° so each bucket is centered on its
# canonical angle (e.g. New Moon centered on 0°, spanning [-22.5°, 22.5°)).
PHASE_NAMES: List[str] = [
    "New Moon",
    "Waxing Crescent",
    "First Quarter",
    "Waxing Gibbous",
    "Full Moon",
    "Waning Gibbous",
    "Last Quarter",
    "Waning Crescent",
]

# Ritual pairings for the four primary phases surfaced in the upcoming-phases
# timeline.
RITUAL_NOTES: Dict[str, str] = {
    "New Moon": "Gentle Reflection Brew — a soft pour-over for quiet intention-setting.",
    "First Quarter": "Momentum Macchiato — a quick double shot to power decisive action.",
    "Full Moon": "Radiant Release Latte — a full-bodied blend for release and celebration.",
    "Last Quarter": "Slow Wind-Down Decaf — a mellow cup for letting go and resting.",
}

_PRIMARY_TARGETS: List[float] = [0.0, 90.0, 180.0, 270.0]

_SEARCH_STEP_DAYS = 0.25
_SEARCH_CAP_DAYS = 45.0
_BISECTION_TOLERANCE_DAYS = 1.0 / (24 * 60)  # ~1 minute
# Moon-Sun relative motion is ~12.19 deg/day, so ~1 minute of time corresponds
# to ~0.0085 degrees of phase angle. Treat jd_start itself as the crossing if
# already within this tolerance, so callers landing exactly on a phase instant
# (e.g. age_days at the New Moon itself) don't get shifted a full cycle away.
_ROOT_EPSILON_DEG = 0.01


def _sun_moon_longitudes(jd: float) -> tuple[float, float]:
    """Sidereal Sun and Moon longitudes (Lahiri ayanamsa) at ``jd``."""
    swe.set_sid_mode(swe.SIDM_LAHIRI)
    sun_data, _retflag = swe.calc_ut(jd, swe.SUN, _SIDEREAL_FLAGS)
    moon_data, _retflag = swe.calc_ut(jd, swe.MOON, _SIDEREAL_FLAGS)
    return sun_data[0] % 360.0, moon_data[0] % 360.0


def _phase_diff_deg(jd: float) -> float:
    """Moon-minus-Sun sidereal longitude difference in [0, 360)."""
    sun_lon, moon_lon = _sun_moon_longitudes(jd)
    return (moon_lon - sun_lon) % 360.0


def _phase_name_for_diff(diff: float) -> str:
    """Bucket a phase-angle difference into one of the 8 named phases."""
    bucket = int(((diff + 22.5) % 360.0) / 45.0)
    return PHASE_NAMES[bucket]


def _wrap180(angle: float) -> float:
    """Wrap an angle (degrees) into (-180, 180]."""
    return ((angle + 180.0) % 360.0) - 180.0


def jd_to_datetime(jd: float) -> datetime:
    """Convert a Julian Day Number (UT) to a timezone-aware UTC datetime."""
    year, month, day, hour = swe.revjul(jd)
    whole_hour = int(hour)
    minute_float = (hour - whole_hour) * 60.0
    minute = int(minute_float)
    second = round((minute_float - minute) * 60.0)
    if second == 60:
        second = 0
        minute += 1
    if minute == 60:
        minute = 0
        whole_hour += 1
    return datetime(year, month, day, whole_hour, minute, second, tzinfo=timezone.utc)


def _find_phase_crossing(jd_start: float, target_deg: float, direction: int) -> float:
    """
    Locate the Julian Day, searching from ``jd_start`` in ``direction``
    (+1 forward, -1 backward), at which the Sun-Moon phase angle equals
    ``target_deg``.

    If ``jd_start`` is already within ``_ROOT_EPSILON_DEG`` of the target,
    it is returned as-is rather than stepping past it to the next/previous
    cycle.

    Otherwise steps in 0.25-day increments up to a 45-day cap looking for a
    genuine sign change of ``f(jd) = wrap((diff(jd) - target_deg))``, then
    bisects to ~1-minute precision. A magnitude guard
    (``abs(f_hi - f_lo) < 180``) distinguishes a real root crossing from the
    ``wrap180`` discontinuity that occurs when the phase angle passes the
    *antipodal* target (``target_deg + 180``), which would otherwise look
    like a false sign change to a naive scan.
    """
    def f(jd: float) -> float:
        return _wrap180(_phase_diff_deg(jd) - target_deg)

    step = _SEARCH_STEP_DAYS * direction
    max_steps = int(_SEARCH_CAP_DAYS / _SEARCH_STEP_DAYS)

    jd_lo = jd_start
    f_lo = f(jd_lo)

    if abs(f_lo) < _ROOT_EPSILON_DEG:
        return jd_lo

    jd_hi = jd_lo
    f_hi = f_lo

    for _ in range(max_steps):
        jd_hi = jd_lo + step
        f_hi = f(jd_hi)
        is_sign_change = (f_lo <= 0.0 and f_hi >= 0.0) or (f_lo >= 0.0 and f_hi <= 0.0)
        if is_sign_change and abs(f_hi - f_lo) < 180.0:
            break
        jd_lo, f_lo = jd_hi, f_hi
    else:
        raise ValueError(
            f"No phase crossing for target_deg={target_deg} found within "
            f"{_SEARCH_CAP_DAYS} days of jd={jd_start} (direction={direction})"
        )

    while abs(jd_hi - jd_lo) > _BISECTION_TOLERANCE_DAYS:
        jd_mid = (jd_lo + jd_hi) / 2.0
        f_mid = f(jd_mid)
        if (f_lo <= 0.0 and f_mid >= 0.0) or (f_lo >= 0.0 and f_mid <= 0.0):
            jd_hi, f_hi = jd_mid, f_mid
        else:
            jd_lo, f_lo = jd_mid, f_mid

    return (jd_lo + jd_hi) / 2.0


def get_current_moon_phase(jd: float) -> Dict[str, object]:
    """
    Compute the current Moon phase name, illumination %, age in days,
    Paksha, sign, Nakshatra, and Nakshatra pada at ``jd``.
    """
    diff = _phase_diff_deg(jd)
    phase_name = _phase_name_for_diff(diff)
    paksha = "Shukla" if diff < 180.0 else "Krishna"

    illum_attrs = swe.pheno_ut(jd, swe.MOON, swe.FLG_SWIEPH)
    illumination_percent = round(illum_attrs[1] * 100.0, 1)

    jd_last_new_moon = _find_phase_crossing(jd, 0.0, -1)
    age_days = jd - jd_last_new_moon

    planets = get_planet_positions(jd, swe.SIDM_LAHIRI)
    moon = next(p for p in planets if p.name == "Moon")

    return {
        "phase_name": phase_name,
        "illumination_percent": illumination_percent,
        "age_days": round(age_days, 2),
        "paksha": paksha,
        "sign": moon.sign_name,
        "nakshatra": moon.nakshatra_name,
        "nakshatra_pada": moon.pada,
    }


def get_upcoming_moon_phases(jd_start: float) -> List[Dict[str, object]]:
    """
    Compute the next occurrence of each of the four primary phases (New
    Moon, First Quarter, Full Moon, Last Quarter) after ``jd_start``,
    sorted by timestamp ascending.
    """
    results: List[Dict[str, object]] = []
    for target_deg in _PRIMARY_TARGETS:
        jd_hit = _find_phase_crossing(jd_start, target_deg, 1)
        phase_name = _phase_name_for_diff(target_deg)
        planets = get_planet_positions(jd_hit, swe.SIDM_LAHIRI)
        moon = next(p for p in planets if p.name == "Moon")
        results.append({
            "phase_name": phase_name,
            "exact_timestamp": jd_to_datetime(jd_hit),
            "sign": moon.sign_name,
            "ritual_note": RITUAL_NOTES[phase_name],
        })

    results.sort(key=lambda r: r["exact_timestamp"])
    return results
