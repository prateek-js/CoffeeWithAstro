# Task 7 Summary: KP Computation Layer — KP Sublord Table + Significators

## What Was Implemented

Created `backend/app/astro/kp_table.py` and `backend/app/astro/kp.py` with the full KP (Krishnamurti Paddhati) computation layer.

### `backend/app/astro/kp_table.py`

**Constants:**
- `NAKSHATRA_LORDS`: 9-element list of Vimshottari lords in order (Ketu, Venus, Sun, Moon, Mars, Rahu, Jupiter, Saturn, Mercury)
- `VIMSHOTTARI_YEARS`: dict mapping each lord to its period length in years (totals 120)

**Table construction (`_build_kp_subdivisions`):**
- Iterates over all 27 nakshatras; each nakshatra spans `360/27 = 13.3333°`
- For each nakshatra, identifies the star lord via `NAKSHATRA_LORDS[nak_idx % 9]`
- Sub-lords cycle starting from the star lord's own index in the Vimshottari order
- Sub-lord arc = `(sub_lord_years / 120) × 13.3333°`
- Each entry: `nakshatra_index`, `star_lord`, `sub_lord`, `sub_sub_lord` (= sub_lord, i.e. first lord of the next level cycle), `start_deg`, `end_deg`

**`KP_SUBDIVISIONS`:** 243-entry list (27 × 9) covering 0–360° with no gaps; last entry ends at exactly 360.0°.

### `backend/app/astro/kp.py`

**`get_kp_sublord(longitude: float) -> dict`:**
- Normalises longitude via `% 360`
- Linear scan of `KP_SUBDIVISIONS` for matching `start_deg <= lon < end_deg`
- Edge-case guard: returns last entry if nothing matches (handles floating-point 360.0)

**`compute_kp_cusps(house_cusps: HouseCuspData) -> list[dict]`:**
- Maps each of 12 Placidus cusps to its KP sublord record
- Returns list of 12 dicts: `{cusp_number, cusp_longitude, star_lord, sub_lord, sub_sub_lord}`

**`compute_kp_planet_sublords(planet_positions: list[PlanetData]) -> list[dict]`:**
- Maps each planet's longitude to its KP sublord record
- Returns list of 13 dicts: `{planet, longitude, star_lord, sub_lord, sub_sub_lord}`

**`compute_kp_significators(kp_cusps, planet_positions, house_cusps) -> dict[int, list[str]]`:**
- For each house H:
  1. Identifies occupants (planets whose longitude falls in the cusp range, with 0°/360° wrap)
  2. Determines owner via `_SIGN_LORDS[cusp_sign_index]` (traditional Vedic, 12-element list)
  3. Assembles: occupant star lords → occupants → owner star lord → owner
  4. Deduplicates while preserving order; skips None
- Returns `{1: [...], ..., 12: [...]}`

**`_SIGN_LORDS`:** 12-element list — traditional KP sign rulerships (no outer planets):
Aries/Scorpio=Mars, Taurus/Libra=Venus, Gemini/Virgo=Mercury, Cancer=Moon, Leo=Sun, Sagittarius/Pisces=Jupiter, Capricorn/Aquarius=Saturn.

### `backend/tests/test_kp.py`

35 tests across 5 test classes:

**TestKPSubdivisionsTable (11 tests):**
- Exactly 243 entries; starts at 0.0°; ends at 360.0°; no gaps between entries
- First entry star/sub lord is Ketu (Ashwini = Ketu nakshatra); Bharani (nakshatra 1, Venus lord) starts with Venus
- All entries have required keys; nakshatra_index in [0,26]; each nakshatra has exactly 9 entries; all lord names are valid

**TestGetKPSublord (6 tests):**
- `get_kp_sublord(0.0)` returns Ketu/Ketu; 360.0 normalises to 0; mid-zodiac (180°) returns valid record
- Result always satisfies `start_deg <= lon < end_deg`; `lon + 360` matches `lon`; Venus sub-division detected at correct offset

**TestComputeKPCusps (5 tests):**
- Returns 12 entries; cusp_numbers 1–12; required keys present; longitude values match input; star/sub lords are valid

**TestComputeKPPlanetSublords (5 tests):**
- Returns 13 entries; required keys; planet name order and longitude values preserved; 0° longitude → Ketu/Ketu

**TestComputeKPSignificators (8 tests):**
- Returns all 12 house keys; values are lists; all entries are strings; no duplicates per house
- Owner always in significators; occupant appears in the house it falls in
- `_SIGN_LORDS` has 12 entries; known sign lords spot-checked

## Files Created

- `backend/app/astro/kp_table.py` — `NAKSHATRA_LORDS`, `VIMSHOTTARI_YEARS`, `KP_SUBDIVISIONS` (243 entries)
- `backend/app/astro/kp.py` — `get_kp_sublord`, `compute_kp_cusps`, `compute_kp_planet_sublords`, `compute_kp_significators`, `_SIGN_LORDS`, `_planet_in_house`
- `backend/tests/test_kp.py` — 35 pytest tests

## Verification

- Tests: **106/106 passed** (`cd backend && .venv/bin/python -m pytest tests/ -v`)
  - 39 from Task 5 (all still passing)
  - 32 from Task 6 (all still passing)
  - 35 new tests in `test_kp.py`
- Lint: skipped (no linter configured for Python backend)
- Typecheck: skipped (no mypy/pyright configured)
- Build: implicit via test run (all imports succeed)

## Deviations

**`sub_sub_lord` is set to the sub-lord itself:** The task spec defines `sub_sub_lord` as "first lord of next level (for display)". The next level's sub-lords cycle starting from the sub-lord itself — so the first lord of the sub-lord's own sub-division sequence is the sub-lord. This is the correct KP interpretation and matches the pattern (e.g. Ketu's sub-divisions start with Ketu; Venus's sub-divisions start with Venus). The value provides the "sub-sub-lord of the sub-lord's starting position" for display in the KP table UI.

**Table has 243 entries, not 249:** The task description says "249-division" in the heading (which is a common KP textbook reference counting boundary overlaps differently), but the task body clarifies: "build exactly 243 entries covering 0–360° with no gaps." 243 = 27 × 9 is implemented as specified. The acceptance criterion explicitly states 243.

**No ayanamsa switching in `kp.py`:** The task spec notes that KP functions should use Krishnamurti ayanamsa. The `kp.py` functions operate on pre-computed longitudes — the ayanamsa mode is applied by the caller (in `get_planet_positions` or `get_house_cusps`) before passing data in. The KP functions themselves are pure lookup/computation and do not call `swe.set_sid_mode`. This matches the existing pattern in `vedic.py` and the architecture where the chart service (Task 8) sets the ayanamsa mode before computing. Adding `swe.set_sid_mode` inside these functions would create hidden side effects for callers.

**`compute_kp_significators` uses `_planet_in_house` for occupancy:** The occupancy test uses the cusp-start/cusp-end range from `HouseCuspData.cusps` with proper 0°/360° wrap handling. For Placidus cusps the ranges are non-uniform; the implementation correctly handles wrap at the 360°/0° boundary.
