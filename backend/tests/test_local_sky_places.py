"""Offline tests for bounded public place-search orchestration."""
from __future__ import annotations

import logging
from types import SimpleNamespace
from unittest.mock import AsyncMock

import httpx
import pytest
from pydantic import ValidationError

from app.schemas.local_sky import SkyPlaceCandidate, SkyPlaceSearchResponse
from app.services.local_sky_places import PlaceProviderUnavailable, search_public_places
from app.services.local_sky_public import PublicSkyBusy


def _provider_row(**overrides):
    row = {
        "display_name": "Bengaluru, Karnataka, India",
        "lat": "12.9716",
        "lon": "77.5946",
        "class": "place",
        "type": "city",
        "addresstype": "city",
    }
    row.update(overrides)
    return row


@pytest.fixture
def seams(monkeypatch):
    import app.services.local_sky_places as service

    mocks = SimpleNamespace(
        read=AsyncMock(return_value=None),
        reserve=AsyncMock(return_value=0),
        provider=AsyncMock(return_value=[_provider_row()]),
        write=AsyncMock(),
        sleep=AsyncMock(),
    )
    monkeypatch.setattr(service, "read_place_cache", mocks.read)
    monkeypatch.setattr(service, "reserve_place_provider_slot", mocks.reserve)
    monkeypatch.setattr(service, "_nominatim_search", mocks.provider)
    monkeypatch.setattr(service, "write_place_cache", mocks.write)
    monkeypatch.setattr(service.asyncio, "sleep", mocks.sleep)
    return mocks


@pytest.mark.asyncio
async def test_miss_normalizes_reserves_fetches_validates_and_caches_once(seams):
    result = await search_public_places(object(), "  BEngaluru,   KA  ")
    assert isinstance(result, SkyPlaceSearchResponse)
    assert result.candidates[0].lat == pytest.approx(12.9716)
    assert result.candidates[0].lng == pytest.approx(77.5946)
    assert result.candidates[0].place_kind == "locality"
    assert seams.read.await_args.args[1] == "bengaluru, ka"
    seams.reserve.assert_awaited_once()
    seams.provider.assert_awaited_once_with("bengaluru, ka", 5)
    seams.write.assert_awaited_once()
    assert seams.write.await_args.args[1:] == (
        "bengaluru, ka",
        result.model_dump()["candidates"],
    )


@pytest.mark.asyncio
async def test_cache_hit_neither_reserves_nor_calls_provider(seams):
    cached = [
        {
            "label": "Cached place",
            "lat": 1.25,
            "lng": 2.5,
            "place_kind": "other",
        }
    ]
    seams.read.return_value = cached
    result = await search_public_places(object(), "valid place")
    assert result.model_dump()["candidates"] == cached
    seams.reserve.assert_not_awaited()
    seams.provider.assert_not_awaited()
    seams.write.assert_not_awaited()


@pytest.mark.asyncio
async def test_invalid_cached_candidate_is_a_miss_not_a_cache_response(seams):
    seams.read.return_value = [
        {"label": " ", "lat": 1, "lng": 2, "place_kind": "other"}
    ]
    result = await search_public_places(object(), "valid place")
    assert result.candidates[0].label == "Bengaluru, Karnataka, India"
    seams.provider.assert_awaited_once()


