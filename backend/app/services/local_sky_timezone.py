"""Safely resolve an observer's IANA timezone without affecting UTC geometry."""
from __future__ import annotations

import logging
from typing import Any
from zoneinfo import ZoneInfo

logger = logging.getLogger(__name__)
_timezonefinder_instance: Any | None = None


def resolve_timezone(latitude: float, longitude: float) -> str | None:
    """Return a validated IANA zone, or ``None`` for any resolution failure.

    Only the exception class is logged. Location, coordinates and arbitrary
    resolver messages must not enter application logs.
    """
    global _timezonefinder_instance
    try:
        if _timezonefinder_instance is None:
            from timezonefinder import TimezoneFinder

            _timezonefinder_instance = TimezoneFinder()
        zone_name = _timezonefinder_instance.timezone_at(
            lat=latitude, lng=longitude
        )
        if zone_name is None:
            return None
        ZoneInfo(zone_name)
        return zone_name
    except Exception as exc:
        logger.warning(
            "Local-sky timezone resolution failed (%s)", type(exc).__name__
        )
        return None
