"""Numerical, validation, and observer-isolation tests for local sky geometry."""
from __future__ import annotations

import json
import math
import threading
import traceback
from dataclasses import FrozenInstanceError
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
import swisseph as swe

from app.astro import local_sky
from app.astro.local_sky import HorizontalBody, compute_overhead, swiss_azimuth_to_compass

UTC = timezone.utc
BODY_NAMES = ("Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn")
REFERENCE_PATH = Path(__file__).parent / "fixtures" / "local_sky_reference.json"
REFERENCE = json.loads(REFERENCE_PATH.read_text(encoding="utf-8"))
VALID_TIME = datetime(2024, 3, 20, 3, 6, 24, tzinfo=UTC)


@pytest.mark.parametrize(
    "reference_case", REFERENCE["cases"], ids=lambda case: case["name"]
)
def test_independent_astropy_reference(reference_case):
    results = compute_overhead(
        datetime.fromisoformat(reference_case["timestamp"]),
        reference_case["latitude"],
        reference_case["longitude"],
    )
    by_body = {result.body: result for result in results}
    assert tuple(by_body) == BODY_NAMES

    for body_name, expected in reference_case["bodies"].items():
        actual = by_body[body_name]
        altitude_difference = abs(
            actual.true_altitude_deg - expected["true_altitude_deg"]
        )
        assert altitude_difference <= 0.25, (
            f"{reference_case['name']} {body_name}: "
            f"altitude difference {altitude_difference:.9f} deg"
        )
        assert actual.above_horizon is (actual.true_altitude_deg > 0)

        expected_altitude = expected["true_altitude_deg"]
        if abs(expected_altitude) >= 89.0:
            continue
        azimuth_difference = abs(
            (actual.azimuth_deg - expected["azimuth_deg"] + 180.0) % 360.0
            - 180.0
        )
        assert azimuth_difference <= 0.25, (
            f"{reference_case['name']} {body_name}: "
            f"azimuth difference {azimuth_difference:.9f} deg"
        )


def right_ascension_for_hour_angle(jd_ut: float, hour_angle_deg: float) -> float:
    local_sidereal_deg = swe.sidtime(jd_ut) * 15.0
    return (local_sidereal_deg - hour_angle_deg) % 360.0


def horizontal_at_hour_angle(latitude: float, declination: float, hour_angle: float):
    jd_ut = 2460310.25
    equatorial = (
        right_ascension_for_hour_angle(jd_ut, hour_angle),
        declination,
        1.0,
    )
    return local_sky._equatorial_to_horizontal(
        jd_ut, (0.0, latitude, 0.0), equatorial
    )


def test_south_culmination_matches_independent_hour_angle_math():
    altitude, compass = horizontal_at_hour_angle(19.076, 0.0, 0.0)
    assert altitude == pytest.approx(70.924, abs=1e-9)
    assert compass == pytest.approx(180.0, abs=1e-9)


@pytest.mark.parametrize("hour_angle,expected_compass", ((-90.0, 90.0), (90.0, 270.0)))
def test_east_west_horizon_crossings_match_hour_angle_math(
    hour_angle, expected_compass
):
    altitude, compass = horizontal_at_hour_angle(0.0, 0.0, hour_angle)
    assert altitude == pytest.approx(0.0, abs=1e-9)
    assert compass == pytest.approx(expected_compass, abs=1e-9)


@pytest.mark.parametrize("raw,expected", ((-10.0, 170.0), (361.0, 181.0)))
def test_north_wrapping(raw, expected):
    assert swiss_azimuth_to_compass(raw) == pytest.approx(expected)


def test_north_normalization_does_not_return_negative_zero():
    converted = swiss_azimuth_to_compass(180.0)
    assert converted == 0.0
    assert math.copysign(1.0, converted) == 1.0


def test_seven_bodies_two_places_and_repeatability():
    bengaluru = compute_overhead(VALID_TIME, 12.9716, 77.5946)
    london = compute_overhead(VALID_TIME, 51.5074, -0.1278)
    repeated = compute_overhead(VALID_TIME, 12.9716, 77.5946)

    assert tuple(result.body for result in bengaluru) == BODY_NAMES
    assert len(bengaluru) == len(london) == 7
    assert bengaluru == repeated
    assert all(
        (first.true_altitude_deg, first.azimuth_deg)
        != (second.true_altitude_deg, second.azimuth_deg)
        for first, second in zip(bengaluru, london, strict=True)
    )


