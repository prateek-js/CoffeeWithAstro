"""Offline service and route tests for the physical sky-overhead API."""
from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
import swisseph as swe
from fastapi.testclient import TestClient
from sqlalchemy.exc import SQLAlchemyError

from app.routers import local_sky as local_sky_route
from app.schemas.local_sky import OverheadBody, OverheadResponse
from app.services import local_sky_public as public_service
from app.services import overhead_sky
from app.services.local_sky_public import (
    PublicSkyBusy,
    PublicSkyRateLimited,
    PublicSkyStorageUnavailable,
)


UTC = timezone.utc
BODY_NAMES = ("Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn")
REFERENCE = json.loads(
    (Path(__file__).parent / "fixtures" / "local_sky_reference.json").read_text(
        encoding="utf-8"
    )
)
VALID_PAYLOAD = {
    "as_of": "2024-03-20T03:06:24+00:00",
    "latitude": 12.9716,
    "longitude": 77.5946,
}
_PLACE_SECRET = "private-selected-place-sentinel"
_COORDINATE_SECRETS = ("12.345678", "76.54321")
_IP_SECRET = "198.51.100.222"
_RAW_SECRET = "private-calculation-exception-sentinel"


def _response() -> OverheadResponse:
    return OverheadResponse(
        as_of=datetime(2024, 3, 20, 3, 6, 24, tzinfo=UTC),
        time_zone_name="Asia/Kolkata",
        time_display_basis="selected-place",
        altitude_model="geometric-sea-level",
        bodies=[
            OverheadBody(
                body=name,
                true_altitude_deg=float(index - 3),
                azimuth_deg=float(index * 10),
                above_horizon=index > 3,
            )
            for index, name in enumerate(BODY_NAMES)
        ],
    )


def _assert_scrubbed(response, log_text: str) -> None:
    exposed = response.text + log_text
    for secret in (
        _PLACE_SECRET,
        _IP_SECRET,
        _RAW_SECRET,
        *_COORDINATE_SECRETS,
    ):
        assert secret not in exposed


@pytest.fixture
def route_env(monkeypatch):
    from app.main import app

    db = object()
    calculate = Mock(return_value=_response())
    quota = AsyncMock(return_value=None)
    monkeypatch.setattr(overhead_sky, "build_overhead_response", calculate)
    monkeypatch.setattr(public_service, "consume_public_sky_quota", quota)

    async def fake_db():
        yield db

    app.dependency_overrides[local_sky_route._get_db_factory] = lambda: fake_db
    client = TestClient(app, raise_server_exceptions=False)
    try:
        yield SimpleNamespace(client=client, db=db, quota=quota, calculate=calculate)
    finally:
        client.close()
        app.dependency_overrides.pop(local_sky_route._get_db_factory, None)


def test_builder_preserves_independent_fixture_values_and_utc_normalization(
    monkeypatch,
):
    case = REFERENCE["cases"][0]
    monkeypatch.setattr(overhead_sky, "resolve_timezone", lambda *_: "Asia/Kolkata")

    result = overhead_sky.build_overhead_response(
        datetime.fromisoformat("2024-03-20T08:36:24+05:30"),
        case["latitude"],
        case["longitude"],
    )

    assert result.as_of == datetime.fromisoformat(case["timestamp"])
    assert result.time_zone_name == "Asia/Kolkata"
    assert result.time_display_basis == "selected-place"
    assert result.altitude_model == "geometric-sea-level"
    assert tuple(body.body for body in result.bodies) == BODY_NAMES
    assert len(result.bodies) == 7
    for body in result.bodies:
        assert set(body.model_dump()) == {
            "body",
            "true_altitude_deg",
            "azimuth_deg",
            "above_horizon",
        }
        expected = case["bodies"][body.body]
        assert body.true_altitude_deg == pytest.approx(
            expected["true_altitude_deg"], abs=0.25
        )
        if abs(expected["true_altitude_deg"]) < 89.0:
            difference = abs(
                (body.azimuth_deg - expected["azimuth_deg"] + 180.0) % 360.0
                - 180.0
            )
            assert difference <= 0.25
        assert body.above_horizon is (body.true_altitude_deg > 0)


