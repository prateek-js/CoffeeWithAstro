# Task 5 Review — Iteration 1

## Verdict
REQUEST_CHANGES

## Summary

Reviewed `backend/app/astro/ephemeris.py`, `backend/app/astro/constants.py`, and `backend/tests/test_ephemeris.py` against the Task 5 acceptance criteria. All 37 pytest tests pass. The varga divisors match the required D1–D60 classical set exactly. Two substantive issues require fixes before this task can be approved: (1) the returned list from `get_planet_positions` does not preserve the order documented in `PLANET_NAMES_ORDERED` — Ketu appears at index 11 in the output but index 8 in the canonical constant — violating the documented contract and creating a latent bug for index-based consumers in Tasks 6–8; and (2) the `get_planet_positions` docstring falsely states the Ascendant "is derived from `swe.houses()`", when the code uses a hardcoded `0.0` placeholder. A minor unused import (`field` from `dataclasses`) is also present.

---

## Verification

- **Tests**: PASS — 37/37 (`cd backend && .venv/bin/python -m pytest tests/test_ephemeris.py -v` — all green in 0.04s)
- **Lint**: NOT_RUN — no linter configured in repo
- **Typecheck**: NOT_RUN — no mypy/pyright configured in repo
- **Build**: PASS — module imports without errors

---

## Requirements Check

### Task 5 Acceptance Criteria

- [x] **AC1** — `get_julian_day(dt, lat, lon) -> float` converts UTC-adjusted datetime to JD. Verified: handles timezone-aware and naive datetimes; normalises non-UTC timezones correctly via `astimezone(UTC)`.
- [x] **AC2** — `get_planet_positions(jd, ayanamsa_mode)` returns 13 bodies with correct fields (`planet_id`, `longitude`, `sign_index`, `sign_name`, `degree_in_sign`, `nakshatra_index`, `nakshatra_name`, `pada`, `retrograde`, `speed`). All fields present and structurally valid. **Caveat**: output order does not match `PLANET_NAMES_ORDERED` (see Critical finding below).
- [x] **AC3** — Rahu uses `swe.TRUE_NODE` (constant 11); Ketu is `(Rahu + 180°) % 360`. Both verified in code and tests.
- [x] **AC4** — `get_house_cusps` returns 12 cusps + Ascendant + MC for 'P' and 'W'. Verified.
- [x] **AC5** — Polar fallback: `abs(lat) > 66` triggers fallback to 'W' with `fallback=True`. Also catches pyswisseph exceptions for near-polar edge cases. Verified at `lat=70.0`.
- [x] **AC6** — `constants.py` defines planet IDs (11 direct bodies), 12 sign names, 27 nakshatra names, 15 varga divisors (D1–D60 classical set). All values verified against Task 6 AC enumerating the required set exactly.

---

## Findings

### Critical

- **`backend/app/astro/ephemeris.py:95–158` / `ephemeris.py:113–116`** — **Output order from `get_planet_positions` does not match `PLANET_NAMES_ORDERED`.**

  `PLANET_NAMES_ORDERED` places Ketu at index 8 (immediately after Rahu at 7), then Uranus(9), Neptune(10), Pluto(11), Ascendant(12). The function's implementation appends all direct planets in `PLANET_NAMES_ORDERED` order *skipping* Ketu, then appends Ketu, then Ascendant. The actual output is: `[..., Rahu(7), Uranus(8), Neptune(9), Pluto(10), Ketu(11), Ascendant(12)]`.

  The docstring states: *"List of 13 `PlanetData` instances in the canonical order defined by `PLANET_NAMES_ORDERED`."* This claim is false. The test suite does not catch this because `test_all_13_planet_names_present` uses a set comprehension (no order assertion).

  **Downstream risk**: Any code in Tasks 6, 7, 8, or the chart API that iterates the returned list by index (e.g., `planets[8]` expecting Ketu, or serializing position-indexed responses to the frontend) will silently use the wrong planet for Ketu's slot. Tasks 6 (divisional charts) and 7 (KP sublords) both receive `planet_positions` as input — if either uses index-based dispatch rather than name-based, Ketu's divisional chart positions and KP sublord mapping will be wrong for the 3 outer planet slots.

  Either the canonical order in `PLANET_NAMES_ORDERED` must be corrected to match the actual output order (Rahu, Uranus, Neptune, Pluto, Ketu, Ascendant), or the function must reorder its output to produce Ketu at index 8 before Uranus.

