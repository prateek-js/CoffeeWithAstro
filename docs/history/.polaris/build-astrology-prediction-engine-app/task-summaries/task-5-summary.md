# Task 5 Summary: Ephemeris Core — Planetary Positions + House Cusps

## What Was Implemented

Created the core pyswisseph wrapper module and constants file for the astrology backend.

### `backend/app/astro/constants.py`
- `PLANET_IDS`: dict mapping planet names to pyswisseph body constants (Sun=0 through Pluto=9, Rahu=TRUE_NODE=11)
- `PLANET_NAMES_ORDERED`: ordered list of the 13 standard bodies (Sun, Moon, Mercury, Venus, Mars, Jupiter, Saturn, Rahu, Ketu, Uranus, Neptune, Pluto, Ascendant)
- `SIGN_NAMES`: 12 zodiac sign names indexed 0–11 (Aries through Pisces)
- `NAKSHATRA_NAMES`: 27 nakshatra names indexed 0–26 (Ashwini through Revati)
- `VARGA_DIVISORS`: 15 divisional chart divisors for the D1–D60 classical set

### `backend/app/astro/ephemeris.py`
- `PlanetData` dataclass: holds planet_id, name, longitude, sign_index, sign_name, degree_in_sign, nakshatra_index, nakshatra_name, pada, retrograde, speed
- `HouseCuspData` dataclass: holds cusps (12 entries), ascendant, mc, house_system, fallback flag
- `get_julian_day(dt, lat, lon) -> float`: converts UTC datetime to JD using `swe.julday`; normalises timezone-aware datetimes to UTC; lat/lon accepted for API symmetry but not used (UT-only conversion)
- `get_planet_positions(jd, ayanamsa_mode) -> list[PlanetData]`: computes sidereal positions for 13 bodies using `swe.FLG_SIDEREAL | swe.FLG_SWIEPH | swe.FLG_SPEED`; calls `swe.set_sid_mode(ayanamsa_mode)` before computation; Rahu uses `swe.TRUE_NODE`; Ketu = (Rahu + 180°) % 360; Ascendant is a 0° placeholder (planet_id = -1) — callers with location should use `get_planet_positions_with_location`
- `get_planet_positions_with_location(jd, ayanamsa_mode, lat, lon) -> list[PlanetData]`: delegates to `get_planet_positions` then overwrites the Ascendant entry with the real value from `get_house_cusps`
- `get_house_cusps(jd, lat, lon, hsys) -> HouseCuspData`: calls `swe.houses()` with byte-encoded hsys; detects `abs(lat) > 66` and falls back to Whole Sign when Placidus is requested at polar latitudes; also catches any pyswisseph exception during Placidus computation and falls back gracefully; sets `fallback=True` in both cases
- `_build_planet_data(planet_id, name, longitude, speed)`: private helper that derives sign_index, sign_name, degree_in_sign, nakshatra_index (via `swe.split_deg` with `SPLIT_DEG_NAKSHATRA`), nakshatra_name, pada (`int(deg_in_naks / _PADA_SPAN) + 1` clamped 1–4), and retrograde (speed < 0)

### `backend/tests/test_ephemeris.py`
37 pytest tests covering:
- `TestGetJulianDay` (3 tests): returns float, reasonable JD range for 1889, timezone-aware vs naive equivalence
- `TestGetPlanetPositionsStructure` (10 tests): 13 entries, all sign_index 0–11, all nakshatra_index 0–26, all pada 1–4, longitude range, degree_in_sign range, sign_name consistency, nakshatra_name consistency, all 13 names present, retrograde is bool, speed is float
- `TestGetPlanetPositionsKnownValues` (5 tests): Sun in Scorpio for Nehru's chart, Ketu = Rahu + 180°, Rahu/Ketu in opposite signs, Sun not retrograde, Ascendant placeholder behavior
- `TestGetPlanetPositionsWithLocation` (2 tests): realistic Ascendant longitude, still 13 entries
- `TestGetHouseCuspsStructure` (10 tests): 12 cusps for Placidus, 12 for Whole Sign, no fallback at normal lat, polar fallback to Whole Sign, Whole Sign stays Whole Sign, ascendant in range, MC in range, all cusps in range, ascendant = cusp 1, polar fallback still 12 cusps
- `TestConstants` (6 tests): 12 sign names, 27 nakshatra names, 13 planet names, 15 varga divisors, known nakshatra names, known sign names

