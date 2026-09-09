# Task 28 Review — Iteration 2

## Verdict
APPROVE

## Summary
Both actionable findings from iteration 1 are genuinely fixed in commit 03f63c4, with correct implementation, regression tests, and independently verified behavior beyond what the tests cover. The UTC-vs-local weekday seeding fix (`_local_mean_solar_weekday`, shifting the JD by `lon/360` days) is the right approach for this module's mean-solar-time model and was re-verified by direct execution across six cities (Tokyo, Sydney, New Delhi, New York, Los Angeles, Auckland — including the hardest case, Auckland, where local Monday midday falls on Sunday 23:xx UTC) — all report the correct local weekday ruler. The `_current_dasha_lords` fix (shared `_select` helper with explicit before-range/after-range clamping) matches its documented contract in both directions, including the with-antardashas case. 29/29 new tests pass; full suite 408 passed, no regressions. No Critical or Important findings remain; one non-blocking note on the circumpolar fallback (suggestion-level, unchanged from iteration 1).

## Verification
- Tests: PASS — `pytest tests/test_daily_brew.py -v` → 29 passed (26 original + 3 new: parametrized Tokyo/Sydney east-of-UTC regression tests, before-range dasha test). Full suite `pytest tests/ -q` → 408 passed, 1 pre-existing unrelated Pydantic deprecation warning. No regressions.
- Lint: NOT_RUN — no linter configured in `backend/` (verified; consistent with prior iterations).
- Typecheck: NOT_RUN — no mypy/pyright config in `backend/`.
- Build: N/A — FastAPI backend, no build step.
- Independent verification beyond the test suite (direct execution against the repo's modules, not the test doubles):
  - `get_current_hora` for local Monday 2026-09-07 midday at Tokyo (139.69°E), Sydney (151.21°E), Auckland (174.76°E, where local Monday midday = Sunday 23:00 UTC — the case most likely to trip the fix), New Delhi, New York, Los Angeles: all report `weekday_ruler='Moon'` (Monday's ruler) with `fallback=False`. Pre-fix, Tokyo/Sydney reported 'Sun'.
  - Hand-computed Chaldean cross-check for Tokyo, Thursday 2026-09-10 local midday (Sep 10 03:00 UT, ~6.35h after the Sep 9 20:19.5 UT sunrise → 7th day hora): sequence from Jupiter gives Jupiter, Mars, Sun, Venus, Mercury, Moon, Saturn → 7th = Saturn. Module reports `weekday_ruler='Jupiter', planet='Saturn'` — consistent.
  - `_current_dasha_lords` direct execution: before-range → ('Sun','Sun') (first/nearest), after-range → ('Moon','Moon') (last), in-range → correct; before-range with populated antardashas also clamps to the first antardasha ('Sun','Sun'), confirming the shared `_select` helper fixed the Antardasha level too.
  - Circumpolar fallback with a non-zero west longitude (80°N, -100°E): `fallback=True`, Chaldean-ordered slots, resolves a window.

## Prior-Findings Resolution Check
- **Critical — UTC-vs-local weekday seeding (`hora.py`)**: RESOLVED. `_build_hora_slots` (hora.py:222-228) now seeds via `_local_mean_solar_weekday(jd_a, lon)`, which offsets the JD by `lon/360` days (local mean solar offset) before reading the calendar weekday; `lon` is threaded through `get_current_hora` / `get_next_auspicious_window` into both the main and fallback paths (`_fallback_hora_slots(now, lon)`). Regression coverage added: `test_weekday_ruler_uses_local_calendar_date_east_of_utc` (parametrized Tokyo/Sydney, computing each city's local-Monday sunrise independently via `swe.rise_trans` from Sep 6 UT — a correct construction, since those local sunrises land on Sep 7 UT) asserting `weekday_ruler == "Moon"` and the first day hora is the ruler itself. Tests pass; my independent cross-checks (including west-of-UTC and Auckland) confirm the fix holds beyond the tested longitudes.
- **Important — `_current_dasha_lords` before-first-mahadasha fallback (daily_brew_service.py:189-203)**: RESOLVED. The refactored `_select(chapters)` clamps to `chapters[0]` when `now_date < chapters[0]["start_date"]` and to `chapters[-1]` when beyond, replacing the buggy fall-through; it is applied at both the Mahadasha and Antardasha levels. Verified directly in both directions plus the with-antardashas before-range case, and by the new `test_falls_back_to_first_period_before_tree_range`.
- **Suggestion — duplicate Kundli fetches**: left as-is, documented tradeoff for test-mockability; non-correctness, matches the existing `synastry.py` pattern. Acceptable.

## Requirements Check
- [x] AC 1 — profile from real Sun sign / dasha tree / Moon sign: met (verified in iteration 1, unchanged by the fix commit except `_current_dasha_lords` internals, which I re-verified).
- [x] AC 2 — `hora.py` classical sequence (7 planets, sunrise-anchored, weekday-ruler-first) + next auspicious window: now genuinely met for the sunrise-anchored path — the weekday experienced at the location seeds the sequence, confirmed across east-of-UTC, west-of-UTC, and cross-date-boundary locations.
- [x] AC 3 — 403/404 ownership checks on `GET /daily-brew/{kundli_id}`: met (unchanged by fix commit; endpoint tests pass).
- [x] AC 4 — profile changes correctly across the calendar day as Antardasha/Hora advance (fixed-clock test): met; the Hora-advancement and Antardasha-advancement tests pass, and the weekday correctness now holds at all longitudes, not just New Delhi.
- **Testing spec** ("unit — pytest fixing the system clock..."): honored — injectable `now` (fixed-clock equivalent, no freezegun in the project), known birth chart (Nehru reference), ground-truth classical sequence, and now east-of-UTC regression coverage.

## Findings

### Critical
None.

### Important
None.

### Suggestions
- **`backend/app/astro/hora.py:160-170` (`_fallback_hora_slots`)**: The circumpolar equal-hour fallback still anchors 24 slots at UTC midnight, so for a west-of-UTC longitude the slots covering local morning belong to the previous local weekday (verified: 80°N/-100° at 2026-06-21 12:00 UT — a local Sunday morning — reports `weekday_ruler='Saturn'`, i.e. local Saturday, because the slot block is seeded from the weekday at UTC midnight, which is locally Saturday evening). This is the mirror image of the east-of-UTC residual the fix iteration documented; it is inherent to the equal-hour UTC-anchored design and the path is coarse-by-design, flagged `fallback=True`, and serves only circumpolar latitudes. Non-blocking; would only matter if the fallback ever becomes a primary path.
- **`backend/tests/test_daily_brew.py:145-170`**: the circumpolar fallback tests use `lon=0.0`; adding one case with a non-zero longitude would pin the fallback's documented east-of-UTC residual (or a future local-date fix for it) in tests. Non-blocking.

## Notes
The fix commit is well-scoped (3 files, 94 insertions) and its description matches the actual diff. The east-of-UTC regression tests compute the test's expected sunrise via `swe.rise_trans` rather than hardcoding, which makes them robust to ephemeris drift. No fix-cycle work remains for this task.
