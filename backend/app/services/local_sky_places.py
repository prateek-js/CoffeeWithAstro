"""Bounded public place search using the shared cache and provider gate."""
from __future__ import annotations

import asyncio
import math

import httpx
from pydantic import ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from app.schemas.local_sky import SkyPlaceCandidate, SkyPlaceSearchResponse
from app.services.geocoding import _nominatim_search
from app.services.local_sky_public import (
    PublicSkyBusy,
    normalize_place_query,
    read_place_cache,
    reserve_place_provider_slot,
    write_place_cache,
)

NOMINATIM_SEARCH_LIMIT = 5
NOMINATIM_PROVIDER_WAIT_LIMIT = 2

_LOCALITY_TYPES = {
    "city",
    "town",
    "village",
    "hamlet",
    "suburb",
    "neighbourhood",
    "quarter",
    "borough",
    "isolated_dwelling",
}
_ADMINISTRATIVE_TYPES = {
    "country",
    "state",
    "province",
    "region",
    "district",
    "county",
    "municipality",
    "administrative",
}


class PlaceProviderUnavailable(Exception):
    def __init__(self):
        super().__init__("Place provider is temporarily unavailable.")


def _classify_place(row: dict) -> str:
    provider_class = row.get("class")
    provider_type = row.get("type")
    address_type = row.get("addresstype")
    if (
        (provider_class == "boundary" and provider_type == "administrative")
        or provider_type in _ADMINISTRATIVE_TYPES
        or address_type in _ADMINISTRATIVE_TYPES
    ):
        return "administrative-area"
    if provider_class == "place" and provider_type in _LOCALITY_TYPES:
        return "locality"
    return "other"


def _candidate(row: object) -> SkyPlaceCandidate | None:
    if not isinstance(row, dict):
        return None
    lat_value, lng_value = row.get("lat"), row.get("lon")
    if isinstance(lat_value, bool) or isinstance(lng_value, bool):
        return None
    try:
        lat, lng = float(lat_value), float(lng_value)
        if not math.isfinite(lat) or not math.isfinite(lng):
            return None
        return SkyPlaceCandidate(
            label=row.get("display_name"),
            lat=lat,
            lng=lng,
            place_kind=_classify_place(row),
        )
    except (TypeError, ValueError, ValidationError):
        return None


def _cached_response(cached: object) -> SkyPlaceSearchResponse | None:
    if cached is None:
        return None
    try:
        return SkyPlaceSearchResponse.model_validate({"candidates": cached})
    except (TypeError, ValueError, ValidationError):
        return None


async def search_public_places(
    db: AsyncSession, query: str
) -> SkyPlaceSearchResponse:
    """Read cache before reserving at most one bounded Nominatim lookup.

    Storage failures intentionally propagate before the provider seam: an
    uncached query can never bypass the shared PostgreSQL provider gate.
    """
    normalized = normalize_place_query(query)
    cached = _cached_response(await read_place_cache(db, normalized))
    if cached is not None:
        return cached

    wait_seconds = await reserve_place_provider_slot(db)
    if wait_seconds > NOMINATIM_PROVIDER_WAIT_LIMIT:
        raise PublicSkyBusy(NOMINATIM_PROVIDER_WAIT_LIMIT)
    if wait_seconds > 0:
        await asyncio.sleep(wait_seconds)
    try:
        rows = await _nominatim_search(normalized, NOMINATIM_SEARCH_LIMIT)
    except (httpx.HTTPError, ValueError, TypeError) as exc:
        raise PlaceProviderUnavailable() from None

    candidates = [
        candidate
        for row in rows[:NOMINATIM_SEARCH_LIMIT]
        if (candidate := _candidate(row)) is not None
    ]
    response = SkyPlaceSearchResponse(candidates=candidates)
    await write_place_cache(
        db,
        normalized,
        [candidate.model_dump() for candidate in response.candidates],
    )
    return response