def test_timezone_fallback_keeps_real_physical_values(monkeypatch):
    def calculate():
        return overhead_sky.build_overhead_response(
            datetime.fromisoformat(VALID_PAYLOAD["as_of"]),
            VALID_PAYLOAD["latitude"],
            VALID_PAYLOAD["longitude"],
        )

    monkeypatch.setattr(overhead_sky, "resolve_timezone", lambda *_: "Asia/Kolkata")
    resolved = calculate()
    monkeypatch.setattr(overhead_sky, "resolve_timezone", lambda *_: None)
    fallback = calculate()

    assert fallback.time_zone_name is None
    assert fallback.time_display_basis == "utc-fallback"
    assert fallback.as_of == resolved.as_of
    assert fallback.altitude_model == "geometric-sea-level"
    assert fallback.bodies == resolved.bodies
    assert len(fallback.bodies) == 7
    assert any(body.true_altitude_deg != 0.0 for body in fallback.bodies)


def test_other_sidereal_mode_mutations_cannot_change_physical_rows(monkeypatch):
    monkeypatch.setattr(overhead_sky, "resolve_timezone", lambda *_: None)
    timestamp = datetime.fromisoformat(VALID_PAYLOAD["as_of"])
    try:
        swe.set_sid_mode(swe.SIDM_LAHIRI)
        lahiri = overhead_sky.build_overhead_response(
            timestamp, VALID_PAYLOAD["latitude"], VALID_PAYLOAD["longitude"]
        )
        swe.set_sid_mode(swe.SIDM_FAGAN_BRADLEY)
        fagan = overhead_sky.build_overhead_response(
            timestamp, VALID_PAYLOAD["latitude"], VALID_PAYLOAD["longitude"]
        )
    finally:
        # Restore the Swiss library default rather than leaking test selection.
        swe.set_sid_mode(swe.SIDM_FAGAN_BRADLEY)

    assert lahiri.bodies == fagan.bodies
    assert tuple(body.body for body in fagan.bodies) == BODY_NAMES


def test_signed_out_post_returns_exact_bounded_overhead_contract(route_env):
    response = route_env.client.post("/sky/overhead", json=VALID_PAYLOAD)

    assert response.status_code == 200
    body = response.json()
    assert set(body) == {
        "as_of",
        "time_zone_name",
        "time_display_basis",
        "altitude_model",
        "bodies",
    }
    assert datetime.fromisoformat(body["as_of"].replace("Z", "+00:00")) == datetime(
        2024, 3, 20, 3, 6, 24, tzinfo=UTC
    )
    assert body["time_zone_name"] == "Asia/Kolkata"
    assert body["time_display_basis"] == "selected-place"
    assert body["altitude_model"] == "geometric-sea-level"
    assert [row["body"] for row in body["bodies"]] == list(BODY_NAMES)
    assert all(
        set(row) == {"body", "true_altitude_deg", "azimuth_deg", "above_horizon"}
        for row in body["bodies"]
    )
    assert [row["true_altitude_deg"] for row in body["bodies"]] == [
        -3.0,
        -2.0,
        -1.0,
        0.0,
        1.0,
        2.0,
        3.0,
    ]
    assert [row["azimuth_deg"] for row in body["bodies"]] == [
        0.0,
        10.0,
        20.0,
        30.0,
        40.0,
        50.0,
        60.0,
    ]
    assert [row["above_horizon"] for row in body["bodies"]] == [
        False,
        False,
        False,
        False,
        True,
        True,
        True,
    ]
    route_env.quota.assert_awaited_once()
    assert route_env.quota.await_args.args[0] is route_env.db
    assert route_env.quota.await_args.args[2] == "overhead"
    route_env.calculate.assert_called_once_with(
        datetime(2024, 3, 20, 3, 6, 24, tzinfo=UTC), 12.9716, 77.5946
    )


