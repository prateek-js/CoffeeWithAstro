#!/usr/bin/env python3
"""Generate independent Astropy references for the horizontal-sky tests.

Run this script only with the isolated verification environment described in
TASK-076 Task 1. It deliberately imports no project or Swiss Ephemeris code.
"""
from __future__ import annotations

import argparse
import importlib.metadata
import json
import platform
from datetime import datetime
from pathlib import Path

import astropy
import astropy.units as u
from astropy.coordinates import AltAz, EarthLocation, get_body, solar_system_ephemeris
from astropy.time import Time
from astropy.utils import iers

ASTROPY_VERSION = "7.2.4"
BODY_NAMES = ("Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn")
CASES = (
    ("bengaluru_2024_equinox", "2024-03-20T03:06:24+00:00", 12.9716, 77.5946),
    ("london_2024_equinox", "2024-09-22T12:44:18+00:00", 51.5074, -0.1278),
    ("longyearbyen_2024_solstice", "2024-12-21T18:20:53+00:00", 78.2232, 15.6267),
)


def generate() -> dict[str, object]:
    if astropy.__version__ != ASTROPY_VERSION:
        raise RuntimeError(
            f"This recorded generator requires Astropy {ASTROPY_VERSION}, "
            f"not {astropy.__version__}"
        )

    # Use only the installed astropy-iers-data tables; never access a remote
    # service or silently use predicted Earth-rotation values.
    iers.conf.auto_download = False
    iers.conf.iers_degraded_accuracy = "error"

    generated_cases: list[dict[str, object]] = []
    with solar_system_ephemeris.set("builtin"):
        for name, timestamp, latitude, longitude in CASES:
            obstime = Time(datetime.fromisoformat(timestamp), format="datetime", scale="utc")
            location = EarthLocation.from_geodetic(
                lon=longitude * u.deg,
                lat=latitude * u.deg,
                height=0.0 * u.m,
            )
            horizontal_frame = AltAz(
                obstime=obstime,
                location=location,
                pressure=0.0 * u.hPa,
                temperature=0.0 * u.deg_C,
                relative_humidity=0.0,
                obswl=0.55 * u.micron,
            )
            bodies: dict[str, dict[str, float]] = {}
            for body_name in BODY_NAMES:
                body_center = get_body(
                    body_name.lower(), obstime, location, ephemeris="builtin"
                )
                horizontal = body_center.transform_to(horizontal_frame)
                bodies[body_name] = {
                    "true_altitude_deg": float(horizontal.alt.deg),
                    "azimuth_deg": float(horizontal.az.deg) % 360.0,
                }

            generated_cases.append(
                {
                    "name": name,
                    "timestamp": timestamp,
                    "latitude": latitude,
                    "longitude": longitude,
                    "height_m": 0.0,
                    "bodies": bodies,
                }
            )

    if not any(
        body["true_altitude_deg"] < 0.0
        for case in generated_cases
        for body in case["bodies"].values()
    ):
        raise RuntimeError("The reference set must include a below-horizon case")

    return {
        "schema_version": 1,
        "reference": {
            "source": "Independent Astropy generator; no application or Swiss Ephemeris imports",
            "script": "backend/scripts/generate_local_sky_reference.py",
            "astropy_version": astropy.__version__,
            "python_version": platform.python_version(),
            "astropy_iers_data_version": importlib.metadata.version("astropy-iers-data"),
            "ephemeris": "Astropy solar_system_ephemeris='builtin'",
            "body_semantics": "get_body apparent body-center GCRS from EarthLocation, transformed to topocentric AltAz",
            "time": {
                "input_format": "ISO 8601 with explicit +00:00 offset",
                "time_scale": "UTC",
                "iers_auto_download": False,
                "iers_degraded_accuracy": "error",
            },
            "horizontal": {
                "frame": "astropy.coordinates.AltAz",
                "location": "EarthLocation.from_geodetic (WGS84 ellipsoid)",
                "height_m": 0.0,
                "pressure_hpa": 0.0,
                "temperature_c": 0.0,
                "relative_humidity": 0.0,
                "obswl_micron": 0.55,
                "refraction": "disabled by pressure=0",
                "altitude": "geometric true altitude; positive above horizon",
                "azimuth": "north=0, clockwise east=90, south=180, west=270",
            },
            "tolerances": {
                "absolute_altitude_deg": 0.25,
                "circular_azimuth_deg": 0.25,
                "skip_azimuth_only_when_abs_altitude_gte_deg": 89.0,
            },
        },
        "cases": generated_cases,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--output",
        type=Path,
        default=Path(__file__).resolve().parents[1]
        / "tests"
        / "fixtures"
        / "local_sky_reference.json",
    )
    args = parser.parse_args()
    payload = generate()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(payload, indent=2) + chr(10), encoding="utf-8")
    print(f"Wrote {len(payload['cases'])} independent cases to {args.output}")


if __name__ == "__main__":
    main()
