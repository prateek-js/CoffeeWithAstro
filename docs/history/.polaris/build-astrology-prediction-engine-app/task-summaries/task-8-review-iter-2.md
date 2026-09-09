# Task 8 Review — Iteration 2

## Verdict
APPROVE

## Summary
Task 8 iter-1 raised two Critical findings: KP house cusps were computed using tropical longitudes (off by ~22° / the ayanamsa value), and the Ascendant in `get_planet_positions_with_location` was tropical rather than sidereal. Both are now fixed. A new `get_house_cusps_sidereal` function was added to `ephemeris.py` using `swe.houses_ex` with `FLG_SIDEREAL`, and it is now called in all three affected sites: `chart_service.py` KP cusp computation, `chart_service.py` Chalit cusp input, and inside `get_planet_positions_with_location` itself. All 142 tests pass. No new Critical or Important findings.

## Verification
- Tests: PASS — 142/142 passed in 2.19s (134 original + 8 new tests in `test_ephemeris.py`)
- Lint: NOT_RUN (no linter configured for Python backend — pre-existing from prior tasks)
- Typecheck: NOT_RUN (no mypy/pyright configured — pre-existing from prior tasks)
- Build: PASS — confirmed implicitly by test run; all new modules import cleanly

## Critical Findings Confirmation

### Critical 1 — KP house cusps now use `get_house_cusps_sidereal` with Krishnamurti ayanamsa
**RESOLVED.**

`backend/app/astro/ephemeris.py:259-322` introduces `get_house_cusps_sidereal(jd, lat, lon, hsys, ayanamsa_mode)` which calls `swe.houses_ex(jd, lat, lon, b"P", swe.FLG_SIDEREAL)` after `swe.set_sid_mode(ayanamsa_mode)`. This correctly returns ayanamsa-offset longitudes.

`backend/app/services/chart_service.py:261` now reads:
```python
kp_cusp_data = get_house_cusps_sidereal(jd, lat, lon, "P", swe.SIDM_KRISHNAMURTI)
```

Manual verification confirms the fix is producing the correct coordinate shift. For the Nehru 1889 chart, cusp 1:
- Tropical (old code): 215.8631° → `get_kp_sublord` returns `star_lord=Saturn`
- KP sidereal (new code): 193.6459° → `get_kp_sublord` returns `star_lord=Rahu`

The ~22° ayanamsa offset correctly shifts the sublord attribution.

### Critical 2 — KP Ascendant in `get_planet_positions_with_location` is now sidereal
**RESOLVED.**

`backend/app/astro/ephemeris.py:191`:
```python
house_data = get_house_cusps_sidereal(jd, lat, lon, "P", ayanamsa_mode)
```

Manual verification for Nehru chart:
- Returned Ascendant longitude: 193.5490° — matches `get_house_cusps_sidereal` output exactly
- Does NOT match tropical Ascendant (215.8631°)
- KP path: `planets_kp` Ascendant = 193.6459°, matches KP sidereal output exactly

### Cascade fix — Chalit chart receives sidereal Lahiri cusps
**RESOLVED.**

`backend/app/services/chart_service.py:223-228` now always computes `placidus_cusp_data_sidereal` using `get_house_cusps_sidereal(jd, lat, lon, "P", swe.SIDM_LAHIRI)` and passes it to `compute_chalit_chart` at line 248. The `house_cusps_nehru` fixture in `test_vedic.py:67-70` was updated to match, and the previously-failing `test_ascendant_chalit_house_is_1` now passes.

The new `TestGetHouseCuspsSidereal` test class (7 tests) directly verifies that sidereal cusps differ from tropical cusps by the ayanamsa, and that KP and Lahiri produce distinct sidereal values.

## Findings

### Critical
None.

### Important
None.

### Suggestions

- **`backend/app/services/chart_service.py:222-229`** — The `if house_system == "P" / else` block at Step 6 is dead code: both branches execute identical calls to `get_house_cusps_sidereal(jd, lat, lon, "P", swe.SIDM_LAHIRI)`. The `if` was carried over from the pre-fix code where the two branches were genuinely different (one reused `house_cusp_data`, the other called `get_house_cusps`). It can be collapsed to a single unconditional assignment. This is cosmetic — there is no behavioural difference.

- **`backend/app/services/chart_service.py:216-217`** — `house_cusp_data` (tropical) is returned to the caller in `ChartResponse.house_cusps`. The comment documents this as intentional ("Tropical cusps are returned to the caller in the ChartResponse"), but this is an architectural decision worth flagging for downstream consumers: the planet positions in `ChartResponse.planets` are sidereal (Lahiri), while the house cusps in `ChartResponse.house_cusps` are tropical. Any frontend component that renders a chart by comparing planet longitudes to cusp boundaries will produce incorrect house placements unless it applies the ayanamsa correction itself. This is not a new issue introduced in this iteration, but it becomes more visible now that the internal Chalit and KP computations correctly use sidereal cusps. If the intent is for `house_cusps` to be used only for visual cusp degree display (not for house placement computation), that should be documented on the schema field.

- **`backend/app/astro/kp_table.py` (pre-existing, carried from iter-1)** — The table has 243 entries; the canonical Krishnamurti Padhdhati published table has 249. This pre-dates Task 8 and was noted in iter-1. It remains unaddressed; KP sublord lookups near six specific nakshatra boundaries may return a slightly incorrect sub-lord. Should be remedied in a Task 7 fix cycle.