@pytest.mark.asyncio
async def test_at_most_five_candidates_even_if_adapter_returns_more(seams):
    seams.provider.return_value = [
        _provider_row(display_name=f"Place {index}") for index in range(9)
    ]
    result = await search_public_places(object(), "many places")
    assert len(result.candidates) == 5


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "row,expected",
    [
        (_provider_row(), "locality"),
        (_provider_row(type="county", addresstype="county"), "administrative-area"),
        (
            _provider_row(**{"class": "boundary", "type": "administrative"}),
            "administrative-area",
        ),
        (_provider_row(type="country", addresstype="country"), "administrative-area"),
        (_provider_row(**{"class": "natural", "type": "peak"}), "other"),
        (_provider_row(type="unknown-kind"), "other"),
    ],
)
async def test_place_kind_classification(seams, row, expected):
    seams.provider.return_value = [row]
    result = await search_public_places(object(), " classified place ")
    assert result.candidates[0].place_kind == expected


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "override",
    [
        {"display_name": "   "},
        {"display_name": "x" * 301},
        {"display_name": None},
        {"lat": True},
        {"lon": False},
        {"lat": "NaN"},
        {"lon": "Infinity"},
        {"lat": "90.0001"},
        {"lon": "-180.0001"},
        {"lat": None},
    ],
)
async def test_invalid_provider_rows_are_rejected_without_secrets_in_logs(
    seams, override, caplog
):
    caplog.set_level(logging.DEBUG)
    seams.provider.return_value = [_provider_row(**override)]
    result = await search_public_places(object(), "private place query")
    assert result.candidates == []
    rendered = caplog.text
    assert "private place query" not in rendered
    assert "12.9716" not in rendered
    assert "77.5946" not in rendered


@pytest.mark.asyncio
async def test_label_is_trimmed_and_bounded_at_300(seams):
    seams.provider.return_value = [
        _provider_row(display_name="  " + "x" * 300 + "  ")
    ]
    result = await search_public_places(object(), "long place")
    assert len(result.candidates[0].label) == 300


@pytest.mark.asyncio
async def test_no_result_is_empty_response_and_is_cached(seams):
    seams.provider.return_value = []
    result = await search_public_places(object(), "nowhere real")
    assert result.candidates == []
    seams.write.assert_awaited_once()
    assert seams.write.await_args.args[1:] == ("nowhere real", [])


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "error",
    [
        httpx.TimeoutException("provider detail"),
        httpx.HTTPError("provider detail"),
        ValueError("invalid json"),
        TypeError("wrong payload"),
    ],
)
async def test_provider_failure_is_distinct_from_no_results(seams, error):
    seams.provider.side_effect = error
    with pytest.raises(PlaceProviderUnavailable) as exc_info:
        await search_public_places(object(), "private place query")
    assert "private place query" not in str(exc_info.value)
    assert "provider detail" not in str(exc_info.value)
    seams.write.assert_not_awaited()


@pytest.mark.asyncio
async def test_wait_is_applied_before_one_provider_call(seams):
    seams.reserve.return_value = 2
    await search_public_places(object(), "valid place")
    seams.sleep.assert_awaited_once_with(2)
    assert seams.provider.await_count == 1


@pytest.mark.asyncio
async def test_provider_gate_busy_never_calls_provider(seams):
    seams.reserve.side_effect = PublicSkyBusy(2)
    with pytest.raises(PublicSkyBusy):
        await search_public_places(object(), "valid place")
    seams.provider.assert_not_awaited()
    seams.write.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize("query", ["", "x", "x" * 121])
async def test_invalid_query_rejects_before_storage_or_provider(seams, query):
    with pytest.raises(ValueError):
        await search_public_places(object(), query)
    seams.read.assert_not_awaited()
    seams.provider.assert_not_awaited()


def test_schemas_reject_boolean_nonfinite_and_extra_cached_fields():
    with pytest.raises(ValidationError):
        SkyPlaceCandidate(label="Place", lat=True, lng=2.0, place_kind="locality")
    with pytest.raises(ValidationError):
        SkyPlaceCandidate(
            label="Place", lat=1.0, lng=float("nan"), place_kind="locality"
        )
    with pytest.raises(ValidationError):
        SkyPlaceSearchResponse.model_validate(
            {
                "candidates": [
                    {
                        "label": "Place",
                        "lat": 1.0,
                        "lng": 2.0,
                        "place_kind": "locality",
                        "unexpected": "provider payload",
                    }
                ]
            }
        )
