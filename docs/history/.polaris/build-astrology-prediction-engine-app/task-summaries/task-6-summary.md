# Task 6 Summary: Vedic Computation Layer — Divisional Charts, Dashas, Chalit

## What Was Implemented

Created `backend/app/astro/vedic.py` with three functions covering all custom Vedic computations.

### `compute_divisional_charts(planet_positions, ayanamsa_offset) -> dict[str, list[PlanetData]]`

Applies the standard varga formula to each planet's sidereal longitude for all 15 divisional charts:

```
sign_index_d1 = int(lon / 30)
degree_in_sign = lon % 30
varga_sign = (sign_index_d1 * divisor + int(degree_in_sign / (30 / divisor))) % 12
```

- Returns `{"D1": [...], "D2": [...], ..., "D60": [...]}` with 13 PlanetData entries per chart.
- D1 formula (divisor=1) reduces to identity — D1 signs always match input planet signs.
- The `ayanamsa_offset` parameter is accepted for API symmetry but not applied; callers must supply already-sidereal longitudes.
- Varga planet longitude is set to `varga_sign * 30°` (sign start); sign_index is the primary output.

**D9 verification:**
- Planet at 0°00' Aries (lon=0) → D9 Aries (0): `(0*9+0)%12=0` ✓
- Planet at 3°20' Aries (lon=10/3°) → D9 Taurus (1): `(0*9+1)%12=1` ✓
- Sun at 210.29° (Scorpio 0.29°) → D9 Cancer (3): `(7*9+0)%12=3` ✓
- Moon at 108.15° (Cancer 18.15°) → D9 Sagittarius (8): `(3*9+5)%12=8` ✓
- Neptune at 41.14° (Taurus 11.14°) → D9 Aries (0): `(1*9+3)%12=0` ✓

### `compute_vimshottari_dasha(moon_longitude, birth_dt) -> dict`

Computes the full Vimshottari Dasha tree to 5 levels (Mahadasha → Antardasha → Pratyantar → Sukshma → Prana).

- Derives nakshatra index from Moon longitude; maps to dasha lord via `VIMSHOTTARI_ORDER[nakshatra % 9]`.
- Computes balance of first dasha as `(1 - traversed/nakshatra_span) * lord_years * 365.25`.
- Sub-period proportions: `(sub_lord_years / 120) * parent_duration_days`.
- Sub-lords cycle starting from the parent lord's index in VIMSHOTTARI_ORDER.
- All dates are ISO strings (YYYY-MM-DD); datetime is normalised to UTC-naive before computation.
- Uses 365.25 days/year for all arithmetic (Julian year).
- Level 5 (Prana) nodes are leaf nodes — no further nesting.

**Verification against Nehru's chart** (Moon in Ashlesha = nakshatra 8 = Mercury dasha):
- First Mahadasha: Mercury, starts 1889-11-14, ends ~1904-12-24 ✓
- Full cycle from nakshatra boundary: 43830 days = exactly 120 years ✓

### `compute_chalit_chart(house_cusps, planet_positions) -> list[dict]`

Bhava Madhya method:
1. Computes 12 Bhava Madhya as midpoints between consecutive house cusps (handles 0°/360° wrap).
2. Computes 12 bhava boundary longitudes as midpoints between adjacent Bhava Madhya values.
3. For each planet, finds which bhava range its longitude falls in (handles circular wrap).
4. Returns `{"planet": name, "natal_house": n, "chalit_house": m}` for each planet (1-indexed).
5. Natal house uses Whole Sign relative to Ascendant sign.

Returns 13 entries (one per planet including Ascendant).

### `_midpoint_longitude(a, b)` and `_find_bhava(lon, boundaries)`

Private helpers that handle 0°/360° wrap-around correctly using circular arithmetic.

## Files Modified

- `backend/app/astro/vedic.py` — created: `compute_divisional_charts`, `compute_vimshottari_dasha`, `compute_chalit_chart`, `_build_dasha_node`, `_midpoint_longitude`, `_find_bhava`; module-level constants `VIMSHOTTARI_ORDER`, `DASHA_YEARS`, `TOTAL_DASHA_YEARS`
- `backend/tests/test_vedic.py` — created: 32 pytest tests

## Verification

- Tests: **71/71 passed** (`cd backend && .venv/bin/python -m pytest tests/ -v`)
  - 39 from Task 5 (all still passing)
  - 32 new tests in `test_vedic.py`
- Lint: skipped (no linter configured for Python backend)
- Typecheck: skipped (no mypy/pyright configured)
- Build: implicit via test run (all imports succeed)

### Test coverage in `test_vedic.py`:

**TestDivisionalChartsStructure (6 tests):** 15 charts present, all keys, 13 planets per chart, sign indexes 0–11, D1 identity check, planet name order preserved.

**TestD9NavamsaReferencePositions (5 tests):** Sun→Cancer, Moon→Sagittarius, Neptune→Aries verified against Nehru's chart; boundary tests for 0° Aries (stays Aries) and 3°20' Aries (becomes Taurus).

**TestVimshottariDashaStructure (10 tests):** dict structure, 9 mahadashas, required keys, 5-level nesting (antardashas→pratyantars→suksmas→pranas), ISO date format, 9 antardashas per mahadasha, Nehru's Mercury start and 1904 end.

**TestVimshottariDashaYearSum (3 tests):** Full cycle = 120 years (43830 days) from fresh nakshatra boundary; lord order matches VIMSHOTTARI_ORDER; antardasha sum = mahadasha duration (±1 day).

**TestChaliChart (7 tests):** 13 entries, required keys, house numbers 1–12, Ascendant natal/chalit=1, all 13 planets present, planet order preserved.

## Deviations

**Varga longitude representation:** The task spec says to return `PlanetData` for each planet in the varga "with the varga sign populated." The `PlanetData` dataclass (from Task 5) requires a longitude to derive all other fields. The varga sign index is the primary meaningful output; the intra-sign position within a varga does not have a standard definition. The implementation sets the varga longitude to `varga_sign * 30°` (the start of the varga sign). This populates sign_index, sign_name, nakshatra_index, nakshatra_name, and pada fields based on that representative longitude. Callers (Task 8 chart service) should use `sign_index` for varga chart placement, which is correct. This is consistent with how varga charts are displayed (by sign, not by precise degree).

**`ayanamsa_offset` not applied internally:** The function signature accepts `ayanamsa_offset` per the task spec, but the implementation expects that input longitudes are already sidereal (as produced by `get_planet_positions`). The offset is not subtracted again inside the function. This is the correct behavior — applying it again would double-subtract. The parameter is retained for API compatibility and documented as such.

**`constants.py` not modified:** The task listed `constants.py` as a file to MODIFY but the existing constants from Task 5 (`VARGA_DIVISORS`, etc.) are already complete. No changes were needed. All Vimshottari constants (`VIMSHOTTARI_ORDER`, `DASHA_YEARS`, `TOTAL_DASHA_YEARS`) are defined in `vedic.py` where they are used, which keeps the module self-contained and avoids polluting the shared constants file with computation-layer specifics.

## Fix Iteration 1

## Findings Addressed
- Dasha key naming: renamed `start`→`start_date` and `end`→`end_date` in vedic.py and tests

## Files Modified
- `backend/app/astro/vedic.py` — key rename
- `backend/tests/test_vedic.py` — test assertions updated

## Verification
- Tests: passed (71/71)
- Lint: skipped
- Typecheck: skipped
- Build: skipped
