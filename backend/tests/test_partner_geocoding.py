"""Partner birth geocoding uses the shared bounded provider/cache gate."""
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
from sqlalchemy.exc import SQLAlchemyError

from app.services.local_sky_places import PlaceProviderUnavailable
from app.services.local_sky_public import PublicSkyBusy, PublicSkyStorageUnavailable


def _candidate(lat, lng):
    return SimpleNamespace(lat=lat, lng=lng)


@pytest.mark.asyncio
async def test_geocode_birth_place_uses_shared_gate_without_direct_provider_call():
    from app.services.partner_geocoding import geocode_birth_place

    db = object()
    place = "Private birth-place marker 47"
    search = AsyncMock(return_value=SimpleNamespace(candidates=[_candidate(12.5, 77.25)]))
    with (
        patch("app.services.partner_geocoding.search_public_places", new=search),
        patch("app.services.geocoding._nominatim_search", new_callable=AsyncMock) as direct,
    ):
        result = await geocode_birth_place(db, place)

    assert result == (12.5, 77.25)
    search.assert_awaited_once_with(db, place)
    direct.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "invalid",
    [
        _candidate(float("nan"), 77.25),
        _candidate(12.5, float("inf")),
        _candidate(float("-inf"), 77.25),
        _candidate(True, 77.25),
        _candidate(12.5, False),
        _candidate(90.0001, 77.25),
        _candidate(12.5, 180.0001),
        _candidate(None, 77.25),
        _candidate("not-a-coordinate", 77.25),
    ],
)
async def test_geocode_birth_place_selects_first_valid_bounded_candidate(invalid):
    from app.services.partner_geocoding import geocode_birth_place

    response = SimpleNamespace(candidates=[invalid, _candidate(-33.875, 151.25)])
    with patch(
        "app.services.partner_geocoding.search_public_places",
        new=AsyncMock(return_value=response),
    ):
        result = await geocode_birth_place(object(), "private place")

    assert result == (-33.875, 151.25)


@pytest.mark.asyncio
@pytest.mark.parametrize("candidates", [[], [_candidate(float("nan"), 999.0)]])
async def test_geocode_birth_place_has_safe_typed_no_result_error(candidates):
    from app.services.partner_geocoding import BirthPlaceNotFound, geocode_birth_place

    place = "No-result private marker Ω-7821"
    with patch(
        "app.services.partner_geocoding.search_public_places",
        new=AsyncMock(return_value=SimpleNamespace(candidates=candidates)),
    ):
        with pytest.raises(BirthPlaceNotFound) as exc_info:
            await geocode_birth_place(object(), place)

    assert place not in str(exc_info.value)
    assert "999.0" not in str(exc_info.value)
    assert "nan" not in str(exc_info.value).lower()


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "error",
    [
        PlaceProviderUnavailable(),
        PublicSkyBusy(2),
        PublicSkyStorageUnavailable(),
        SQLAlchemyError("SELECT private-coordinate-marker-991 FROM private table"),
        OSError("database-host private-place-marker-882"),
        RuntimeError("provider body private-provider-marker-663"),
    ],
)
async def test_geocode_birth_place_wraps_retryable_failures_without_raw_details(error):
    from app.services.partner_geocoding import (
        BirthPlaceProviderUnavailable,
        geocode_birth_place,
    )

    place = "Retryable private place marker 51"
    with patch(
        "app.services.partner_geocoding.search_public_places",
        new=AsyncMock(side_effect=error),
    ):
        with pytest.raises(BirthPlaceProviderUnavailable) as exc_info:
            await geocode_birth_place(object(), place)

    rendered = str(exc_info.value)
    for marker in (
        place,
        "private-coordinate-marker-991",
        "private-place-marker-882",
        "private-provider-marker-663",
        "SELECT",
    ):
        assert marker not in rendered
