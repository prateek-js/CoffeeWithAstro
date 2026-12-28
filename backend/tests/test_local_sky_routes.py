"""Offline FastAPI wiring tests for anonymous public place search."""
from __future__ import annotations

import json
import logging
from types import SimpleNamespace
from unittest.mock import AsyncMock

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import SQLAlchemyError

from app.routers import local_sky as local_sky_route
from app.schemas.local_sky import SkyPlaceCandidate, SkyPlaceSearchResponse
from app.services import local_sky_places as place_service
from app.services import local_sky_public as public_service
from app.services.local_sky_places import PlaceProviderUnavailable
from app.services.local_sky_public import PublicSkyBusy, PublicSkyRateLimited


_QUERY_SECRET = "private-place-query-sentinel"
_COORDINATE_SECRETS = ("12.345678", "76.543210")
_IP_SECRET = "198.51.100.222"
_UPSTREAM_SECRET = "private-upstream-payload-sentinel"
_REAL_SEARCH = place_service.search_public_places


def _candidate(index: int = 0) -> SkyPlaceCandidate:
    return SkyPlaceCandidate(
        label=f"Bengaluru result {index}",
        lat=12.9716 + index,
        lng=77.5946 + index,
        place_kind="locality",
    )


def _response(count: int = 1) -> SkyPlaceSearchResponse:
    return SkyPlaceSearchResponse(candidates=[_candidate(i) for i in range(count)])


def _assert_scrubbed(response, log_text: str) -> None:
    exposed = response.text + log_text
    assert _QUERY_SECRET not in exposed
    assert _IP_SECRET not in exposed
    assert _UPSTREAM_SECRET not in exposed
    for coordinate in _COORDINATE_SECRETS:
        assert coordinate not in exposed


@pytest.fixture
def route_env(monkeypatch):
    from app.main import app

    db = object()
    search = AsyncMock(return_value=_response())
    quota = AsyncMock(return_value=None)
    monkeypatch.setattr(place_service, "search_public_places", search)
    monkeypatch.setattr(public_service, "consume_public_sky_quota", quota)

    async def fake_db():
        yield db

    app.dependency_overrides[local_sky_route._get_db_factory] = lambda: fake_db
    client = TestClient(app, raise_server_exceptions=False)
    try:
        yield SimpleNamespace(client=client, db=db, quota=quota, search=search)
    finally:
        client.close()
        app.dependency_overrides.pop(local_sky_route._get_db_factory, None)


def test_signed_out_post_returns_only_bounded_candidate_contract(route_env):
    response = route_env.client.post(
        "/sky/places/search", json={"query": "Bengaluru"}
    )
    assert response.status_code == 200
    assert response.json() == {
        "candidates": [
            {
                "label": "Bengaluru result 0",
                "lat": 12.9716,
                "lng": 77.5946,
                "place_kind": "locality",
            }
        ]
    }
    route_env.quota.assert_awaited_once()
    assert route_env.quota.await_args.args[0] is route_env.db
    assert route_env.quota.await_args.args[2] == "places"
    route_env.search.assert_awaited_once_with(route_env.db, "bengaluru")


def test_response_is_limited_to_five_candidates(route_env, monkeypatch):
    monkeypatch.setattr(place_service, "search_public_places", _REAL_SEARCH)
    monkeypatch.setattr(place_service, "read_place_cache", AsyncMock(return_value=None))
    monkeypatch.setattr(
        place_service, "reserve_place_provider_slot", AsyncMock(return_value=0)
    )
    provider = AsyncMock(
        return_value=[
            {
                "display_name": f"Karnataka result {index}",
                "lat": str(10 + index),
                "lon": str(70 + index),
                "class": "place",
                "type": "city",
                "addresstype": "city",
            }
            for index in range(9)
        ]
    )
    monkeypatch.setattr(place_service, "_nominatim_search", provider)
    write = AsyncMock()
    monkeypatch.setattr(place_service, "write_place_cache", write)
    response = route_env.client.post(
        "/sky/places/search", json={"query": "Karnataka"}
    )
    assert response.status_code == 200
    assert len(response.json()["candidates"]) == 5
    assert [candidate["label"] for candidate in response.json()["candidates"]] == [
        f"Karnataka result {index}" for index in range(5)
    ]
    assert all(
        set(candidate) == {"label", "lat", "lng", "place_kind"}
        for candidate in response.json()["candidates"]
    )
    provider.assert_awaited_once_with("karnataka", 5)
    assert len(write.await_args.args[2]) == 5


def test_no_results_is_a_successful_empty_candidate_list(route_env):
    route_env.search.return_value = SkyPlaceSearchResponse(candidates=[])
    response = route_env.client.post(
        "/sky/places/search", json={"query": "no matching place"}
    )
    assert response.status_code == 200
    assert response.json() == {"candidates": []}


