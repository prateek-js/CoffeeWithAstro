# Task 8 Review — Iteration 1

## Verdict
REQUEST_CHANGES

## Summary
Task 8 wires all computation modules into four FastAPI route handlers (`POST /chart`, `GET /chart/{kundli_id}`, `GET /divisional/{kundli_id}/{chart}`, `POST /geocode`) with caching, geocoding, and serialisation. The structure, routing, and most orchestration is correct. However, the KP computation path in `chart_service.py` passes **tropical** house-cusp longitudes to functions that contractually expect **sidereal (Krishnamurti ayanamsa)** values, producing astronomically incorrect KP cusp sublords, planet sublord for the Ascendant, and KP significator occupancy assignments. All 134 tests pass but none verify numerical correctness of KP outputs, so the bug is not caught by the test suite.

## Verification
- Tests: **PASS** — 134/134 passed, 1 deprecation warning (pre-existing Pydantic v1-style `Config` in `config.py`, out of scope for Task 8)
- Lint: NOT_RUN (no linter configured)
- Typecheck: NOT_RUN (no mypy/pyright configured)
- Build: PASS — `python -c "from app.main import app"` succeeds per task summary

## Requirements Check

| # | AC | Status | Evidence |
|---|----|--------|----------|
| 1 | `POST /chart` returns unified `ChartResponse` with all required fields (`planets`, `house_cusps`, `divisional_charts`, `dashas`, `kp_cusps`, `kp_planet_sublords`, `kp_significators`, `chalit`, `transit_planets` when `transit_date` provided) | Met | `ChartResponse` schema and `generate_chart` produce all listed keys; test `test_generate_chart_returns_all_required_keys` confirms. |
| 2 | Chart result cached; subsequent identical requests return cached data | Met | `generate_chart` checks `ChartCache` keyed on `(kundli_id, house_system, cache_date)` before computing; test `test_generate_chart_returns_cached_on_second_call` confirms. |
| 3 | `POST /geocode` proxies Nominatim correctly; `User-Agent` header included | Met | `geocoding.py` sets `User-Agent: CoffeeWithAstro/1.0`; correct Nominatim URL with `q`, `format=json`, `limit=1` params. |
| 4 | `GET /chart/{kundli_id}?house_system=P` returns most recently cached chart | Met | Router queries `ChartCache` with `order_by(desc(ChartCache.created_at)).limit(1)`; generates fresh if none. |
| 5 | Polar-latitude warning returned when Placidus falls back | Met | `chart_service.py:288-290` sets `warning: "placidus_fallback"` and `actual_house_system: "W"` when `house_cusp_data.fallback` is True. |
| 6 | Proper 404/422 error codes | Met | `ValueError("not found")` → 404; other `ValueError` → 422; Pydantic literal validation → 422; network error → 502. |

## Findings

### Critical

**`backend/app/services/chart_service.py:243` — KP house cusps are tropical, not KP sidereal**

`get_house_cusps(jd, lat, lon, "P")` calls `swe.houses()` which always returns **tropical** (ecliptic) longitudes. The function has no `ayanamsa_mode` parameter and never calls `swe.houses_ex(..., swe.FLG_SIDEREAL)`. The resulting `kp_cusp_data.cusps` list holds tropical longitudes.

These tropical values are then passed to:
1. `compute_kp_cusps(kp_cusp_data)` (line 245) — which passes each tropical cusp longitude directly to `get_kp_sublord()`, which expects sidereal longitudes indexed from 0° Ashwini. For a 2000-01-01 chart the first cusp tropical longitude is ~102.7° but its sidereal KP value is ~79.0°. `get_kp_sublord(102.7)` returns `star_lord=Saturn, sub_lord=Mars` while the correct sidereal lookup returns `star_lord=Rahu, sub_lord=Moon` — completely wrong sublords.
2. `compute_kp_significators(kp_cusps, planets_kp, kp_cusp_data)` (line 247) — uses `kp_cusp_data.cusps` as house boundary ranges and compares them against **sidereal** `planets_kp` longitudes. Mixing coordinate systems produces wrong occupant assignments for every house, cascading into wrong significator lists.

Magnitude of error: ~22–24° (the KP ayanamsa value), which typically shifts a planet's entire nakshatra attribution.

The fix requires `get_house_cusps` (or a new KP-specific variant) to return sidereal cusps via `swe.houses_ex(jd, lat, lon, b"P", swe.FLG_SIDEREAL)` when sidereal output is needed. This is a change to `backend/app/astro/ephemeris.py` — the chart service itself just needs to call the correct variant.

