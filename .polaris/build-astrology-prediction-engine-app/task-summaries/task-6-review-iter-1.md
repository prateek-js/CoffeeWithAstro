# Task 6 Code Review — Iteration 1

## Verdict
REQUEST_CHANGES

## Summary
Task 6 implements `compute_divisional_charts`, `compute_vimshottari_dasha`, and `compute_chalit_chart` in `backend/app/astro/vedic.py`. All three computations are mathematically correct and all 71 tests pass. The core review focus areas (D9 formula, sub-lord cycling, and Chalit wrap-around) are all implemented correctly. However, there is one Important finding: the dasha node key naming (`start`/`end`) deviates from the plan AC contract (`start_date`/`end_date`), which will create a breaking interface mismatch for Task 8. There are also test coverage gaps for the wrap-around Chalit case and the key naming contract.

## Verification
- Tests: PASS — 71/71 (`cd backend && .venv/bin/python -m pytest tests/ -v`)
- Lint: NOT_RUN — no linter configured
- Typecheck: NOT_RUN — no mypy/pyright configured
- Build: PASS (implicit — all imports succeed under pytest)

## Requirements Check (Task 6 ACs from plan.md)

- [x] AC1: `compute_divisional_charts(planet_positions, ayanamsa_offset) -> dict[str, list[PlanetData]]` — signature matches, returns all 15 charts keyed by "D1"…"D60", each with 13 PlanetData entries
- [x] AC2: D9 positions computed by `sidereal_longitude × 9 → floor(result/30) mod 12`; verified against Nehru reference chart (Sun→Cancer, Moon→Sagittarius, Neptune→Aries); boundary tests at 0°00' Aries (stays Aries) and 3°20' Aries (becomes Taurus) both pass
- [x] AC3: All 15 varga divisors present and applied correctly; D1 identity confirmed by test
- [x] AC4 (partial): `compute_vimshottari_dasha` returns a 5-level tree; Mahadasha sequence follows standard order from Moon's nakshatra lord — **but the plan specifies node keys `start_date`/`end_date`; implementation uses `start`/`end`** (see Important finding below)
- [x] AC5: `compute_chalit_chart(house_cusps, planet_positions) -> list[ChaliPlanetData]` — returns 13 entries with `planet`, `natal_house`, `chalit_house`; Bhava Madhya method applied; plan specifies return type `list[ChaliPlanetData]` but implementation returns `list[dict]` (not a blocking issue — Python duck typing; no downstream consumers yet)

## Findings

### Critical
None.

### Important

- **`backend/app/astro/vedic.py:218-220` and `backend/tests/test_vedic.py:211-216`**: The plan AC4 specifies dasha nodes must have keys `lord`, `start_date`, `end_date`. The implementation uses `lord`, `start`, `end`. Task 8 (chart service) will consume this structure directly; if it follows the plan AC specification and accesses `node["start_date"]`, it will get a `KeyError`. The tests assert on `"start"` and `"end"` and would need updating when Task 8 discovers the mismatch. Either the plan AC naming was wrong and should be treated as authoritative over the implementation (in which case the implementation keys are fine and the plan is outdated), or the plan is authoritative and the implementation and tests need to rename the keys. This needs a decision before Task 8 ships — leaving it as-is risks a Task 8 integration bug.

### Suggestions

- **`backend/tests/test_vedic.py` (TestChaliChart)**: The Chalit wrap-around case (`_midpoint_longitude` and `_find_bhava` when a bhava straddles 0°/360°) is only implicitly exercised — Nehru's chart has a bhava 8 that straddles 0° (boundaries at ~349.47° and ~18.91°) and the bhava madhya is computed correctly as 3.43°, but no planet in the fixture chart falls within that wrap-around bhava range. Adding one explicit test — e.g., constructing a `HouseCuspData` with a cusp at 350° and the next at 20°, placing a planet at 5°, and asserting `chalit_house == 1` — would give direct regression coverage for the specific scenario the plan review asks about.

- **`backend/tests/test_vedic.py` (TestChaliChart)**: No test directly asserts the `_midpoint_longitude(350, 20) == 5` case. The function is correct (manually verified), and the Nehru fixture exercises the underlying logic (bm[7] = midpoint(348.55, 18.31) = 3.43), but the canonical "wrong result is 185°" scenario from the review scope is not guarded by any test. A 3-line unit test for `_midpoint_longitude` would prevent future regressions.

- **`backend/app/astro/vedic.py:130`**: Return type annotation is `dict` rather than a more specific type. The plan AC references `DashaTree`. Since no `DashaTree` type is defined anywhere in the codebase, this is an unresolved type name from the plan. The implementation's plain `dict` return is functionally fine now, but a `TypedDict` or dataclass for the dasha node structure would catch the `start`/`end` vs `start_date`/`end_date` naming issue at the type-checker level before Task 8 hits it at runtime.

- **`backend/app/astro/vedic.py:263`**: Return type annotation is `List[dict]` rather than a named type. The plan AC references `list[ChaliPlanetData]`. No `ChaliPlanetData` type is defined. This is minor given Python's duck-typed nature and no downstream consumers yet.