def test_query_is_nfkc_whitespace_normalized_and_trimmed(route_env):
    response = route_env.client.post(
        "/sky/places/search", json={"query": "  ＢEngaluru,   KA  "}
    )
    assert response.status_code == 200
    route_env.search.assert_awaited_once_with(route_env.db, "bengaluru, ka")


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"query": ""},
        {"query": "   "},
        {"query": "a\u0085"},
        {"query": "ß" * 120},
        {"query": "\ud800ab"},
        {"query": "ab\udc00"},
        {"query": "x"},
        {"query": "x" * 121},
        {"query": 42},
        {"query": True},
        {"query": None},
        {"query": ["Bengaluru"]},
        {"query": "Bengaluru", "unexpected": "private-extra-field"},
        [],
        "Bengaluru",
    ],
)
def test_invalid_public_body_returns_safe_422_without_lookup(route_env, payload):
    response = route_env.client.post(
        "/sky/places/search",
        content=json.dumps(payload),
        headers={"content-type": "application/json"},
    )
    assert response.status_code == 422
    assert response.json() == {"error": "invalid_place_search_request"}
    route_env.quota.assert_not_awaited()
    route_env.search.assert_not_awaited()


def test_malformed_json_does_not_echo_or_log_the_request(route_env, caplog):
    caplog.set_level(logging.DEBUG)
    response = route_env.client.post(
        "/sky/places/search",
        content='{"query": "' + _QUERY_SECRET,
        headers={"content-type": "application/json"},
    )
    assert response.status_code == 422
    assert response.json() == {"error": "invalid_place_search_request"}
    _assert_scrubbed(response, caplog.text)
    route_env.quota.assert_not_awaited()
    route_env.search.assert_not_awaited()


def test_invalid_body_is_422_before_unavailable_session_acquisition(route_env, caplog):
    caplog.set_level(logging.DEBUG)
    acquisitions = []

    async def unavailable_db():
        acquisitions.append("acquire")
        raise RuntimeError(_UPSTREAM_SECRET)
        yield

    route_env.client.app.dependency_overrides[
        local_sky_route._get_db_factory
    ] = lambda: unavailable_db
    response = route_env.client.post(
        "/sky/places/search", json={"query": _QUERY_SECRET, "extra": True}
    )
    assert response.status_code == 422
    assert response.json() == {"error": "invalid_place_search_request"}
    assert acquisitions == []
    route_env.quota.assert_not_awaited()
    route_env.search.assert_not_awaited()
    _assert_scrubbed(response, caplog.text)


def test_valid_body_maps_unavailable_session_to_503_and_closes_generator(
    route_env, caplog
):
    caplog.set_level(logging.DEBUG)
    lifecycle = []

    async def unavailable_db():
        lifecycle.append("acquire")
        try:
            raise RuntimeError(_UPSTREAM_SECRET)
            yield
        finally:
            lifecycle.append("closed")

    route_env.client.app.dependency_overrides[
        local_sky_route._get_db_factory
    ] = lambda: unavailable_db
    response = route_env.client.post(
        "/sky/places/search",
        json={"query": _QUERY_SECRET},
        headers={"x-forwarded-for": _IP_SECRET},
    )
    assert response.status_code == 503
    assert response.json() == {"error": "place_lookup_unavailable"}
    assert lifecycle == ["acquire", "closed"]
    route_env.quota.assert_not_awaited()
    route_env.search.assert_not_awaited()
    _assert_scrubbed(response, caplog.text)


def test_success_closes_the_lazily_acquired_database_generator(route_env):
    lifecycle = []

    async def managed_db():
        lifecycle.append("acquire")
        try:
            yield route_env.db
        finally:
            lifecycle.append("closed")

    route_env.client.app.dependency_overrides[
        local_sky_route._get_db_factory
    ] = lambda: managed_db
    response = route_env.client.post(
        "/sky/places/search", json={"query": "Bengaluru"}
    )
    assert response.status_code == 200
    assert lifecycle == ["acquire", "closed"]


def test_programming_error_is_not_misreported_as_storage_unavailable(
    route_env, caplog
):
    caplog.set_level(logging.DEBUG)
    route_env.search.side_effect = AttributeError("programmer defect detail")
    response = route_env.client.post(
        "/sky/places/search",
        json={"query": _QUERY_SECRET},
        headers={"x-forwarded-for": _IP_SECRET},
    )
    assert response.status_code == 500
    assert response.text == "Internal Server Error"
    assert "programmer defect detail" not in response.text
    assert _QUERY_SECRET not in response.text
    assert _QUERY_SECRET not in caplog.text
    assert _IP_SECRET not in caplog.text