def test_timezone_aware_input_is_normalized_to_utc():
    utc_result = compute_overhead(VALID_TIME, 12.9716, 77.5946)
    shifted_input = VALID_TIME.astimezone(timezone(timedelta(hours=5, minutes=30)))
    assert compute_overhead(shifted_input, 12.9716, 77.5946) == utc_result


@pytest.mark.parametrize(
    "timestamp",
    (
        datetime(1999, 12, 31, 23, 59, 59, tzinfo=UTC),
        datetime(2101, 1, 1, tzinfo=UTC),
        datetime(2024, 1, 1),
        datetime(1999, 12, 31, 23, 30, tzinfo=timezone(timedelta(hours=1))),
        "2024-01-01T00:00:00+00:00",
    ),
)
def test_invalid_timestamp_rejected(timestamp):
    with pytest.raises((TypeError, ValueError)):
        compute_overhead(timestamp, 0.0, 0.0)


@pytest.mark.parametrize(
    "timestamp",
    (
        datetime(2000, 1, 1, tzinfo=UTC),
        datetime(2100, 12, 31, 23, 59, 59, 999999, tzinfo=UTC),
        datetime(1999, 12, 31, 19, 0, tzinfo=timezone(timedelta(hours=-5))),
    ),
)
def test_supported_utc_year_bounds_are_inclusive_after_normalization(timestamp):
    assert len(compute_overhead(timestamp, 0.0, 0.0)) == 7


@pytest.mark.parametrize(
    "field,value",
    (
        ("latitude", True),
        ("latitude", False),
        ("latitude", math.nan),
        ("latitude", math.inf),
        ("latitude", -math.inf),
        ("latitude", "12.0"),
        ("latitude", None),
        ("latitude", -90.001),
        ("latitude", 90.001),
        ("longitude", True),
        ("longitude", False),
        ("longitude", math.nan),
        ("longitude", math.inf),
        ("longitude", -math.inf),
        ("longitude", "12.0"),
        ("longitude", None),
        ("longitude", -180.001),
        ("longitude", 180.001),
    ),
)
def test_invalid_observer_coordinates_rejected(field, value):
    coordinates = {"latitude": 0.0, "longitude": 0.0}
    coordinates[field] = value
    with pytest.raises((TypeError, ValueError)):
        compute_overhead(VALID_TIME, **coordinates)


@pytest.mark.parametrize(
    "latitude,longitude", ((-90.0, -180.0), (-90.0, 180.0), (90.0, -180.0), (90.0, 180.0))
)
def test_observer_coordinate_bounds_are_inclusive(latitude, longitude):
    assert len(compute_overhead(VALID_TIME, latitude, longitude)) == 7


def test_topocentric_flags_and_horizontal_conversion_contract(monkeypatch):
    seen_flags = []
    seen_conversions = []
    geopos = (77.5946, 12.9716, 0.0)

    def fake_set_topo(longitude, latitude, height):
        assert (longitude, latitude, height) == geopos

    def fake_calc_ut(jd_ut, body, flags):
        seen_flags.append(flags)
        return (10.0, 20.0, 1.0, 0.0, 0.0, 0.0), flags

    def fake_azalt(jd_ut, conversion, location, pressure, temperature, equatorial):
        seen_conversions.append((conversion, location, equatorial))
        return (-10.0, 12.5, 42.0)

    monkeypatch.setattr(local_sky.swe, "set_topo", fake_set_topo)
    monkeypatch.setattr(local_sky.swe, "calc_ut", fake_calc_ut)
    monkeypatch.setattr(local_sky.swe, "azalt", fake_azalt)

    results = compute_overhead(VALID_TIME, geopos[1], geopos[0])
    required_flags = swe.FLG_SWIEPH | swe.FLG_EQUATORIAL | swe.FLG_TOPOCTR
    assert seen_flags == [required_flags] * 7
    assert all((flags & swe.FLG_SIDEREAL) == 0 for flags in seen_flags)
    assert seen_conversions == [
        (swe.EQU2HOR, geopos, (10.0, 20.0, 1.0))
    ] * 7
    assert all(result.true_altitude_deg == 12.5 for result in results)
    assert all(result.azimuth_deg == 170.0 for result in results)
    assert all(result.above_horizon for result in results)


