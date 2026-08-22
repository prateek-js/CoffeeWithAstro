# Task 5 Review — Iteration 2

## Verdict
APPROVE

## Summary

Re-reviewed `backend/app/astro/ephemeris.py` and `backend/tests/test_ephemeris.py` after Fix Iteration 1. Both Critical findings and both Important findings from iter-1 are fully resolved. All 39 tests pass. No new Critical or Important issues were introduced by the fix. One minor internal comment inconsistency remains (non-blocking).

---

## Verification

- **Tests**: PASS — 39/39 (`cd backend && .venv/bin/python -m pytest tests/test_ephemeris.py -v` — all green in 0.04s)
- **Lint**: NOT_RUN — no linter configured in repo
- **Typecheck**: NOT_RUN — no mypy/pyright configured in repo
- **Build**: PASS — implicitly verified by test run (all imports resolved)

---

## Iter-1 Findings Resolution Check

### Critical 1 — Output order mismatch (Ketu at wrong index)
**RESOLVED.**

The fix inserts Ketu immediately after Rahu inside the main iteration loop (`ephemeris.py:139–141`). Runtime verification confirms: `get_planet_positions` now returns `['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Rahu', 'Ketu', 'Uranus', 'Neptune', 'Pluto', 'Ascendant']`, which matches `PLANET_NAMES_ORDERED` exactly. Rahu is at index 7, Ketu at index 8.

The new regression test `test_planet_output_order_matches_planet_names_ordered` (`test_ephemeris.py:158–163`) asserts the full list equality by name and order — it passes and will catch any future reordering.

### Critical 2 — Misleading Ascendant docstring
**RESOLVED.**

The docstring for `get_planet_positions` (`ephemeris.py:101–104`) now correctly states: "The Ascendant entry is a placeholder with `longitude=0.0` and `planet_id=-1`; this function has no access to geographic coordinates. Callers that need a real Ascendant must use `get_planet_positions_with_location` instead." The false claim about `swe.houses()` being called internally is gone.

### Important 1 — Unused `field` import
**RESOLVED.**

`ephemeris.py:9` now reads `from dataclasses import dataclass` — `field` has been removed.

### Important 2 — Moon sign/nakshatra reference test missing
**RESOLVED.**

`test_moon_in_cancer_ashlesha` (`test_ephemeris.py:192–211`) asserts `moon.sign_index == 3` (Cancer), `moon.sign_name == 'Cancer'`, `moon.nakshatra_index == 8` (Ashlesha), and `moon.nakshatra_name == 'Ashlesha'` for Nehru's reference chart. The test passes, confirming Moon sidereal longitude ~108.15° with Lahiri ayanamsa is computed correctly.

---

## Findings

### Critical
None.

### Important
None.

### Suggestions

- **`backend/app/astro/ephemeris.py:144–156`** — The inline comment block above the Ascendant placeholder assignment contains a stale sentence: *"we perform a dummy houses() call"* (line 156). The code immediately below never calls `swe.houses()` — it simply assigns `asc_lon = 0.0`. The sentences on lines 144–148 ("We use a placeholder lat/lon = 0/0... we derive it from a zero-lat/lon houses call") are also inaccurate remnants of an earlier implementation draft. The accurate description is in lines 154–155 and in the docstring above. The misleading sentences should be removed in a future cleanup pass to prevent confusion for Task 8 implementers reading this code.

  This is a cosmetic comment inconsistency only — it does not affect correctness and is not a blocker for downstream tasks since the corrected docstring above the function is authoritative.
