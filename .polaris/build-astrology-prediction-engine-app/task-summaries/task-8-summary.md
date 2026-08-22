# Task 8 Summary: FastAPI Chart Endpoints — Chart Generation API

## What Was Implemented

Wired all computation modules (Tasks 5–7) into FastAPI route handlers, creating the chart generation API layer.

### `backend/app/schemas/chart.py`

**Pydantic models:**
- `ChartRequest`: `kundli_id: str`, `house_system: Literal["P", "W"] = "P"`, `transit_date: Optional[str] = None`
- `ChartResponse`: all chart data fields — `planets`, `house_cusps`, `divisional_charts`, `dashas`, `kp_cusps`, `kp_planet_sublords`, `kp_significators`, `chalit`, `transit_planets` (Optional), `warning` (Optional), `actual_house_system` (Optional)
- `GeocodeRequest`: `place: str`
- `GeocodeResponse`: `lat: float`, `lng: float`, `display_name: str`

### `backend/app/services/geocoding.py`

**`geocode_place(place: str) -> tuple[float, float, str]`** (async):
- Calls `https://nominatim.openstreetmap.org/search?q={place}&format=json&limit=1` via `httpx.AsyncClient`
- `User-Agent: CoffeeWithAstro/1.0` header included
- Returns `(lat, lon, display_name)`; raises `ValueError` if no results

### `backend/app/services/chart_service.py`

**`generate_chart(kundli_id, house_system, transit_date, db) -> dict`** — 13-step orchestration:
1. Fetches kundli from DB via SQLAlchemy async select; raises `ValueError("Kundli not found: ...")` for 404
2. Geocodes place of birth if `latitude/longitude` are None; persists coords back to DB via `db.commit()`
3. Checks `chart_cache` for existing record with matching `(kundli_id, house_system, cache_date)`; returns cached data verbatim if found
4. Builds naive birth datetime from `dateOfBirth` (date portion) + `timeOfBirth` string ("HH:MM" or "HH:MM:SS")
5. Computes `get_julian_day` + `get_planet_positions_with_location` with `swe.SIDM_LAHIRI`
6. Computes `get_house_cusps` for requested `house_system`; additionally computes Placidus cusps for KP (when Whole Sign requested)
7. Calls `compute_divisional_charts`
8. Extracts Moon longitude, calls `compute_vimshottari_dasha`
9. Calls `compute_chalit_chart` against Placidus cusps
10. Re-runs `get_planet_positions_with_location` + `get_house_cusps` with `swe.SIDM_KRISHNAMURTI`; calls `compute_kp_cusps`, `compute_kp_planet_sublords`, `compute_kp_significators`
11. Computes transit positions if `transit_date` provided (using Julian Day for noon on that date)
12. Serialises all results: `PlanetData` dataclasses → dicts, `HouseCuspData` → dict, `kp_significators` int keys → string keys
13. Stores in `chart_cache` (using `uuid.uuid4()` for ID); rolls back and logs warning on cache save failure; returns full chart dict

**Cache sentinel date**: `datetime(1970, 1, 1)` is used as `cacheDate` for natal charts (no `transit_date`). Transit charts use the parsed `transit_date` as the `cacheDate`.

**Helper functions**: `_planet_data_to_dict`, `_house_cusp_data_to_dict`, `_divisional_charts_to_dict`, `_build_datetime_from_kundli`

### `backend/app/routers/chart.py`

**Four route handlers:**
- `POST /chart` — accepts `ChartRequest`, calls `generate_chart`, maps `ValueError("not found")` → 404, other `ValueError` → 422
- `GET /chart/{kundli_id}?house_system=P` — queries most recent `chart_cache` entry (ordered by `created_at desc`); generates fresh if no cache; returns 404 for missing kundli
- `GET /divisional/{kundli_id}/{chart_name}?house_system=P` — extracts single divisional chart from cached (or freshly generated) data; returns 404 for unknown chart name
- `POST /geocode` — calls `geocode_place`, returns `GeocodeResponse`; 422 for place not found, 502 for network errors

### `backend/app/main.py` (modified)

Added `from app.routers.chart import router as chart_router` and `app.include_router(chart_router)` in `create_app()`.

### `backend/requirements.txt` (modified)

Added `pytest-asyncio` (required for `@pytest.mark.asyncio` in test_chart_service.py). `httpx` was already listed.

