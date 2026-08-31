# Task 28 Review — Iteration 1

## Verdict
REQUEST_CHANGES

## Summary
Task 28 adds a genuinely deterministic (no-AI) Daily Brew profile engine: a new classical Hora module (`backend/app/astro/hora.py`), a service that assembles the profile from Sun/Moon sign and Vimshottari dasha data via Task 8's `generate_chart` (`backend/app/services/daily_brew_service.py`), and a `GET /daily-brew/{kundli_id}` endpoint with the required 403/404 ownership checks. The 26 new tests pass and the full suite (405 tests) has no regressions. However, direct execution against the actual module (not just the test suite) surfaces a **verified, reproducible correctness bug** in `hora.py`: the "weekday-ruler-first" seeding of the Chaldean Hora sequence uses the UTC calendar date of the sunrise event instead of the local calendar date at the kundli's location, which silently shifts the entire day's ruling-planet sequence by one weekday for a large set of real-world longitudes (confirmed for Tokyo and Sydney). This directly violates the "weekday-ruler-first" acceptance criterion for `hora.py` and corrupts both `current_hora_planet` and `auspicious_planet`/window in the Daily Brew profile for those locations. A second, lower-severity logic bug was found in `_current_dasha_lords`'s "before the first mahadasha" fallback, which contradicts its own docstring.

