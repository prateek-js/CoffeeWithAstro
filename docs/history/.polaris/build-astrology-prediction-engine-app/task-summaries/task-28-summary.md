# Task 28 Summary: Backend — Daily Brew Deterministic Profile Engine + API

## What Was Implemented

Implemented the Daily Brew deterministic profile engine and its API, extending Task 6's Vimshottari Dasha computation and Task 5's planet positions (both consumed via Task 8's `generate_chart` orchestration) — no AI call, no token quota consumed, following the same ownership-check-then-delegate pattern Task 27 (`synastry.py`) established for a per-kundli, per-user endpoint.

- **`backend/app/astro/hora.py`** (NEW) — classical planetary hour (Hora) module:
  - `HORA_CHALDEAN_ORDER` (7-planet Chaldean sequence: Saturn, Jupiter, Mars, Sun, Venus, Mercury, Moon) and `WEEKDAY_RULERS` (Python `weekday()` index → ruling planet, e.g. Monday→Moon, Sunday→Sun).
  - `get_current_hora(now, lat, lon) -> HoraInfo` — finds the sunrise bracketing `now` via `swe.rise_trans`, divides the day into 12 day-Horas (sunrise→sunset) and 12 night-Horas (sunset→next sunrise), each ruled by the next planet in Chaldean order starting from the weekday's ruler, and returns the Hora active at `now`.
  - `get_next_auspicious_window(planet, now, lat, lon, search_days=8) -> HoraWindow` — scans forward (starting with today) for the next Hora window ruled by the requested planet, marking `is_current=True` if it is the window containing `now`. Raises `ValueError` for planets outside the classical 7 (i.e. Rahu/Ketu — see design decision below).
  - Circumpolar fallback: if `swe.rise_trans` cannot resolve a sunrise/sunset (`res != 0`, e.g. high-latitude summer/winter), falls back to 24 equal 1-hour UTC slots for that day, still Chaldean-ordered from the weekday ruler, with `is_day` set by wall-clock UTC hour (`6 <= h < 18`) and a `fallback=True` flag surfaced on `HoraInfo`/`HoraWindow` so callers/tests can distinguish real vs. fallback data.
- **`backend/app/services/daily_brew_service.py`** (NEW) — `get_daily_brew_profile(kundli_id, db, now=None) -> DailyBrewProfile`:
  - Calls Task 8's `generate_chart(kundli_id, house_system="P", transit_date=None, db=db)` to get real planet positions and the full Vimshottari dasha tree (raises/propagates `ValueError("Kundli not found: ...")` for a missing kundli).
  - Re-fetches the `Kundli` row (for `latitude`/`longitude`, post-geocoding if `generate_chart` just persisted them for the first time) — see design decision below on why this re-fetch is explicit rather than relying on identity-map reuse.
  - Looks up the real sidereal Sun sign in `SUN_SIGN_ROAST_PROFILES` (roast archetype + flavor notes) and Moon sign in `MOON_SIGN_ENERGY_BLURBS` (energy-weather blurb) — both fixed 12-sign lookup tables, no defaults/fallbacks.
  - `_current_dasha_lords(mahadashas, now)` walks the dasha tree (as produced by `compute_vimshottari_dasha`) to find the Mahadasha/Antardasha active at `now` (date-string lexical comparison, since `start_date`/`end_date` are `"YYYY-MM-DD"` ISO strings); looks the Antardasha lord up in `PLANET_GOVERNOR_LABELS` (9 Vimshottari lords).
  - Calls `hora.get_current_hora(now, lat, lon)` for the current Hora, and `hora.get_next_auspicious_window(target, now, lat, lon)` for the "auspicious window" ruled by the current Antardasha lord — where `target` is looked up through `HORA_CO_RULER` (`Rahu -> Saturn`, `Ketu -> Mars`) since Rahu/Ketu have no Hora of their own in the classical 7-planet sequence.
  - `now` defaults to `datetime.now(timezone.utc)` but is an injectable parameter, mirroring `generate_chart`'s `transit_date` pattern, enabling deterministic fixed-clock tests without a `freezegun`-style dependency (not present in the project).
- **`backend/app/schemas/daily_brew.py`** (NEW) — `DailyBrewResponse(BaseModel)` mirroring every field on `DailyBrewProfile`.
- **`backend/app/routers/daily_brew.py`** (NEW) — `GET /daily-brew/{kundli_id}`: fetches the kundli directly (404 if missing, 403 if `kundli.user_id != user.user_id`, matching `synastry.py`'s router-level ownership check), then calls `get_daily_brew_profile`, mapping a `ValueError` whose message contains "not found" to 404 and any other `ValueError` to 422.
- **`backend/app/main.py`** (MODIFIED) — imported and registered `daily_brew_router`.
- **`backend/tests/test_daily_brew.py`** (NEW) — see Testing section below.

## Files Modified

- `backend/app/astro/hora.py` — NEW
- `backend/app/services/daily_brew_service.py` — NEW
- `backend/app/schemas/daily_brew.py` — NEW
- `backend/app/routers/daily_brew.py` — NEW
- `backend/app/main.py` — MODIFIED (added `daily_brew_router` import + `app.include_router(daily_brew_router)`)
- `backend/tests/test_daily_brew.py` — NEW

## Testing

Task 28's `Testing:` line specifies: "unit — pytest fixing the system clock and asserting the returned Hora/Antardasha lord matches the expected classical sequence for a known birth chart and known test timestamp." `backend/tests/test_daily_brew.py` follows this and the repo's existing pytest/pytest-asyncio conventions (`@pytest.mark.asyncio`, `AsyncMock`-based call-count-indexed DB mocking as in `test_chart_service.py`/`test_synastry.py`, `TestClient(app, raise_server_exceptions=False)` for endpoint tests). "Fixing the system clock" is done via the injectable `now` parameter rather than a clock-mocking library (no `freezegun` in `requirements.txt`), consistent with how `generate_chart`'s `transit_date` parameter is already tested elsewhere in the suite.

Test classes (26 tests total):
- **`TestHoraSequence`** (8 tests) — ground-truth checks against New Delhi (28.6139, 77.2090) on a fixed, independently-verified date (2026-09-07, confirmed Monday): first day-Hora ruled by the weekday ruler (Moon), second day-Hora follows Chaldean order, first night-Hora continues the cycle from sunset; `get_next_auspicious_window` finds a later same-day window, correctly reports `is_current`, and rejects Rahu/Ketu; circumpolar fallback (80°N, 2026-06-21, confirmed Sunday, where `swe.rise_trans` returns a non-zero result) produces the documented equal-hour slots and still resolves an auspicious window.
- **`TestCurrentDashaLords`** (4 tests) — unit tests for `_current_dasha_lords` against a synthetic 2-Mahadasha fixture: correct Mahadasha + early Antardasha selection, later-Antardasha-within-same-Mahadasha selection, next-Mahadasha-once-crossed selection, and fallback to the last period when `now` is beyond the tree's range.
- **`TestLookupTables`** (4 tests) — completeness checks: all 12 signs present in `SUN_SIGN_ROAST_PROFILES` and `MOON_SIGN_ENERGY_BLURBS`, all 9 Vimshottari lords present in `PLANET_GOVERNOR_LABELS`, both shadow planets present in `HORA_CO_RULER`.
- **`TestGetDailyBrewProfile`** (6 async tests) — service-level tests using the *real* `generate_chart` (not mocked) against a mocked DB session returning Nehru's reference chart (25.4358 N, 81.8463 E; born 1889-11-14 23:36) — the same reference chart `test_chart_service.py`/`test_vedic.py` use. Concrete `now` values were chosen from independently-verified dasha boundaries (e.g. 1955-01-01 → Rahu Mahadasha/Jupiter Antardasha; 1962-06-01 → Rahu/Ketu, exercising the shadow-planet Hora co-ruler mapping to Mars; 1960-01-01 → Rahu/Mercury). Includes a same-calendar-day Hora-advancement test: computes `profile1` at an arbitrary `now`, then re-runs at `profile1.current_hora_end + timedelta(minutes=2)` and asserts `current_hora_planet` changes while Sun/Moon/dasha fields stay identical — a genuine boundary-crossing check using the module's own returned boundary rather than a hand-computed one.
- **`TestDailyBrewEndpoint`** (4 tests) — `TestClient`-based: 404 for a missing kundli, 403 for a non-owner, 200 with a fully mocked `get_daily_brew_profile` returning the complete field set, and 404 when the service raises a "not found" `ValueError`.

## Verification

- **Unit tests (new file)**: `cd backend && .venv/bin/python -m pytest tests/test_daily_brew.py -v` — **26 passed**, all on first run, no assertion adjustments needed.
- **Full backend suite (regression check)**: `cd backend && .venv/bin/python -m pytest tests/ -v` — **405 passed**, 1 pre-existing Pydantic deprecation warning (unrelated to this task, present before these changes). No regressions.
- **Lint**: no linter configured for the Python backend (no `.flake8`/`ruff`/`pylintrc` found in `backend/`) — consistent with prior task summaries' findings; not run.
- **Typecheck**: no `mypy`/`pyright` configuration found in `backend/` — consistent with prior task summaries' findings; not run.
- **Build**: N/A for this FastAPI backend task (no build step beyond the interpreter itself).

Acceptance criteria checked against the implementation:
- `get_daily_brew_profile(kundli_id, db) -> DailyBrewProfile` returns a real-Sun-sign-keyed archetype/flavor-notes lookup, the current Mahadasha/Antardasha lord read from the real dasha tree at "now", and a Moon-sign-derived blurb — confirmed by `TestGetDailyBrewProfile` using the real (unmocked) `generate_chart` against the Nehru reference chart.
- `hora.py` implements the classical planetary hour sequence (7 planets, sunrise-anchored, weekday-ruler-first) and returns the current ruling planet plus the next auspicious window for a given planet — confirmed by `TestHoraSequence`'s ground-truth checks.
- `GET /daily-brew/{kundli_id}` returns 403 if the caller does not own the kundli, 404 if it does not exist — confirmed by `TestDailyBrewEndpoint::test_non_owner_kundli_returns_403` / `test_missing_kundli_returns_404`.
- The profile changes correctly across the calendar day as the current Antardasha/Hora advances — confirmed by `TestGetDailyBrewProfile::test_profile_changes_as_antardasha_advances` and `test_profile_hora_advances_within_the_same_calendar_day` (fixed-clock tests as specified).

## Deviations

- **[design decision]** `HORA_CO_RULER` maps Rahu → Saturn and Ketu → Mars for the "auspicious window" lookup. Rahu and Ketu have no Hora of their own in the classical 7-planet Chaldean sequence, but the current Antardasha lord can legitimately be a shadow planet (Vimshottari includes both). Rather than raising an error or silently omitting the auspicious-window fields when the Antardasha lord is Rahu/Ketu, their traditional classical co-rulers (Rahu ~ Saturn-like/Shani; Ketu ~ Mars-like/Kuja, per standard Jyotish practice) are used as a documented, deterministic substitute. This is documented inline in `daily_brew_service.py` and exercised by `test_profile_maps_shadow_planet_antardasha_to_hora_co_ruler`.
- **[design decision]** `_current_dasha_lords` compares `now.date().isoformat()` against `start_date`/`end_date` as plain strings rather than parsing them to `date` objects first. This is safe and simpler because `compute_vimshottari_dasha` (Task 6, `app/astro/vedic.py`) always emits `"YYYY-MM-DD"` ISO date strings, which sort/compare correctly under plain lexical `<`/`>=` — no parsing round-trip needed.
- **[design decision]** `get_daily_brew_profile` re-fetches the `Kundli` row via a fresh `select` after calling `generate_chart`, rather than relying on SQLAlchemy's session identity map to have already loaded it. This was done for explicitness (the function's only dependency on the row is `latitude`/`longitude`, needed for the Hora computation that `generate_chart` doesn't expose) and to keep the function trivially mockable in tests via call-count-indexed `db.execute` mocks (matching the existing pattern in `test_chart_service.py`), rather than depending on cache/identity-map behavior that differs between a real `AsyncSession` and a test double.
- **[out-of-scope discovery, not acted on]** No new issues were discovered outside this task's scope during implementation. The Task 27/Task 38 BOLA-related security follow-up noted in prior context is unaffected — `daily_brew.py`'s ownership check follows the same explicit `kundli.user_id != user.user_id` pattern `synastry.py` already uses, so it does not introduce a new instance of that gap.

## Fix Iteration 1

## Findings Addressed
- [Critical — UTC-vs-local weekday seeding in `hora.py`]: Added `_local_mean_solar_weekday(jd_ut, lon)` to `backend/app/astro/hora.py`, which shifts the sunrise Julian Day by `lon / 360` days (local mean solar offset) before reading the calendar weekday. `_build_hora_slots` now seeds `WEEKDAY_RULERS` from this local weekday instead of `day_start_dt.weekday()` off the UTC-naive sunrise datetime, and takes a `lon` parameter threaded through from `get_current_hora` / `get_next_auspicious_window`. Verified directly: Tokyo (35.6895, 139.6917) and Sydney (-33.8688, 151.2093) at local Monday midday (2026-09-07 03:00 UTC) now report `weekday_ruler='Moon'` (previously 'Sun'); New Delhi still reports 'Moon'. The same fix was applied to the circumpolar fallback path: `_fallback_hora_slots` now takes `lon` and seeds from the local mean solar weekday at UTC midnight of the slot day. Known residual (documented, inherent to the equal-hour UTC-anchored fallback): the last ~`lon/15` UTC hours of each fallback day cross local midnight and carry the previous day's ruler — acceptable for the coarse circumpolar fallback, not applicable to the sunrise-anchored main path.
- [Important — `_current_dasha_lords` "before first mahadasha" fallback returned the last period]: Refactored the selection loop in `backend/app/services/daily_brew_service.py` into a shared `_select(chapters)` helper used for both Mahadasha and Antardasha levels: in-range match wins; otherwise `now` before `chapters[0]["start_date"]` clamps to the **first** (nearest) period, beyond the last period clamps to the last — matching the docstring contract in both directions. The same fall-through bug existed at the Antardasha level and is fixed by the shared helper.
- [Suggestion — duplicate Kundli fetches in the service]: left as-is (documented tradeoff for test-mockability in the original summary; non-correctness, matches the existing `synastry.py` pattern). Not addressed.

## Files Modified
- `backend/app/astro/hora.py` — new `_local_mean_solar_weekday` helper; `_build_hora_slots(events, lon)` and `_fallback_hora_slots(now, lon)` seed `WEEKDAY_RULERS` from the local mean solar weekday; `get_current_hora` / `get_next_auspicious_window` thread `lon` into both.
- `backend/app/services/daily_brew_service.py` — `_current_dasha_lords` rewritten with a `_select` helper that clamps to the nearest boundary period (first when `now` precedes the range, last when beyond), fixing both the Mahadasha and Antardasha levels.
- `backend/tests/test_daily_brew.py` — added `TestHoraSequence::test_weekday_ruler_uses_local_calendar_date_east_of_utc` (parametrized over Tokyo and Sydney, computing each city's local-Monday sunrise independently via `swe.rise_trans` from Sept 6 UT, since Tokyo/Sydney local Monday sunrise falls on Sept 7 UT) and `TestCurrentDashaLords::test_falls_back_to_first_period_before_tree_range`.

## Verification
- Tests: passed — `pytest tests/test_daily_brew.py -v` → 29 passed (was 26; +2 east-of-UTC regression tests, +1 before-range dasha test); full suite `pytest tests/ -q` → 408 passed, 1 pre-existing Pydantic deprecation warning. Direct execution re-confirmed Tokyo/Sydney/Delhi report `weekday_ruler='Moon'` on local Monday midday, and the circumpolar fallback path works with a non-zero longitude.
- Lint: skipped — no linter configured in `backend/` (verified again; no `.flake8`/`ruff.toml`/`pylintrc`/`pyproject.toml`).
- Typecheck: skipped — no `mypy`/`pyright` configuration in `backend/`.
- Build: N/A — FastAPI backend, no build step.