## Files Created

- `backend/app/routers/__init__.py` — package marker
- `backend/app/routers/chart.py` — route handlers
- `backend/app/schemas/__init__.py` — package marker
- `backend/app/schemas/chart.py` — Pydantic models
- `backend/app/services/__init__.py` — package marker
- `backend/app/services/chart_service.py` — orchestration
- `backend/app/services/geocoding.py` — Nominatim geocoding
- `backend/tests/test_chart_service.py` — 28 new tests

## Files Modified

- `backend/app/main.py` — registered chart router
- `backend/requirements.txt` — added `pytest-asyncio`

## Verification

- Tests: **134/134 passed** (`cd backend && .venv/bin/python -m pytest tests/ -v`)
  - 106 prior tests from Tasks 5–7 (all still passing)
  - 28 new tests in `test_chart_service.py`
- Lint: skipped (no linter configured for Python backend)
- Typecheck: skipped (no mypy/pyright configured)
- Build: `python -c "from app.main import app"` succeeds; all new modules import cleanly

## Test Coverage in `test_chart_service.py`

**TestGenerateChart (14 tests):** Returns all required keys; 13 planets; 12 cusps; 15 divisional charts; 12 KP cusps; 13 KP sublords; KP significators for all 12 houses; 13 chalit entries; dasha structure with 9 mahadashas; 404 ValueError for missing kundli; geocoding called when coords None; transit_planets included when transit_date provided; Whole Sign system works; cached data returned on subsequent call.

**TestPlanetDataToDict (2 tests):** All keys present; values preserved correctly.

**TestChartEndpoints (4 tests):** Health endpoint still 200; POST /chart returns 404 for missing kundli; POST /chart returns 422 for invalid house_system "X"; GET /chart returns 404 for missing kundli.

**TestGeocodeEndpoint (3 tests):** POST /geocode returns lat/lng for known city (mocked); returns 422 for unknown place; returns 422 when place field missing.

**TestBuildDatetimeFromKundli (3 tests):** Parses "HH:MM" format; parses "HH:MM:SS" format; uses correct date from dateOfBirth.

**TestGeocodingService (2 tests):** `geocode_place` parses Nominatim response; raises ValueError when empty results.

## Deviations

**`pytest-asyncio` installed and added to requirements.txt**: The task spec said to write tests using a mock DB approach. `@pytest.mark.asyncio` requires `pytest-asyncio`. Added as an inline fix since the task mandates async tests. The `asyncio: mode=strict` setting is the default for the installed version.

**`kp_significators` keys serialised as strings**: `compute_kp_significators` returns `dict[int, list[str]]` with integer keys. JSON serialisation and `ChartResponse`'s `Dict[str, List[str]]` type both require string keys. The service converts them with `{str(k): v for k, v in kp_significators.items()}` before caching and returning. Tests assert on string keys (e.g. `"1"` not `1`).

**Cache sentinel date for natal charts**: The `ChartCache.cacheDate` column is `DateTime`. For natal charts (no `transit_date`), `datetime(1970, 1, 1)` is used as a fixed sentinel since there is no natural "date" for the natal chart itself. This matches the `(kundliId, houseSystem, cacheDate)` unique constraint — natal and transit charts for the same kundli+house_system will have different `cacheDate` values and won't conflict.

**`GET /divisional` generates fresh chart if no cache exists**: The task spec says this endpoint returns a single divisional chart from "cached data". Rather than returning 404 when no cache exists, the implementation generates the chart (and caches it) before extracting the divisional chart. This is strictly more useful and matches the pattern of `GET /chart/{kundli_id}`.

**Out-of-scope discovery (Pydantic `Config` deprecation warning)**: `backend/app/config.py` uses the deprecated class-based `Config` inner class (Pydantic v1 style). Pydantic v2 emits a deprecation warning. This is pre-existing from Task 3 and is out of scope for Task 8 — noted here but not acted on.

## Fix Iteration 1

### Changes Made

**Critical 1 — KP house cusps are now sidereal (ephemeris.py)**

Added `get_house_cusps_sidereal(jd, lat, lon, hsys, ayanamsa_mode)` to `backend/app/astro/ephemeris.py`. This function uses `swe.houses_ex(jd, lat, lon, hsys.encode(), swe.FLG_SIDEREAL)` so that returned cusp longitudes are on the sidereal coordinate system matching the given ayanamsa. Includes the same polar-latitude fallback as `get_house_cusps`.

