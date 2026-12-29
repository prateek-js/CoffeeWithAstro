"""Reject civil birth times that do not identify one real local instant."""
from __future__ import annotations

from datetime import date, datetime, time, timezone
import re
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


_TIME_TEXT = re.compile(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]")


class CivilBirthTimeValidationError(ValueError):
    """A location-safe, field-coded civil-time validation failure."""

    def __init__(self, field: str, code: str) -> None:
        self.field = field
        self.code = code
        super().__init__(f"{field}: {code}")


def _resolve_timezone(lat: float, lng: float) -> str | None:
    """Resolve a zone name; no zone retains the chart engine's LMT fallback."""
    from timezonefinder import TimezoneFinder

    try:
        with TimezoneFinder() as finder:
            return finder.timezone_at(lat=lat, lng=lng)
    except Exception:
        raise CivilBirthTimeValidationError(
            "time_of_birth", "timezone_unavailable"
        ) from None


def validate_civil_birth_time(
    birth_date: date, time_text: str, latitude: float, longitude: float
) -> None:
    """Validate that a civil time exists exactly once at its coordinates."""
    if birth_date < date(1800, 1, 1):
        raise CivilBirthTimeValidationError("date_of_birth", "date_outside_engine_range")
    if not isinstance(time_text, str) or not _TIME_TEXT.fullmatch(time_text):
        raise CivilBirthTimeValidationError("time_of_birth", "invalid_time_of_birth")

    zone_name = _resolve_timezone(latitude, longitude)
    if zone_name is None:
        return
    try:
        zone = ZoneInfo(zone_name)
    except (ZoneInfoNotFoundError, ValueError) as exc:
        raise CivilBirthTimeValidationError(
            "time_of_birth", "timezone_unavailable"
        ) from exc

    hour, minute = (int(part) for part in time_text.split(":"))
    naive = datetime.combine(birth_date, time(hour, minute))
    utc_instants = []
    for fold in (0, 1):
        local = naive.replace(tzinfo=zone, fold=fold)
        utc_instant = local.astimezone(timezone.utc)
        if utc_instant.astimezone(zone).replace(tzinfo=None) != naive:
            raise CivilBirthTimeValidationError(
                "time_of_birth", "nonexistent_civil_time"
            )
        utc_instants.append(utc_instant)
    if utc_instants[0] != utc_instants[1]:
        raise CivilBirthTimeValidationError("time_of_birth", "ambiguous_civil_time")