@pytest.mark.parametrize(
    "timestamp",
    [
        "1999-12-31T19:00:00-05:00",
        "2000-01-01T00:00:00Z",
        "2100-12-31T23:59:59.999999+00:00",
        "2101-01-01T05:29:59+05:30",
    ],
)
def test_explicit_offset_boundaries_are_inclusive_after_utc_normalization(
    route_env, timestamp
):
    response = route_env.client.post(
        "/sky/overhead", json={**VALID_PAYLOAD, "as_of": timestamp}
    )
    assert response.status_code == 200
    assert 2000 <= route_env.calculate.call_args.args[0].year <= 2100
    assert route_env.calculate.call_args.args[0].utcoffset().total_seconds() == 0


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"latitude": 1, "longitude": 2},
        {"as_of": VALID_PAYLOAD["as_of"], "longitude": 2},
        {"as_of": VALID_PAYLOAD["as_of"], "latitude": 1},
        {**VALID_PAYLOAD, "extra": "private-extra-field"},
        {**VALID_PAYLOAD, "as_of": "2024-03-20T03:06:24"},
        {**VALID_PAYLOAD, "as_of": "2024-03-20 03:06:24"},
        {**VALID_PAYLOAD, "as_of": "not-a-time"},
        {**VALID_PAYLOAD, "as_of": None},
        {**VALID_PAYLOAD, "as_of": True},
        {**VALID_PAYLOAD, "as_of": 1710902784},
        {**VALID_PAYLOAD, "as_of": "1999-12-31T23:59:59Z"},
        {**VALID_PAYLOAD, "as_of": "2000-01-01T00:30:00+01:00"},
        {**VALID_PAYLOAD, "as_of": "2101-01-01T00:00:00Z"},
        {**VALID_PAYLOAD, "as_of": "2100-12-31T23:30:00-01:00"},
        {**VALID_PAYLOAD, "latitude": True},
        {**VALID_PAYLOAD, "latitude": False},
        {**VALID_PAYLOAD, "latitude": "12.9716"},
        {**VALID_PAYLOAD, "latitude": None},
        {**VALID_PAYLOAD, "latitude": []},
        {**VALID_PAYLOAD, "latitude": float("nan")},
        {**VALID_PAYLOAD, "latitude": float("inf")},
        {**VALID_PAYLOAD, "latitude": -90.0001},
        {**VALID_PAYLOAD, "latitude": 90.0001},
        {**VALID_PAYLOAD, "longitude": True},
        {**VALID_PAYLOAD, "longitude": "77.5946"},
        {**VALID_PAYLOAD, "longitude": None},
        {**VALID_PAYLOAD, "longitude": {}},
        {**VALID_PAYLOAD, "longitude": float("nan")},
        {**VALID_PAYLOAD, "longitude": -float("inf")},
        {**VALID_PAYLOAD, "longitude": -180.0001},
        {**VALID_PAYLOAD, "longitude": 180.0001},
        [],
        "physical sky",
    ],
)
def test_invalid_request_is_safe_422_before_quota_or_calculation(route_env, payload):
    # Raw encoding permits NaN/Infinity to reach the API for rejection; HTTPX's
    # standards-strict ``json=`` helper otherwise fails in the test client.
    response = route_env.client.post(
        "/sky/overhead",
        content=json.dumps(payload),
        headers={"content-type": "application/json"},
    )

    assert response.status_code == 422
    assert response.json() == {"error": "invalid_overhead_request"}
    route_env.quota.assert_not_awaited()
    route_env.calculate.assert_not_called()


