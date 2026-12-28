"""Observer-local physical-sky positions using Swiss Ephemeris.

This module is intentionally independent of the project's sidereal chart
helpers. It returns geometric horizontal coordinates for physical bodies only.
"""
from __future__ import annotations

import math
import threading
from dataclasses import dataclass
from datetime import datetime, timezone
from numbers import Real

import swisseph as swe

_BODIES = (
    ("Sun", swe.SUN),
    ("Moon", swe.MOON),
    ("Mercury", swe.MERCURY),
    ("Venus", swe.VENUS),
    ("Mars", swe.MARS),
    ("Jupiter", swe.JUPITER),
    ("Saturn", swe.SATURN),
)
_CALC_FLAGS = swe.FLG_SWIEPH | swe.FLG_EQUATORIAL | swe.FLG_TOPOCTR
_TOPOCTR_LOCK = threading.Lock()


@dataclass(frozen=True)
class HorizontalBody:
    """Geometric horizontal position of one physical body."""

    body: str
    true_altitude_deg: float
    azimuth_deg: float
    above_horizon: bool


def _normalized_utc(timestamp: datetime) -> datetime:
    if not isinstance(timestamp, datetime):
        raise TypeError("timestamp must be a datetime")
    if timestamp.tzinfo is None or timestamp.utcoffset() is None:
        raise ValueError("timestamp must include an explicit UTC offset")
    normalized = timestamp.astimezone(timezone.utc)
    if not 2000 <= normalized.year <= 2100:
        raise ValueError("timestamp must normalize to a UTC year from 2000 through 2100")
    return normalized


def _validated_observer_coordinate(
    value: float, name: str, minimum: float, maximum: float
) -> float:
    if isinstance(value, bool) or not isinstance(value, Real):
        raise TypeError(f"{name} must be a real number")
    coordinate = float(value)
    if not math.isfinite(coordinate):
        raise ValueError(f"{name} must be finite")
    if not minimum <= coordinate <= maximum:
        raise ValueError(f"{name} must be between {minimum} and {maximum}")
    return coordinate


def _julian_day(timestamp: datetime) -> float:
    fractional_hour = (
        timestamp.hour
        + timestamp.minute / 60.0
        + timestamp.second / 3600.0
        + timestamp.microsecond / 3_600_000_000.0
    )
    return swe.julday(
        timestamp.year, timestamp.month, timestamp.day, fractional_hour
    )


def swiss_azimuth_to_compass(raw: float) -> float:
    """Convert Swiss south-zero/west-positive azimuth to north/clockwise."""
    compass = (180.0 + raw) % 360.0
    return 0.0 if compass == 0.0 else compass


def _equatorial_to_horizontal(
    jd_ut: float,
    geopos: tuple[float, float, float],
    equatorial_coordinates: tuple[float, ...],
) -> tuple[float, float]:
    horizontal = swe.azalt(
        jd_ut,
        swe.EQU2HOR,
        geopos,
        0.0,
        0.0,
        equatorial_coordinates[:3],
    )
    true_altitude = float(horizontal[1])
    return true_altitude, swiss_azimuth_to_compass(horizontal[0])


def compute_overhead(
    timestamp: datetime, latitude: float, longitude: float
) -> list[HorizontalBody]:
    """Return seven sea-level topocentric physical-sky positions.

    Swiss ``set_topo`` is process-global. The lock deliberately encloses every
    topocentric calculation and its subsequent horizontal conversion so another
    request cannot switch observers part-way through this sequence.
    """
    normalized = _normalized_utc(timestamp)
    observer_latitude = _validated_observer_coordinate(
        latitude, "latitude", -90.0, 90.0
    )
    observer_longitude = _validated_observer_coordinate(
        longitude, "longitude", -180.0, 180.0
    )
    jd_ut = _julian_day(normalized)
    geopos = (observer_longitude, observer_latitude, 0.0)

    results: list[HorizontalBody] = []
    with _TOPOCTR_LOCK:
        swe.set_topo(observer_longitude, observer_latitude, 0.0)
        for body_name, body_id in _BODIES:
            equatorial, _ = swe.calc_ut(jd_ut, body_id, _CALC_FLAGS)
            altitude, compass = _equatorial_to_horizontal(
                jd_ut, geopos, equatorial
            )
            results.append(
                HorizontalBody(
                    body=body_name,
                    true_altitude_deg=altitude,
                    azimuth_deg=compass,
                    above_horizon=altitude > 0.0,
                )
            )
    return results
