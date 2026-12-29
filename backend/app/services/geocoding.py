"""
Geocoding service using OpenStreetMap Nominatim.

Nominatim is a free geocoding API that converts a place name to geographic
coordinates (latitude/longitude). It requires a User-Agent header per the
Nominatim Usage Policy: https://operations.osmfoundation.org/policies/nominatim/
"""
from __future__ import annotations

import math

import httpx

# Nominatim Usage Policy requires a descriptive User-Agent.
_NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
_USER_AGENT = "CoffeeWithAstro/1.0"


class GeocodingProviderError(Exception):
    """A safe retryable provider failure without query or response details."""

    def __init__(self):
        super().__init__("Geocoding provider is temporarily unavailable.")


async def _nominatim_search(query: str, limit: int) -> list[dict]:
    """Call the one existing Nominatim endpoint with bounded caller options."""
    params = {
        "q": query,
        "format": "json",
        "limit": limit,
    }
    headers = {"User-Agent": _USER_AGENT}
    async with httpx.AsyncClient(timeout=10.0) as client:
        response = await client.get(_NOMINATIM_URL, params=params, headers=headers)
        response.raise_for_status()
        results = response.json()
    if not isinstance(results, list):
        raise ValueError("Nominatim returned an invalid search response shape.")
    return results


async def geocode_place(place: str) -> tuple[float, float, str]:
    """
    Resolve a place name to geographic coordinates using Nominatim.

    Args:
        place: A human-readable place string (e.g. "Allahabad, India").

    Returns:
        Tuple of (latitude, longitude, display_name) where lat and lon are
        floating-point degrees.

    Raises:
        ValueError: If Nominatim returns no results or unusable coordinates.
        GeocodingProviderError: On network errors or non-2xx responses.
    """
    try:
        results = await _nominatim_search(place, 1)
    except httpx.HTTPError:
        raise GeocodingProviderError() from None
    if not results:
        raise ValueError("No geocoding results found for place.")

    first = results[0]
    try:
        lat_value = first["lat"]
        lon_value = first["lon"]
        if isinstance(lat_value, bool) or isinstance(lon_value, bool):
            raise ValueError
        lat = float(lat_value)
        lon = float(lon_value)
        if not (
            math.isfinite(lat)
            and math.isfinite(lon)
            and -90.0 <= lat <= 90.0
            and -180.0 <= lon <= 180.0
        ):
            raise ValueError
    except (KeyError, TypeError, ValueError, OverflowError):
        raise ValueError("Geocoding provider returned invalid coordinates.") from None
    display_name = first.get("display_name", place)

    return lat, lon, display_name
