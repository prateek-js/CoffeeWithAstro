"""Civil-time validation at real coordinates and historical IANA zones."""
from __future__ import annotations

from datetime import date

import pytest
import timezonefinder

from app.services import partner_birth_time
from app.services.partner_birth_time import (
    CivilBirthTimeValidationError,
    validate_civil_birth_time,
)


NEW_YORK = (40.7128, -74.0060)
PUNE = (18.5204, 73.8567)


def _assert_civil_time_error(code: str, birth_date: date, time_text: str, coordinates) -> None:
    with pytest.raises(CivilBirthTimeValidationError) as caught:
        validate_civil_birth_time(birth_date, time_text, *coordinates)
    assert caught.value.field == "time_of_birth"
    assert caught.value.code == code
    assert str(caught.value) == f"time_of_birth: {code}"


def test_new_york_spring_forward_nonexistent_time_is_rejected():
    _assert_civil_time_error(
        "nonexistent_civil_time", date(2024, 3, 10), "02:30", NEW_YORK
    )


def test_new_york_fall_back_ambiguous_time_is_rejected():
    _assert_civil_time_error(
        "ambiguous_civil_time", date(2024, 11, 3), "01:30", NEW_YORK
    )


def test_pune_valid_civil_time_passes():
    assert validate_civil_birth_time(date(2024, 1, 15), "09:30", *PUNE) is None


def test_historical_asia_kolkata_civil_time_passes():
    assert validate_civil_birth_time(date(1900, 1, 1), "09:30", *PUNE) is None


def test_no_iana_zone_preserves_the_existing_lmt_fallback(monkeypatch):
    monkeypatch.setattr(partner_birth_time, "_resolve_timezone", lambda lat, lng: None)
    assert validate_civil_birth_time(date(1900, 1, 1), "09:30", 0.0, 0.0) is None


def test_timezonefinder_resources_close_after_lookup(monkeypatch):
    events = []

    class FakeFinder:
        def __enter__(self):
            events.append("enter")
            return self

        def __exit__(self, exc_type, exc, traceback):
            events.append("exit")
            return False

        def timezone_at(self, *, lat, lng):
            events.append("lookup")
            return None

    monkeypatch.setattr(timezonefinder, "TimezoneFinder", FakeFinder)
    assert validate_civil_birth_time(date(2024, 1, 15), "09:30", 0.0, 0.0) is None
    assert events == ["enter", "lookup", "exit"]


def test_timezone_lookup_failure_does_not_silently_enable_lmt(monkeypatch):
    class BrokenFinder:
        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, traceback):
            return False

        def timezone_at(self, *, lat, lng):
            raise RuntimeError("provider-response-must-not-leak")

    monkeypatch.setattr(timezonefinder, "TimezoneFinder", BrokenFinder)
    with pytest.raises(CivilBirthTimeValidationError) as caught:
        validate_civil_birth_time(date(2024, 1, 15), "09:30", *PUNE)
    assert caught.value.field == "time_of_birth"
    assert caught.value.code == "timezone_unavailable"
    assert "provider-response-must-not-leak" not in str(caught.value)


def test_pre_engine_date_fails_with_a_safe_field_coded_error():
    with pytest.raises(CivilBirthTimeValidationError) as caught:
        validate_civil_birth_time(date(1799, 12, 31), "09:30", *PUNE)
    assert caught.value.field == "date_of_birth"
    assert caught.value.code == "date_outside_engine_range"
    assert str(caught.value) == "date_of_birth: date_outside_engine_range"


@pytest.mark.parametrize("time_text", ["9:30", "09:30:00", "24:00", "23:60", "bad"])
def test_direct_helper_never_leaks_parser_errors_for_invalid_time(time_text):
    _assert_civil_time_error("invalid_time_of_birth", date(2024, 1, 15), time_text, PUNE)