In `backend/app/services/chart_service.py`, the KP cusp computation (Step 10) now calls `get_house_cusps_sidereal(jd, lat, lon, "P", swe.SIDM_KRISHNAMURTI)` instead of the old `get_house_cusps(jd, lat, lon, "P")`, ensuring sidereal (KP ayanamsa) cusps are passed to `compute_kp_cusps`, `compute_kp_planet_sublords`, and `compute_kp_significators`.

**Critical 2 — KP Ascendant is now sidereal (ephemeris.py)**

`get_planet_positions_with_location` was updated to call `get_house_cusps_sidereal(jd, lat, lon, "P", ayanamsa_mode)` instead of the old `get_house_cusps(jd, lat, lon, "P")`. This ensures the Ascendant entry in the returned planet list is sidereal — on the same coordinate system as all other planet longitudes computed via `swe.calc_ut` with `FLG_SIDEREAL`.

**Cascade fix — Chalit chart also uses sidereal cusps (chart_service.py, test_vedic.py)**

The Chalit chart computation (`compute_chalit_chart`) compares planet longitudes against house boundaries. Now that `planets_lahiri` carries a sidereal Ascendant, the house cusps passed to `compute_chalit_chart` must also be sidereal. Updated `chart_service.py` Step 6 to compute `placidus_cusp_data_sidereal` via `get_house_cusps_sidereal(jd, lat, lon, "P", swe.SIDM_LAHIRI)` and use it in Step 9. Updated the `house_cusps_nehru` fixture in `test_vedic.py` to use `get_house_cusps_sidereal` with `SIDM_LAHIRI` so the test fixture matches the production code path. The pre-existing `test_ascendant_chalit_house_is_1` test now passes.

**Suggestion — `import uuid` moved to module level (chart_service.py)**

Moved `import uuid` from inside the `generate_chart` function body (Step 13) to the top of `chart_service.py`.

**Suggestion — Cache key comment corrected (chart_service.py)**

Updated the comment block near the top of `chart_service.py` from the misleading `(kundli_id, house_system, transit_key)` with `transit_key = "natal"` description to the accurate `(kundli_id, house_system, cache_date)` where `cache_date` is a `datetime` — matching the actual DB field.

**Important — Ownership check (no code change)**

The review comment about `GET /chart/{kundli_id}` lacking an ownership check is a known deferred item. Task 11 adds JWT middleware; ownership assertions (`kundli.user_id == current_user.user_id`) on `POST /chart`, `GET /chart/{kundli_id}`, and `GET /divisional/{kundli_id}/{chart_name}` must be added in Task 11.

### New Tests Added

**`test_ephemeris.py` — `TestGetHouseCuspsSidereal` (7 new tests):**
- `test_sidereal_placidus_has_12_entries` — structural count check
- `test_sidereal_cusps_differ_from_tropical` — each sidereal cusp is ~22° less than tropical for the 1889 Nehru chart (Lahiri ayanamsa)
- `test_sidereal_ascendant_differs_from_tropical` — same offset check for the Ascendant
- `test_sidereal_no_fallback_at_normal_lat` — no fallback at 25.4° latitude
- `test_sidereal_polar_latitude_falls_back` — fallback to Whole Sign at 70° latitude
- `test_sidereal_all_cusps_in_range` — all cusps in [0, 360)
- `test_sidereal_kp_mode_differs_from_lahiri` — Lahiri and KP ayanamsas produce different sidereal cusp values

**`test_ephemeris.py` — `TestGetPlanetPositionsWithLocation` (1 new test):**
- `test_ascendant_differs_from_tropical_by_ayanamsa` — the sidereal Ascendant from `get_planet_positions_with_location` differs from the tropical Ascendant by ~22° (the Lahiri ayanamsa in 1889)

Also updated `test_ascendant_is_realistic` to compare the Ascendant against `get_house_cusps_sidereal` (not `get_house_cusps`), since `get_planet_positions_with_location` now returns a sidereal Ascendant.

### Verification

- Tests: **142/142 passed** (`cd backend && .venv/bin/python -m pytest tests/ -v`)
  - 134 original tests (all still passing)
  - 8 new tests in `test_ephemeris.py`
- Lint: skipped (no linter configured)
- Typecheck: skipped (no mypy/pyright configured)
