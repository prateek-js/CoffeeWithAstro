# Task 6 Code Review — Iteration 2

## Verdict
APPROVE

## Summary
This re-review confirms that the single Important finding from iteration 1 — dasha dict keys named `start`/`end` instead of `start_date`/`end_date` — is fully resolved. The fix renames the keys in `_build_dasha_node` in `vedic.py` and updates all corresponding test assertions in `test_vedic.py`. All 71 tests pass cleanly. No new issues were introduced by the fix commit.

## Verification
- Tests: PASS — 71/71 (`cd backend && .venv/bin/python -m pytest tests/ -v`)
- Lint: NOT_RUN — no linter configured for the Python backend
- Typecheck: NOT_RUN — no mypy/pyright configured
- Build: PASS (implicit — all imports succeed under pytest)

## Requirements Check (Task 6 ACs from plan.md)

- [x] AC1: `compute_divisional_charts(planet_positions, ayanamsa_offset) -> dict[str, list[PlanetData]]` — signature matches, all 15 charts returned keyed D1–D60, 13 PlanetData entries each
- [x] AC2: D9 positions computed by the standard varga formula; Navamsa reference positions verified by test (Sun→Cancer, Moon→Sagittarius, Neptune→Aries; boundary tests at 0°00' Aries and 3°20' Aries)
- [x] AC3: All 15 varga divisors (D1=1 through D60=60) present and applied correctly; D1 identity confirmed
- [x] AC4: `compute_vimshottari_dasha` returns a 5-level tree; each node now has the plan-specified keys `lord`, `start_date`, `end_date`; Mahadasha sequence follows standard 120-year cycle from Moon's nakshatra lord
- [x] AC5: `compute_chalit_chart(house_cusps, planet_positions) -> list[dict]` returns 13 entries with `planet`, `natal_house`, `chalit_house`; Bhava Madhya method applied correctly with 0°/360° wrap handling

## Important Finding Resolved

- **`backend/app/astro/vedic.py:219-220`** (`_build_dasha_node`): Keys are now `start_date` and `end_date`, matching AC4 of the plan spec. The fix is applied at the single construction site, so all five levels of the dasha tree (Mahadasha through Prana) automatically carry the correct keys. The docstring at line 154 was also updated to reflect the new key names.
- **`backend/tests/test_vedic.py`**: All seven locations that referenced `"start"` or `"end"` as dict keys have been updated to `"start_date"` and `"end_date"`. The test class docstring for `test_each_dasha_has_required_keys` was updated to match. No old key names remain in the file.

## Findings

### Critical
None.

### Important
None.

### Suggestions
The suggestions from iteration 1 remain open (not addressed in this fix iteration, which is acceptable — they were non-blocking):

- **`backend/tests/test_vedic.py` (TestChaliChart)**: No test directly exercises the 0°/360° wrap-around case for `_midpoint_longitude` or `_find_bhava`. The existing Nehru fixture incidentally exercises the wrap path at bhava 8 but no planet in the fixture falls within that range. A minimal explicit unit test (e.g., `assert _midpoint_longitude(350, 20) == 5.0`) would guard against future regressions.

- **`backend/app/astro/vedic.py:132`**: Return type annotation of `compute_vimshottari_dasha` is plain `dict`. A `TypedDict` or named dataclass for the dasha node structure would catch key-naming regressions (like the one just fixed) at the type-checker level before runtime.

- **`backend/app/astro/vedic.py:266`**: Return type annotation is `List[dict]` rather than a named `ChaliPlanetData` type as referenced in the plan AC. Minor, since there are no downstream consumers yet.