def test_malformed_or_invalid_body_never_acquires_unavailable_session(
    route_env, caplog
):
    caplog.set_level(logging.DEBUG)
    acquisitions = []

    async def unavailable_db():
        acquisitions.append("acquire")
        raise RuntimeError(_RAW_SECRET)
        yield

    route_env.client.app.dependency_overrides[
        local_sky_route._get_db_factory
    ] = lambda: unavailable_db
    response = route_env.client.post(
        "/sky/overhead",
        content='{"as_of": "' + _RAW_SECRET,
        headers={"content-type": "application/json"},
    )

    assert response.status_code == 422
    assert response.json() == {"error": "invalid_overhead_request"}
    assert acquisitions == []
    route_env.quota.assert_not_awaited()
    route_env.calculate.assert_not_called()
    _assert_scrubbed(response, caplog.text)


def test_unavailable_session_is_typed_503_and_generator_is_closed(
    route_env, caplog
):
    caplog.set_level(logging.DEBUG)
    lifecycle = []

    async def unavailable_db():
        lifecycle.append("acquire")
        try:
            raise RuntimeError(_RAW_SECRET)
            yield
        finally:
            lifecycle.append("closed")

    route_env.client.app.dependency_overrides[
        local_sky_route._get_db_factory
    ] = lambda: unavailable_db
    response = route_env.client.post(
        "/sky/overhead",
        json={
            **VALID_PAYLOAD,
            "latitude": 12.345678,
            "longitude": 76.54321,
        },
        headers={"x-forwarded-for": _IP_SECRET},
    )

    assert response.status_code == 503
    assert response.json() == {"error": "overhead_storage_unavailable"}
    assert lifecycle == ["acquire", "closed"]
    route_env.quota.assert_not_awaited()
    route_env.calculate.assert_not_called()
    _assert_scrubbed(response, caplog.text)


def test_success_closes_lazily_acquired_generator(route_env):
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
    response = route_env.client.post("/sky/overhead", json=VALID_PAYLOAD)
    assert response.status_code == 200
    assert lifecycle == ["acquire", "closed"]


def test_quota_precedes_calculation(route_env):
    events = []

    async def quota(*args):
        events.append("quota")

    def calculate(*args):
        events.append("calculation")
        return _response()

    route_env.quota.side_effect = quota
    route_env.calculate.side_effect = calculate
    response = route_env.client.post("/sky/overhead", json=VALID_PAYLOAD)
    assert response.status_code == 200
    assert events == ["quota", "calculation"]


@pytest.mark.parametrize(
    "error,expected_error,retry_after",
    [
        (PublicSkyRateLimited(37), "public_sky_rate_limited", "37"),
        (PublicSkyBusy(2), "provider_busy", "2"),
    ],
)
def test_quota_rejections_are_bounded_429_without_calculation(
    route_env, caplog, error, expected_error, retry_after
):
    caplog.set_level(logging.DEBUG)
    route_env.quota.side_effect = error
    response = route_env.client.post(
        "/sky/overhead",
        json={**VALID_PAYLOAD, "latitude": 12.345678, "longitude": 76.54321},
        headers={"x-forwarded-for": _IP_SECRET},
    )

    assert response.status_code == 429
    assert response.json() == {"error": expected_error}
    assert response.headers["retry-after"] == retry_after
    assert response.headers["retry-after"].isdigit()
    route_env.calculate.assert_not_called()
    _assert_scrubbed(response, caplog.text)


def test_typed_quota_storage_failure_is_stable_503(route_env):
    route_env.quota.side_effect = PublicSkyStorageUnavailable()
    response = route_env.client.post("/sky/overhead", json=VALID_PAYLOAD)
    assert response.status_code == 503
    assert response.json() == {"error": "overhead_storage_unavailable"}
    route_env.calculate.assert_not_called()