def test_quota_is_consumed_before_any_place_lookup(route_env):
    events = []

    async def quota(*args):
        events.append("quota")

    async def search(*args):
        events.append("search")
        return SkyPlaceSearchResponse(candidates=[])

    route_env.quota.side_effect = quota
    route_env.search.side_effect = search
    response = route_env.client.post(
        "/sky/places/search", json={"query": "Bengaluru"}
    )
    assert response.status_code == 200
    assert events == ["quota", "search"]


def test_client_quota_limited_returns_retry_after_without_search(route_env, caplog):
    caplog.set_level(logging.DEBUG)
    route_env.quota.side_effect = PublicSkyRateLimited(37)
    response = route_env.client.post(
        "/sky/places/search",
        json={"query": _QUERY_SECRET},
        headers={"x-forwarded-for": _IP_SECRET},
    )
    assert response.status_code == 429
    assert response.json() == {"error": "public_sky_rate_limited"}
    assert response.headers["retry-after"] == "37"
    _assert_scrubbed(response, caplog.text)
    route_env.search.assert_not_awaited()


def test_quota_wait_budget_busy_returns_retry_after(route_env):
    route_env.quota.side_effect = PublicSkyBusy(2)
    response = route_env.client.post(
        "/sky/places/search", json={"query": "Bengaluru"}
    )
    assert response.status_code == 429
    assert response.json() == {"error": "provider_busy"}
    assert response.headers["retry-after"] == "2"
    route_env.search.assert_not_awaited()


def test_service_wait_budget_busy_returns_retry_after(route_env):
    route_env.search.side_effect = PublicSkyBusy(2)
    response = route_env.client.post(
        "/sky/places/search", json={"query": "Bengaluru"}
    )
    assert response.status_code == 429
    assert response.json() == {"error": "provider_busy"}
    assert response.headers["retry-after"] == "2"


def test_provider_failure_is_not_empty_results_and_does_not_leak(route_env, caplog):
    caplog.set_level(logging.DEBUG)
    route_env.search.side_effect = PlaceProviderUnavailable()
    response = route_env.client.post(
        "/sky/places/search",
        json={"query": _QUERY_SECRET},
        headers={"x-forwarded-for": _IP_SECRET},
    )
    assert response.status_code == 502
    assert response.json() == {"error": "place_provider_unavailable"}
    _assert_scrubbed(response, caplog.text)


def test_actual_nominatim_failure_maps_to_bounded_502(route_env, monkeypatch, caplog):
    caplog.set_level(logging.DEBUG)
    monkeypatch.setattr(place_service, "search_public_places", _REAL_SEARCH)
    monkeypatch.setattr(place_service, "read_place_cache", AsyncMock(return_value=None))
    monkeypatch.setattr(place_service, "reserve_place_provider_slot", AsyncMock(return_value=0))
    provider = AsyncMock(side_effect=httpx.TimeoutException(_UPSTREAM_SECRET))
    monkeypatch.setattr(place_service, "_nominatim_search", provider)
    write = AsyncMock()
    monkeypatch.setattr(place_service, "write_place_cache", write)
    response = route_env.client.post(
        "/sky/places/search", json={"query": _QUERY_SECRET}
    )
    assert response.status_code == 502
    assert response.json() == {"error": "place_provider_unavailable"}
    _assert_scrubbed(response, caplog.text)
    provider.assert_awaited_once()
    write.assert_not_awaited()


def test_uncached_database_failure_fails_closed_before_nominatim(
    route_env, monkeypatch, caplog
):
    caplog.set_level(logging.DEBUG)
    monkeypatch.setattr(place_service, "search_public_places", _REAL_SEARCH)
    database_error = SQLAlchemyError(
        f"database unavailable {_UPSTREAM_SECRET} {_COORDINATE_SECRETS[0]}"
    )
    db = SimpleNamespace(execute=AsyncMock(side_effect=database_error))

    async def failing_db():
        yield db

    route_env.client.app.dependency_overrides[
        local_sky_route._get_db_factory
    ] = lambda: failing_db
    reserve = AsyncMock()
    provider = AsyncMock()
    monkeypatch.setattr(place_service, "reserve_place_provider_slot", reserve)
    monkeypatch.setattr(place_service, "_nominatim_search", provider)
    response = route_env.client.post(
        "/sky/places/search",
        json={"query": _QUERY_SECRET},
        headers={"x-forwarded-for": _IP_SECRET},
    )
    assert response.status_code == 503
    assert response.json() == {"error": "place_lookup_unavailable"}
    _assert_scrubbed(response, caplog.text)
    reserve.assert_not_awaited()
    provider.assert_not_awaited()