## Verification
- Tests: PASS — `pytest tests/test_daily_brew.py -v` → 26 passed. `pytest tests/ -v` (full suite) → 405 passed, 1 pre-existing unrelated Pydantic deprecation warning. No regressions.
- Lint: NOT_RUN — no linter configured in `backend/` (consistent with prior tasks' findings; verified no `.flake8`/`ruff.toml`/`pylintrc` present).
- Typecheck: NOT_RUN — no `mypy`/`pyright` config in `backend/`.
- Build: N/A — FastAPI backend, no build step.
- Additional verification performed beyond the summary's claims: ran `hora.get_current_hora` directly (outside the test suite) against Tokyo (35.6895, 139.6917) and Sydney (-33.8688, 151.2093) coordinates for a date independently confirmed to be Monday (2026-09-07), and against a synthetic dasha-tree fixture for a "now before the first mahadasha" scenario — both surfaced bugs described below.

## Requirements Check
- [x] AC 1 — `get_daily_brew_profile(kundli_id, db) -> DailyBrewProfile` returns a real-Sun-sign-keyed archetype/flavor-notes lookup, the current Mahadasha/Antardasha lord from the real dasha tree at "now", and a Moon-sign-derived blurb: met. Confirmed via `TestGetDailyBrewProfile` against the real (unmocked) `generate_chart` + Nehru reference chart, and by reading `daily_brew_service.py:263-271`.
- [ ] AC 2 — `hora.py` implements the classical planetary hour sequence (7 planets, sunrise-anchored, weekday-ruler-first) and returns the current hour's ruling planet plus the next auspicious window: **unmet as implemented**. The sunrise-anchoring and 7-planet Chaldean cycling are correct, but the "weekday-ruler-first" seed is derived from the UTC calendar date of the astronomically computed sunrise/sunset moment rather than the local calendar date at the supplied lat/lon — see Critical finding below. This is not a hypothetical edge case; it reproduces for ordinary city coordinates (Tokyo, Sydney) on an ordinary date.
- [x] AC 3 — `GET /daily-brew/{kundli_id}` returns 403 if the caller does not own the kundli, 404 if it does not exist: met. Confirmed by reading `daily_brew.py:42-50` and `TestDailyBrewEndpoint::test_non_owner_kundli_returns_403` / `test_missing_kundli_returns_404`.
- [~] AC 4 — The profile changes correctly across the calendar day as the current Antardasha/Hora advances (fixed-clock test): the intra-day Hora-advancement and Antardasha-advancement tests themselves pass and are well-constructed (`test_profile_hora_advances_within_the_same_calendar_day`, `test_profile_changes_as_antardasha_advances`), but they only exercise New Delhi, where the UTC/local day-boundary bug happens not to manifest at the chosen test timestamps. The AC's implicit claim — that the sequence is correct "across the calendar day" in general — does not hold for other locations, per the Critical finding.
- **Testing spec** ("unit — pytest fixing the system clock and asserting the returned Hora/Antardasha lord matches the expected classical sequence for a known birth chart and known test timestamp"): the kind of test (unit, fixed-clock via injectable `now`, ground-truth Hora sequence, known birth chart) is honored. The ground-truth checks are real (independently computed via `swe.rise_trans` in the test itself), which is good practice — but they only ground-truth one longitude, so they do not catch the weekday/day-boundary defect described below.

## Findings

### Critical
- **`backend/app/astro/hora.py:203-208` (`_build_hora_slots`)**: The weekday used to select the day's first Hora ruler (`weekday_ruler = WEEKDAY_RULERS[day_start_dt.weekday()]`) is computed from `_jd_to_naive_utc(jd_a)` — i.e. the **UTC clock date** of the astronomically computed sunrise instant — not the local calendar date at the supplied `lat`/`lon`. Sunrise instants whose local clock time is smaller than the location's effective UTC offset land on the *previous* UTC calendar day even though they are locally still "today," which shifts `WEEKDAY_RULERS` lookup by one weekday and therefore reorders the *entire* day's 24-hour Chaldean sequence (both day and night horas). Verified by direct execution against the repo's own module:
  ```
  Tokyo (35.6895, 139.6917), 2026-09-07 12:00 JST (a confirmed Monday, 03:00 UTC same day):
    weekday_ruler='Sun' (WRONG — Monday's ruler is Moon)
  Sydney (-33.8688, 151.2093), same Monday, local midday:
    weekday_ruler='Sun' (WRONG — should be Moon)
  New Delhi (28.6139, 77.2090), same Monday, local midday:
    weekday_ruler='Moon' (correct, only because IST's offset happens not to cross the day boundary at typical local sunrise times)
  ```
  This means `current_hora_planet` and `auspicious_planet`/`auspicious_window_*` in the Daily Brew profile will be systematically wrong (off by the Chaldean-cycle equivalent of one weekday) for any kundli whose birthplace lat/lon puts local sunrise's UTC-clock time earlier than the location's UTC offset — this covers large parts of Asia, Australia, and the Pacific, not just circumpolar/edge latitudes. The test suite does not catch this because `TestHoraSequence` only ground-truths New Delhi, where the bug happens not to trigger. This directly contradicts the AC's "weekday-ruler-first" requirement and the module's own docstring ("the first hora of a given weekday is ruled by that weekday's own planetary ruler") — the "weekday" being used is not the weekday actually experienced at the location.

### Important
- **`backend/app/services/daily_brew_service.py:184-200` (`_current_dasha_lords`)**: When `now` falls **before** the very first Mahadasha's `start_date`, the function returns the **last** Mahadasha/Antardasha in the list, not the first (nearest) one, despite the docstring's explicit claim: "If `now` falls before the first mahadasha's start or after the last mahadasha's end ... the nearest boundary period is used rather than raising." The loop's `chosen = maha` fall-through on every non-matching iteration means `chosen` ends up as the last-visited item regardless of which side of the range `now` falls on. Verified directly:
  ```python
  mahadashas = [Sun-lord period 2000-01-01..2006-01-01, Moon-lord period 2006-01-01..2016-01-01]
  _current_dasha_lords(mahadashas, datetime(1990, 1, 1))  # now BEFORE range
  # returns ('Moon', 'Moon') — the LAST period, not the nearest (first, 'Sun'/'Sun')
  ```
  This is a real logic defect and is untested — `TestCurrentDashaLords` only covers the "beyond range" direction (where the buggy fall-through happens to coincide with the intended behavior), not the "before range" direction. Real-world exposure is low (a kundli's `now` is virtually always ≥ its birth date in normal usage), but the behavior contradicts its own documented contract and would silently mislabel the dasha lords if ever hit (e.g., a birth date recorded in the future, or a bad `now` override).

### Suggestions
- **`backend/app/services/daily_brew_service.py:236-248`**: The Kundli row is fetched three times per request — once in the router (`daily_brew.py:42`) for the ownership check, once inside `generate_chart` (`chart_service.py:147`), and once again explicitly in `get_daily_brew_profile` after `generate_chart` returns. The explicit re-fetch is justified in the task summary as improving test-mockability and avoiding reliance on SQLAlchemy identity-map behavior, which is a reasonable tradeoff, but it's worth noting the endpoint now does 3 sequential round-trips against the same row per call; not a correctness issue, just a minor efficiency note consistent with the same pattern already present in `synastry.py`.
- **`backend/app/astro/hora.py:160-184` (`_fallback_hora_slots`)**: The equal-hour circumpolar fallback has the same UTC-vs-local weekday-seeding issue as the main path (`WEEKDAY_RULERS[day_start.weekday()]` uses the UTC calendar day passed in). Lower priority since circumpolar latitudes are a narrower slice of expected users, but worth fixing alongside the Critical finding above since the fix will likely be shared logic.

## Notes for the fix cycle
Both bugs are implementation-level (not a plan/approach problem): the plan's AC for `hora.py` is achievable correctly by deriving the local calendar day from the kundli's longitude (e.g., convert the sunrise JD to local mean solar time via `lon / 15` hours, or otherwise establish the local date before indexing `WEEKDAY_RULERS`) rather than reading `.weekday()` off a UTC-naive datetime. This does not require a replan — it's a fix within the existing module design.
