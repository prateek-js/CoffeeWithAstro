"""Safe, lazy IANA timezone lookup tests for the physical-sky API."""
from __future__ import annotations

import logging
from types import SimpleNamespace

from app.services import local_sky_timezone


_RAW_SECRET = "private timezone resolver payload"


def test_resolves_an_iana_zone_with_lazy_timezone_finder(monkeypatch):
    finder = SimpleNamespace()
    calls = []

    def timezone_at(*, lat, lng):
        calls.append((lat, lng))
        return "Asia/Kolkata"

    finder.timezone_at = timezone_at
    monkeypatch.setattr(local_sky_timezone, "_timezonefinder_instance", finder)

    assert local_sky_timezone.resolve_timezone(12.9716, 77.5946) == "Asia/Kolkata"
    assert calls == [(12.9716, 77.5946)]
    # A second resolution must reuse the already-created lazy finder.
    assert local_sky_timezone.resolve_timezone(51.5074, -0.1278) == "Asia/Kolkata"
    assert len(calls) == 2


def test_no_zone_or_invalid_zone_returns_none_without_logging_sensitive_data(
    monkeypatch, caplog
):
    caplog.set_level(logging.DEBUG)
    monkeypatch.setattr(
        local_sky_timezone,
        "_timezonefinder_instance",
        SimpleNamespace(timezone_at=lambda **kwargs: None),
    )
    assert local_sky_timezone.resolve_timezone(12.345678, 76.54321) is None
    assert caplog.text == ""

    monkeypatch.setattr(
        local_sky_timezone,
        "_timezonefinder_instance",
        SimpleNamespace(timezone_at=lambda **kwargs: "Not/A_Real_Zone"),
    )
    assert local_sky_timezone.resolve_timezone(12.345678, 76.54321) is None
    assert "ZoneInfoNotFoundError" in caplog.text
    assert "12.345678" not in caplog.text
    assert "76.54321" not in caplog.text


def test_resolver_exception_logs_only_its_class_name(monkeypatch, caplog):
    caplog.set_level(logging.DEBUG)

    def fail(**kwargs):
        raise RuntimeError(
            f"{_RAW_SECRET} secret-place 12.345678 76.54321 198.51.100.222"
        )

    monkeypatch.setattr(
        local_sky_timezone,
        "_timezonefinder_instance",
        SimpleNamespace(timezone_at=fail),
    )

    assert local_sky_timezone.resolve_timezone(12.345678, 76.54321) is None
    assert "RuntimeError" in caplog.text
    for secret in (
        _RAW_SECRET,
        "secret-place",
        "12.345678",
        "76.54321",
        "198.51.100.222",
    ):
        assert secret not in caplog.text


def test_missing_timezonefinder_returns_none_without_raw_import_error(
    monkeypatch, caplog
):
    import builtins

    caplog.set_level(logging.DEBUG)
    real_import = builtins.__import__

    def imported_without_timezonefinder(name, *args, **kwargs):
        if name == "timezonefinder":
            raise ImportError(_RAW_SECRET)
        return real_import(name, *args, **kwargs)

    monkeypatch.setattr(local_sky_timezone, "_timezonefinder_instance", None)
    monkeypatch.setattr(builtins, "__import__", imported_without_timezonefinder)

    assert local_sky_timezone.resolve_timezone(12.345678, 76.54321) is None
    assert "ImportError" in caplog.text
    assert _RAW_SECRET not in caplog.text
    assert "12.345678" not in caplog.text
    assert "76.54321" not in caplog.text