def test_real_calculation_failure_is_safe_500_without_sensitive_logging(
    route_env, caplog
):
    caplog.set_level(logging.DEBUG)
    route_env.calculate.side_effect = RuntimeError(
        f"{_RAW_SECRET} {_PLACE_SECRET} 12.345678 76.54321 {_IP_SECRET}"
    )
    response = route_env.client.post(
        "/sky/overhead",
        json={**VALID_PAYLOAD, "latitude": 12.345678, "longitude": 76.54321},
        headers={"x-forwarded-for": _IP_SECRET},
    )

    assert response.status_code == 500
    assert response.json() == {"error": "overhead_calculation_failed"}
    route_env.quota.assert_awaited_once()
    _assert_scrubbed(response, caplog.text)


def test_no_yield_session_is_closed_and_mapped_to_typed_storage_503(route_env):
    lifecycle = []

    async def no_yield_db():
        lifecycle.append("acquire")
        try:
            if False:
                yield route_env.db
        finally:
            lifecycle.append("closed")

    route_env.client.app.dependency_overrides[
        local_sky_route._get_db_factory
    ] = lambda: no_yield_db
    response = route_env.client.post("/sky/overhead", json=VALID_PAYLOAD)

    assert response.status_code == 503
    assert response.json() == {"error": "overhead_storage_unavailable"}
    assert lifecycle == ["acquire", "closed"]
    route_env.quota.assert_not_awaited()
    route_env.calculate.assert_not_called()


def test_quota_storage_failure_still_closes_acquired_generator(route_env):
    lifecycle = []

    async def managed_db():
        lifecycle.append("acquire")
        try:
            yield route_env.db
        finally:
            lifecycle.append("closed")

    route_env.quota.side_effect = PublicSkyStorageUnavailable()
    route_env.client.app.dependency_overrides[
        local_sky_route._get_db_factory
    ] = lambda: managed_db
    response = route_env.client.post("/sky/overhead", json=VALID_PAYLOAD)

    assert response.status_code == 503
    assert response.json() == {"error": "overhead_storage_unavailable"}
    assert lifecycle == ["acquire", "closed"]
    route_env.quota.assert_awaited_once()
    route_env.calculate.assert_not_called()


@pytest.mark.parametrize(
    "close_error",
    [RuntimeError("close failed"), SQLAlchemyError("close failed"), OSError("close failed")],
)
def test_typed_generator_close_failure_is_storage_503_after_real_operation(
    route_env, close_error
):
    lifecycle = []

    async def close_fails_db():
        lifecycle.append("acquire")
        try:
            yield route_env.db
        finally:
            lifecycle.append("closed")
            raise close_error

    route_env.client.app.dependency_overrides[
        local_sky_route._get_db_factory
    ] = lambda: close_fails_db
    response = route_env.client.post("/sky/overhead", json=VALID_PAYLOAD)

    assert response.status_code == 503
    assert response.json() == {"error": "overhead_storage_unavailable"}
    assert lifecycle == ["acquire", "closed"]
    route_env.quota.assert_awaited_once()
    route_env.calculate.assert_called_once()


@pytest.mark.parametrize("failure_stage", ["quota", "cleanup"])
def test_unrelated_programming_failures_are_not_relabeled_storage_unavailable(
    route_env, failure_stage
):
    lifecycle = []

    async def managed_db():
        lifecycle.append("acquire")
        try:
            yield route_env.db
        finally:
            lifecycle.append("closed")
            if failure_stage == "cleanup":
                raise ValueError(_RAW_SECRET)

    if failure_stage == "quota":
        route_env.quota.side_effect = ValueError(_RAW_SECRET)
    route_env.client.app.dependency_overrides[
        local_sky_route._get_db_factory
    ] = lambda: managed_db
    response = route_env.client.post("/sky/overhead", json=VALID_PAYLOAD)

    assert response.status_code == 500
    assert response.text == "Internal Server Error"
    assert "overhead_storage_unavailable" not in response.text
    assert _RAW_SECRET not in response.text
    assert lifecycle == ["acquire", "closed"]
    route_env.quota.assert_awaited_once()
    assert route_env.calculate.call_count == (0 if failure_stage == "quota" else 1)