Reference chart: Jawaharlal Nehru (1889-11-14 23:36 LMT, Allahabad, India, lat=25.4358°N, lon=81.8463°E), converted to UT (~18:08:37 UT). Sun confirmed in Scorpio (sign_index=7) at ~210.5° sidereal longitude with Lahiri ayanamsa.

## Files Modified

- `backend/app/astro/__init__.py` — created: empty package marker
- `backend/app/astro/constants.py` — created: planet IDs, sign names (12), nakshatra names (27), varga divisors for D1–D60
- `backend/app/astro/ephemeris.py` — created: `get_julian_day`, `get_planet_positions`, `get_planet_positions_with_location`, `get_house_cusps`, `PlanetData`, `HouseCuspData`, `_build_planet_data`
- `backend/tests/__init__.py` — created: empty package marker for tests directory
- `backend/tests/test_ephemeris.py` — created: 37 pytest tests for ephemeris module
- `backend/requirements.txt` — modified: added `pytest` dependency

## Verification

- Tests: passed — 37/37 tests pass (`pytest tests/test_ephemeris.py -v`)
- Lint: skipped (no linter configured for Python backend)
- Typecheck: skipped (no mypy/pyright configured)
- Build: passed — `python -c "from app.main import app"` succeeds; `from app.astro.ephemeris import ...` succeeds; `from app.astro.constants import ...` succeeds

## Deviations

**`get_planet_positions` uses a placeholder Ascendant**: The function signature `get_planet_positions(jd, ayanamsa_mode)` has no lat/lon parameters (matching the task spec). Since the Ascendant requires lat/lon from `swe.houses()`, the base function sets Ascendant longitude to 0° with planet_id=-1 as a placeholder. A companion function `get_planet_positions_with_location(jd, ayanamsa_mode, lat, lon)` is provided that calls the base function then overwrites the Ascendant with the real value from `get_house_cusps`. This is consistent with the task's design: the chart service (Task 8) coordinates planet positions with house cusp computation and will use the location-aware variant.

**`pytest` added to `requirements.txt`**: The test file requires pytest but it was not listed in requirements. Added as an inline fix since the task spec mandates tests.

**Polar latitude fallback catches exceptions too**: The task spec says to detect `abs(lat) > 66` and fall back. The pyswisseph implementation can also throw at edge latitudes just below 66° (e.g. 65.9°). Added a try/except around the Placidus `swe.houses()` call to gracefully fall back to Whole Sign for any exception, not just the latitude check. This is a more robust implementation within the same fallback approach.

## Fix Iteration 1

## Findings Addressed
- **Critical 1 — Planet output order inconsistency**: Fixed `get_planet_positions` to insert Ketu immediately after Rahu in the iteration loop, so the output list order `[Sun, Moon, Mercury, Venus, Mars, Jupiter, Saturn, Rahu, Ketu, Uranus, Neptune, Pluto, Ascendant]` now exactly matches `PLANET_NAMES_ORDERED`. Added a new test `test_planet_output_order_matches_planet_names_ordered` that asserts the full list of names in order (not just set membership), so this is caught if it regresses.
- **Critical 2 — Misleading docstring**: Replaced the false "Ascendant is derived from `swe.houses()`" description with accurate text stating the Ascendant entry carries `longitude=0.0` (placeholder) and that callers needing a real Ascendant must call `get_planet_positions_with_location` instead.
- **Important 1 — Unused import**: Removed `field` from the `from dataclasses import dataclass, field` import; only `dataclass` is used.
- **Important 2 — Moon reference test**: Added `test_moon_in_cancer_ashlesha` to `TestGetPlanetPositionsKnownValues`. Asserts Moon `sign_index=3` (Cancer), `sign_name='Cancer'`, `nakshatra_index=8` (Ashlesha), and `nakshatra_name='Ashlesha'` against Nehru's reference chart at ~108.15° sidereal longitude (Lahiri ayanamsa).

## Files Modified
- `backend/app/astro/ephemeris.py` — removed unused `field` import; corrected `get_planet_positions` docstring for Ascendant; fixed planet output order so Ketu is inserted right after Rahu inside the main iteration loop
- `backend/tests/test_ephemeris.py` — added `test_planet_output_order_matches_planet_names_ordered` (order assertion) and `test_moon_in_cancer_ashlesha` (Moon sign + nakshatra reference assertions)

## Verification
- Tests: passed — 39/39 (`cd backend && .venv/bin/python -m pytest tests/test_ephemeris.py -v`)
- Lint: skipped (no linter configured for Python backend)
- Typecheck: skipped (no mypy/pyright configured)
- Build: skipped (module import verified implicitly by test run)