- **`backend/app/astro/ephemeris.py:99–103`** — **Docstring for `get_planet_positions` falsely describes the Ascendant computation.**

  The docstring says: *"The Ascendant is derived from `swe.houses()` using the Placidus system internally (its longitude matches ascmc[0] regardless of house system)."* The actual code at line 155–156 assigns `asc_lon = 0.0` directly and never calls `swe.houses()`. This contradicts the documented behaviour and will mislead Task 8 implementers who read the docstring to understand what `get_planet_positions` returns.

  The task summary correctly classifies this as a deviation, but the docstring is the specification visible to all downstream task implementers, not the summary file. It must be corrected to state that the Ascendant is a `0°` placeholder and callers must use `get_planet_positions_with_location` for a real value.

### Important

- **`backend/app/astro/ephemeris.py:9`** — **Unused import: `field` from `dataclasses`.**

  `field` is imported but never used anywhere in the file. Neither `PlanetData` nor `HouseCuspData` use `field()` in their definitions. This is dead code and will trigger `F401` under any future linting configuration.

- **`backend/app/astro/ephemeris.py:138–139`** — **Ketu inherits Rahu's speed with no sign convention documented.**

  The code assigns `rahu_entry.speed` to Ketu with the comment: *"Ketu inherits Rahu's speed (mean speed is the same, sign depends on convention)"*. In practice, Ketu moves retrograde when Rahu moves retrograde (True Node is always retrograde). For True Node (which this implementation uses), the speed is always negative. Inheriting the speed value means Ketu will correctly show as retrograde — but the Vedic tradition typically presents Ketu as retrograde by the same logic as Rahu. This is defensible but the comment "sign depends on convention" leaves ambiguity. If the planet_id `-2` is used by Task 7's KP sublord lookup, the speed sign needs to be correct for the `retrograde` flag. Verify this is intentional or document the convention clearly.

- **`backend/tests/test_ephemeris.py:178–183`** — **Known-value testing verifies only Sun sign; no other planets' positions are checked against external reference data.**

  The AC specifies *"asserting positions for a known birth datetime (e.g., a well-documented horoscope with published planet positions)"*. Only the Sun's sign (Scorpio) is checked for Nehru's chart. Moon, Mercury, Venus, Mars, Jupiter, Saturn, Rahu, Ketu positions are structurally validated (range checks) but not verified against an external reference. This is meaningful for Task 6 (Vimshottari Dasha accuracy depends on Moon nakshatra) and Task 7 (KP sublords depend on all planet longitudes). A minimum of Moon's sign/nakshatra should be asserted against a published reference to establish computation accuracy.

---

### Suggestions

- **`backend/app/astro/ephemeris.py:139`** — Ketu's `planet_id` is `-2` but the dataclass docstring only documents `-1` for Ascendant. A brief comment noting that `-2` is the implementation sentinel for Ketu (since pyswisseph has no direct Ketu body ID) would help Task 6/7 implementers pattern-match correctly.

- **`backend/app/astro/ephemeris.py:161–193`** — `get_planet_positions_with_location` hardcodes `"P"` when calling `get_house_cusps` to obtain the Ascendant. This is architecturally correct (verified: `ascmc[0]` from `swe.houses()` is identical for Placidus and Whole Sign at the same location), but the code comment does not explain this. A one-line note that "the Ascendant from `ascmc[0]` is house-system-independent" would prevent a future reviewer from mistakenly thinking this is a bug.

- **`backend/tests/test_ephemeris.py:208–216`** — `test_ascendant_placeholder_in_base_function` hardcodes `assert asc.longitude == 0.0`. If the placeholder value is ever changed (e.g., to `NaN` or `-1.0`) for better invalid-value signalling, this test would fail without the intent being obvious. A comment noting why `0.0` was chosen as the sentinel would aid maintainability.

---

## Notes on Reviewed Scope

**Placeholder Ascendant in `get_planet_positions`**: Correctly classified as a deviation in the task summary. The companion `get_planet_positions_with_location` solves it. The deviation does not break Tasks 6 or 7 provided those tasks call the location-aware variant via the chart service (Task 8). However the misleading docstring in `get_planet_positions` (Critical finding 2) does create a concrete mis-documentation risk for Task 8 implementers. The ordering bug (Critical finding 1) is the higher-severity concern since the test suite does not catch it and it can silently corrupt chart data in Tasks 6–8.

**Varga divisors**: Verified against the exact 15-entry set enumerated in Task 6 AC (`D1=1, D2=2, D3=3, D4=4, D7=7, D9=9, D10=10, D12=12, D16=16, D20=20, D24=24, D30=30, D40=40, D45=45, D60=60`). All entries match exactly. No extras or omissions.

**Test count**: 37/37 pass. Tests verify structural invariants well. Weak on cross-referencing astronomical accuracy beyond Sun sign.
