"""Generate the Swiss Ephemeris reference fixture for the Live Sky accuracy gate.

Writes frontend/lib/__fixtures__/sky-reference.json: an array of
``{ isoUtc, grahas }`` entries where each graha carries its sidereal (Lahiri)
longitude plus the signIndex / nakshatraIndex / pada the BROWSER engine derives
from it (frontend/lib/moon-transit-engine.ts arithmetic):

    signIndex      = floor(longitude / 30)
    nakshatraIndex = floor(longitude / (360 / 27))
    pada           = floor((longitude % (360 / 27)) / (360 / 108)) + 1

Timestamps covered (>= 12 entries):
  - Sun, Moon and Mars: one ~6 h before and one ~6 h after a sign ingress
    (ingress instants found by scanning + bisecting with Swiss Ephemeris)
  - one Moon nakshatra boundary, ~6 h on each side
  - one Saturn or Jupiter retrograde station, ~1 day on each side
  - three ordinary dates (past, near today, 2030)

Reference positions come from app.astro.ephemeris.get_planet_positions
(jd, swe.SIDM_LAHIRI) — the backend's own Swiss Ephemeris code.

Usage: cd backend && .venv/bin/python scripts/gen_sky_fixture.py
(virtualenv lives in the main checkout if this is a git worktree; any Python
with pyswisseph installed works). Run with the backend directory as cwd so
``app`` imports resolve.
"""
from __future__ import annotations

import json
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import swisseph as swe

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.astro.ephemeris import get_julian_day, get_planet_positions  # noqa: E402

# Swiss Ephemeris data files are gitignored; set the path when they exist so
# the reference values use SE's file-based ephemeris (sepl/semo_18.se1) rather
# than the built-in Moshier fallback (difference < 1e-4 deg, well inside the
# gate's 0.1 deg tolerance either way).
for candidate in (
    Path(__file__).resolve().parent.parent / "ephe",
    Path(__file__).resolve().parent.parent.parent / "CoffeeWithAstro" / "backend" / "ephe",
):
    if candidate.is_dir() and any(candidate.glob("*.se1")):
        swe.set_ephe_path(str(candidate))
        break

FIXTURE_PATH = (
    Path(__file__).resolve().parent.parent.parent
    / "frontend" / "lib" / "__fixtures__" / "sky-reference.json"
)

GRAHAS = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"]

NAK_SPAN = 360.0 / 27   # 13.333... degrees
PADA_SPAN = NAK_SPAN / 4  # 3.333... degrees


def utc(year: int, month: int, day: int, hour: int = 0, minute: int = 0) -> datetime:
    return datetime(year, month, day, hour, minute, tzinfo=timezone.utc)


def iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def jd_of(dt: datetime) -> float:
    return get_julian_day(dt, 0.0, 0.0)


def positions(dt: datetime) -> dict[str, float]:
    """Sidereal longitude per graha at a UTC instant."""
    return {p.name: p.longitude for p in get_planet_positions(jd_of(dt), swe.SIDM_LAHIRI)}


def speeds(dt: datetime) -> dict[str, float]:
    """Daily motion per graha at a UTC instant."""
    return {p.name: p.speed for p in get_planet_positions(jd_of(dt), swe.SIDM_LAHIRI)}


def boundary_distance(lon: float, span: float) -> float:
    """Distance in degrees to the nearest multiple of ``span`` (a boundary)."""
    phase = lon % span
    return min(phase, span - phase)


def bisect_crossing(before: datetime, after: datetime, index_at) -> datetime:
    """Bisect [before, after] to the instant the integer boundary index changes.

    ``index_at(dt)`` returns the integer index (sign or nakshatra) at ``dt``;
    the caller guarantees it differs at the two endpoints.
    """
    i0 = index_at(before)
    for _ in range(60):
        if (after - before) <= timedelta(seconds=1):
            break
        mid = before + (after - before) / 2
        if index_at(mid) == i0:
            before = mid
        else:
            after = mid
    return before + (after - before) / 2