@pytest.mark.parametrize("true_altitude", (0.0, -0.001))
def test_horizon_state_is_strictly_positive_true_altitude(monkeypatch, true_altitude):
    monkeypatch.setattr(local_sky.swe, "set_topo", lambda *args: None)
    monkeypatch.setattr(
        local_sky.swe,
        "calc_ut",
        lambda *args: ((10.0, 20.0, 1.0, 0.0, 0.0, 0.0), 0),
    )
    monkeypatch.setattr(
        local_sky.swe, "azalt", lambda *args: (0.0, true_altitude, 45.0)
    )
    results = compute_overhead(VALID_TIME, 0.0, 0.0)
    assert all(result.true_altitude_deg == true_altitude for result in results)
    assert all(not result.above_horizon for result in results)


def test_horizontal_body_is_frozen():
    body = HorizontalBody("Sun", 1.0, 2.0, True)
    with pytest.raises(FrozenInstanceError):
        body.body = "Moon"


def test_two_thread_observer_switch_cannot_contaminate_a_calculation(monkeypatch):
    """Force B to request the lock while A is between set_topo and azalt.

    The replacement lock remains a real threading.Lock. It only observes the
    forced scheduling point; all assertions concern actual compute_overhead
    results from a stateful, complete Swiss boundary fake.
    """
    a_in_first_calc = threading.Event()
    b_lock_evaluated = threading.Event()
    b_finished = threading.Event()

    class ObservedLock:
        def __init__(self):
            self.lock = threading.Lock()
            self.b_was_blocked = None

        def __enter__(self):
            if threading.current_thread().name == "observer-b":
                self.b_was_blocked = self.lock.locked()
                b_lock_evaluated.set()
            self.lock.acquire()
            return self

        def __exit__(self, exc_type, exc_value, exc_tb):
            self.lock.release()

    observed_lock = ObservedLock()
    observer_state = {"current": None}
    results = {}
    errors = []

    def fake_set_topo(longitude, latitude, height):
        observer_state["current"] = (longitude, latitude, height)

    def fake_calc_ut(jd_ut, body, flags):
        current = observer_state["current"]
        if current == (77.5946, 12.9716, 0.0) and body == swe.SUN:
            a_in_first_calc.set()
            if not b_lock_evaluated.wait(timeout=5.0):
                raise TimeoutError("Second observer never attempted the lock")
            if not observed_lock.b_was_blocked and not b_finished.wait(timeout=5.0):
                raise TimeoutError("Unserialized second observer did not finish")
        return (current[0], current[1], 1.0, 0.0, 0.0, 0.0), flags

    def fake_azalt(jd_ut, conversion, geopos, pressure, temperature, equatorial):
        if observer_state["current"] != geopos:
            return (0.0, -999.0, -999.0)
        if equatorial != (geopos[0], geopos[1], 1.0):
            return (0.0, -999.0, -999.0)
        return (geopos[0], geopos[1], geopos[1])

    monkeypatch.setattr(local_sky, "_TOPOCTR_LOCK", observed_lock)
    monkeypatch.setattr(local_sky.swe, "set_topo", fake_set_topo)
    monkeypatch.setattr(local_sky.swe, "calc_ut", fake_calc_ut)
    monkeypatch.setattr(local_sky.swe, "azalt", fake_azalt)

    def run(name, key, latitude, longitude):
        try:
            results[key] = compute_overhead(VALID_TIME, latitude, longitude)
        except BaseException:
            errors.append(traceback.format_exc())
        finally:
            if name == "observer-b":
                b_finished.set()

    observer_a = threading.Thread(
        target=run,
        name="observer-a",
        args=("observer-a", "bengaluru", 12.9716, 77.5946),
    )
    observer_b = threading.Thread(
        target=run,
        name="observer-b",
        args=("observer-b", "london", 51.5074, -0.1278),
    )
    observer_a.start()
    assert a_in_first_calc.wait(timeout=5.0)
    observer_b.start()
    observer_a.join(timeout=5.0)
    observer_b.join(timeout=5.0)

    assert not observer_a.is_alive()
    assert not observer_b.is_alive()
    assert not errors
    assert observed_lock.b_was_blocked is True
    assert set(results) == {"bengaluru", "london"}
    for result in results["bengaluru"]:
        assert result.true_altitude_deg == 12.9716
        assert result.azimuth_deg == pytest.approx(257.5946)
    for result in results["london"]:
        assert result.true_altitude_deg == 51.5074
        assert result.azimuth_deg == pytest.approx(179.8722)
