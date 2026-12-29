"""Guarded, privacy-safe geocoding for partner birth submissions."""
from __future__ import annotations

import math

from sqlalchemy.ext.asyncio import AsyncSession

from app.services.local_sky_places import search_public_places


class BirthPlaceNotFound(ValueError):
    """The shared place search yielded no usable bounded coordinates."""

    def __init__(self):
        super().__init__("No coordinates could be resolved for the birth place.")


class BirthPlaceProviderUnavailable(Exception):
    """The shared provider reservation, cache, or lookup may be retried."""

    def __init__(self):
        super().__init__("Birth place provider is temporarily unavailable.")


def _bounded_coordinates(candidate) -> tuple[float, float] | None:
    try:
        lat_value = candidate.lat
        lng_value = candidate.lng
        if isinstance(lat_value, bool) or isinstance(lng_value, bool):
            return None
        lat = float(lat_value)
        lng = float(lng_value)
        if (
            math.isfinite(lat)
            and math.isfinite(lng)
            and -90.0 <= lat <= 90.0
            and -180.0 <= lng <= 180.0
        ):
            return lat, lng
    except (AttributeError, TypeError, ValueError, OverflowError):
        pass
    return None


async def geocode_birth_place(
    db: AsyncSession, place: str
) -> tuple[float, float]:
    """Return the first valid candidate from the shared reservation/cache gate."""
    try:
        result = await search_public_places(db, place)
    except ValueError:
        # The public query schema is narrower than the partner display-place
        # contract. An unusable query is deterministic, never a fake location.
        raise BirthPlaceNotFound() from None
    except Exception:
        # Search already classifies expected provider/storage failures. This
        # final boundary also prevents raw SQL/provider details from escaping.
        raise BirthPlaceProviderUnavailable() from None

    for candidate in result.candidates:
        coordinates = _bounded_coordinates(candidate)
        if coordinates is not None:
            return coordinates
    raise BirthPlaceNotFound()