Note: this root cause also existed as a latent defect in Task 5 (`get_planet_positions_with_location` replaces the Ascendant with a tropical longitude from `get_house_cusps`). In the KP path the Ascendant entry in `planets_kp` therefore also carries a tropical longitude, producing a wrong Ascendant sublord in `kp_planet_sublords`.

**Why tests do not catch this**: `test_kp.py` constructs synthetic `HouseCuspData` with cusps at 0°, 30°, 60° … These happen to be equivalent in both tropical and sidereal at epoch 0°, so the structural tests pass. `test_chart_service.py` only verifies entry count (12 KP cusps, 13 sublords, 12 significators), not that any sublord value is correct.

---

**`backend/app/services/chart_service.py:241` — Ascendant in `planets_kp` carries a tropical longitude**

`get_planet_positions_with_location(jd, swe.SIDM_KRISHNAMURTI, lat, lon)` internally calls `get_house_cusps(jd, lat, lon, "P")` and overwrites the Ascendant placeholder with `house_data.ascendant` — which is tropical. All other planets in `planets_kp` are correctly computed sidereal via `swe.calc_ut` with `SEFLG_SIDEREAL | SIDM_KRISHNAMURTI`. The Ascendant alone is tropical, so `compute_kp_planet_sublords(planets_kp)` will return the wrong sublord for the Ascendant.

This is the same root cause as the finding above (Task 5's `get_planet_positions_with_location` does not have a sidereal path for the Ascendant). It manifests in the Task 8 KP orchestration because Task 8 is the first caller that actually needs sidereal house position data. Fixing the `get_house_cusps` variant (see above) and updating `get_planet_positions_with_location` to accept an optional sidereal flag will resolve both findings simultaneously.

### Important

**`backend/app/services/chart_service.py` — No ownership check on `GET /chart/{kundli_id}`**

`GET /chart/{kundli_id}` queries `ChartCache` and `Kundli` by `kundli_id` alone. There is no check that the requesting user owns the kundli. Any caller who knows (or guesses) a `kundli_id` UUID can retrieve another user's full birth chart.

The plan defers all authentication to Task 11 (JWT middleware), so the absence of a JWT guard is expected at this task boundary. However, once Task 11 wires up `get_current_user`, every chart endpoint must add an ownership assertion: `kundli.user_id == current_user.user_id` before returning data. This must be added in Task 11 or Task 8 will remain a BOLA (Broken Object Level Authorization / OWASP API Security Top 10 #1) vulnerability in production.

**Flag for Task 11**: `POST /chart`, `GET /chart/{kundli_id}`, and `GET /divisional/{kundli_id}/{chart_name}` all need the ownership guard. `POST /geocode` does not return kundli data and is lower risk.

### Suggestions

- **`backend/app/services/chart_service.py:174-176`** — `transit_date` is parsed with a manual `split("-")` → `int()` chain in two separate places (step 3 for cache key, step 11 for transit JD). Both could be replaced with `datetime.date.fromisoformat(transit_date)` which validates the format more robustly and eliminates the duplicate parsing. The `ChartRequest` schema could also add a `date` type validator for `transit_date` to catch malformed strings at the Pydantic layer before they reach the service.

- **`backend/app/services/chart_service.py:297`** — `import uuid` is inside the function body (step 13). Move it to the module-level imports at the top of the file for consistency and to avoid repeated import overhead on cache writes.

- **`backend/app/services/chart_service.py`** — The `transit_key` variable (line 171) is computed but only used in log messages (lines 193 and 306). It is never used as a DB query parameter (the DB query uses `cache_dt` instead). The variable name and comment suggest it was intended as the in-memory cache key but that concept was not used. The comment block at lines 40-43 says the key is `(kundli_id, house_system, transit_key)` — this is slightly misleading since the actual DB key uses `cache_date` (a `datetime`) not the string `"natal"`. The comment should be updated or removed to avoid confusion for future readers.

- **`backend/app/astro/kp_table.py` (Task 7 pre-existing, noted because it affects Task 8 outputs)** — The plan specifies 249 KP table entries; the implementation has 243. The standard KP sublord table is 249 entries: 27 nakshatras × 9 sub-lords = 243 base, but the canonical published table by Krishnamurti has 249 because six nakshatras have an additional fractional sub-division at their boundary. The test in `test_kp.py` was written to assert 243, masking the discrepancy. This pre-dates Task 8 and should be addressed with the Task 7 fix cycle, but it means KP sublord lookups near nakshatra boundaries may be off even after the sidereal cusp fix above.