def find_boundary_crossing(planet: str, span: float, step: timedelta,
                           start: datetime, deadline: datetime) -> datetime:
    """Next crossing of a multiple of ``span`` (sign or nakshatra boundary).

    Detects a change of ``floor(longitude / span)`` between samples, so it
    catches direct crossings (index + 1) and retrograde ones (index - 1)
    alike — a plain wrap-metric would misfire on a stationing planet whose
    longitude merely starts decreasing.
    """
    def index_at(dt: datetime) -> int:
        return int(positions(dt)[planet] // span)

    prev = index_at(start)
    cursor = start
    while cursor < deadline:
        nxt = min(cursor + step, deadline)
        cur = index_at(nxt)
        if cur != prev:
            return bisect_crossing(cursor, nxt, index_at)
        prev, cursor = cur, nxt
    raise RuntimeError(f"no {planet} boundary crossing in [{start}, {deadline}]")


def find_ingress(planet: str, start: datetime, deadline: datetime) -> datetime:
    """Next sign ingress of ``planet`` in [start, deadline]; error if none."""
    return find_boundary_crossing(planet, 30.0, timedelta(hours=6), start, deadline)


def find_nakshatra_boundary(planet: str, start: datetime, deadline: datetime) -> datetime:
    """Next nakshatra-boundary crossing (multiple of 13.333... deg) for ``planet``."""
    return find_boundary_crossing(planet, NAK_SPAN, timedelta(hours=1), start, deadline)


def find_station(planet: str, start: datetime, deadline: datetime) -> datetime:
    """Next retrograde station (speed crosses zero) of ``planet`` in the window."""
    def metric(dt: datetime) -> float:
        return speeds(dt)[planet]

    step = timedelta(hours=12)
    prev = metric(start)
    cursor = start
    while cursor < deadline:
        nxt = min(cursor + step, deadline)
        cur = metric(nxt)
        if (prev < 0) != (cur < 0):  # sign change of daily motion
            # Bisect on the speed value itself: it passes through 0.
            lo, hi = cursor, nxt
            for _ in range(60):
                if (hi - lo) <= timedelta(seconds=1):
                    break
                mid = lo + (hi - lo) / 2
                if (metric(lo) < 0) != (metric(mid) < 0):
                    hi = mid
                else:
                    lo = mid
            return lo + (hi - lo) / 2
        prev, cursor = cur, nxt
    raise RuntimeError(f"no {planet} station found in [{start}, {deadline}]")


def graha_entry(lon: float) -> dict:
    """Fixture record using the browser engine's own arithmetic."""
    return {
        "longitude": round(lon, 6),
        "signIndex": int(lon // 30),
        "nakshatraIndex": int(lon // NAK_SPAN),
        "pada": int((lon % NAK_SPAN) // PADA_SPAN) + 1,
    }


def make_entry(dt: datetime) -> dict:
    return {"isoUtc": iso(dt), "grahas": {g: graha_entry(lon) for g, lon in positions(dt).items()}}


def build_fixture() -> tuple[list[dict], list[str]]:
    entries: list[dict] = []
    notes: list[str] = []
    today = utc(2026, 12, 1)

    # --- Sign ingresses: ~6 h before and ~6 h after, for Sun, Moon, Mars -----
    # Sun: the Capricorn ingress around the solstice is the canonical one.
    sun_ingress = find_ingress("Sun", utc(2026, 12, 15), utc(2027, 1, 10))
    # Moon: Moon changes signs every ~2.5 days; take the next ingress after
    # today so the fixtures stay meaningful relative to "now".
    moon_ingress = find_ingress("Moon", today, today + timedelta(days=6))
    # Mars: next ingress after today (Mars ingresses are weeks apart; widen
    # the window until one is found).
    mars_ingress = None
    cursor = today
    while mars_ingress is None:
        try:
            mars_ingress = find_ingress("Mars", cursor, cursor + timedelta(days=45))
        except RuntimeError:
            cursor += timedelta(days=45)

    for name, instant in (("Sun", sun_ingress), ("Moon", moon_ingress), ("Mars", mars_ingress)):
        before = make_entry(instant - timedelta(hours=6))
        after = make_entry(instant + timedelta(hours=6))
        entries.extend([before, after])
        notes.append(
            f"{name} ingress {iso(instant)}: entries {before['isoUtc']} / {after['isoUtc']}"
        )

    # --- Moon nakshatra boundary: one entry ~6 h before, one ~6 h after -----
    nak_boundary = find_nakshatra_boundary("Moon", today, today + timedelta(days=2))
    entries.append(make_entry(nak_boundary - timedelta(hours=6)))
    entries.append(make_entry(nak_boundary + timedelta(hours=6)))
    notes.append(f"Moon nakshatra boundary {iso(nak_boundary)}: +/- 6 h entries")

    # --- Slow-planet retrograde station: Saturn or Jupiter, whichever comes
    #     first; entries ~1 day on each side (within ~1 day of the station) --
    station_planet = None
    station_instant = None
    cursor = today
    deadline = today + timedelta(days=400)
    for planet in ("Saturn", "Jupiter"):
        try:
            station_planet, station_instant = planet, find_station(planet, cursor, deadline)
            break
        except RuntimeError:
            continue
    if station_instant is None:
        raise RuntimeError("no Saturn or Jupiter station within a year of today")
    entries.append(make_entry(station_instant - timedelta(days=1)))
    entries.append(make_entry(station_instant + timedelta(days=1)))
    notes.append(
        f"{station_planet} station {iso(station_instant)}: entries 1 day either side"
    )

    # --- Three ordinary dates: past, near today, 2030 -----------------------
    ordinary = [utc(2024, 3, 21, 6), today + timedelta(hours=12), utc(2030, 7, 4, 18)]
    for dt in ordinary:
        entries.append(make_entry(dt))
    notes.append("ordinary dates: 2024-03-21T06Z, today+12h, 2030-07-04T18Z")

    entries.sort(key=lambda e: e["isoUtc"])
    return entries, notes


def main() -> None:
    entries, notes = build_fixture()
    assert len(entries) >= 12, f"coverage too small: {len(entries)}"

    FIXTURE_PATH.parent.mkdir(parents=True, exist_ok=True)
    # Bare array per the gate's fixture contract; convention notes live in the
    # test file header (frontend/lib/moon-transit-engine.accuracy.test.ts).
    FIXTURE_PATH.write_text(json.dumps(entries, indent=2) + "\n")

    for note in notes:
        print(note)
    print(f"wrote {len(entries)} entries -> {FIXTURE_PATH}")


if __name__ == "__main__":
    main()
