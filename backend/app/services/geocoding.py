"""
Geocoding service using OpenStreetMap Nominatim.

Nominatim is a free geocoding API that converts a place name to geographic
coordinates (latitude/longitude). It requires a User-Agent header per the
Nominatim Usage Policy: https://operations.osmfoundation.org/policies/nominatim/
"""
from __future__ import annotations

import httpx

# Nominatim Usage Policy requires a descriptive User-Agent.
_NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
_USER_AGENT = "CoffeeWithAstro/1.0"


async def geocode_place(place: str) -> tuple[float, float, str]:
    """
    Resolve a place name to geographic coordinates using Nominatim.

    Args:
        place: A human-readable place string (e.g. "Allahabad, India").

    Returns:
        Tuple of (latitude, longitude, display_name) where lat and lon are
        floating-point degrees.

    Raises:
        ValueError: If Nominatim returns no results for the place string.
        httpx.HTTPError: On network errors or non-2xx responses.
    """
    params = {
        "q": place,
        "format": "json",
        "limit": 1,
    }
    headers = {
        "User-Agent": _USER_AGENT,
    }

    async with httpx.AsyncClient(timeout=10.0) as client:
        response = await client.get(_NOMINATIM_URL, params=params, headers=headers)
        response.raise_for_status()
        results = response.json()

    if not results:
        raise ValueError(f"No geocoding results found for place: {place!r}")

    first = results[0]
    lat = float(first["lat"])
    lon = float(first["lon"])
    display_name = first.get("display_name", place)

    return lat, lon, display_name
