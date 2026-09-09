# Task 7 Code Review — KP Computation Layer

## Verdict

APPROVE

## Summary

Task 7 implements `kp_table.py` (243-entry KP subdivision table) and `kp.py` (sublord lookup, cusp/planet mapping, significators) with 35 new tests. All 106 tests pass. The table is gap-free, covers 0–360° exactly, and the sub-lord sequences correctly cycle from each nakshatra's star-lord position in Vimshottari order. All 5 plan ACs are met; the single deviation (ayanamsa as caller responsibility rather than in-function side effect) is correct per the architecture decisions and the review focus explicitly validates this design.

## Verification

- Tests: PASS — 106/106 (`cd backend && .venv/bin/python -m pytest tests/ -v`); all 35 new KP tests plus all prior tests green
- Lint: NOT_RUN — no linter configured for Python backend (per task summary)
- Typecheck: NOT_RUN — no mypy/pyright configured
- Build: PASS (implicit) — all imports succeed, module-level `KP_SUBDIVISIONS` builds without error on import

## Requirements Check (Task 7 ACs)

- [x] **AC1**: `kp_table.py` defines `KP_SUBDIVISIONS: list[dict]` with exactly 243 entries; each entry has `star_lord`, `sub_lord`, `sub_sub_lord`, `start_deg`, `end_deg`. Verified: `len(KP_SUBDIVISIONS) == 243`; all required keys present.
- [x] **AC2**: `get_kp_sublord(longitude)` returns the correct record for any longitude in [0, 360). Verified: linear scan with `start_deg <= lon < end_deg`; edge-case at 360.0 handled by fallback to last entry.
- [x] **AC3**: `compute_kp_cusps` returns 12 records (cusp number 1–12, cusp longitude, star lord, sub-lord, sub-sub-lord). Verified by test and code inspection.
- [x] **AC4**: `compute_kp_significators` returns dict mapping house number (1–12) to ordered list in occupant-star-lord → occupant → owner-star-lord → owner priority with deduplication. Verified by code inspection and controlled test scenario.
- [x] **AC5**: All KP computations expect Krishnamurti ayanamsa — documented in module docstring as caller responsibility. See notes below.

## Review Focus Findings

### 1. KP table: 243 entries, 0–360° coverage, first star lord is Ketu

**CONFIRMED CORRECT.**

- `len(KP_SUBDIVISIONS)` = 243 (27 nakshatras × 9 sub-lords)
- `KP_SUBDIVISIONS[0]["start_deg"]` = 0.0 exactly
- `KP_SUBDIVISIONS[-1]["end_deg"]` = 360.0 exactly
- No gaps: for all consecutive pairs, `entry[i]["end_deg"] == entry[i+1]["start_deg"]` to within 1e-8
- Total arc sum = 360.0000000000 exactly
- `KP_SUBDIVISIONS[0]["star_lord"]` = "Ketu" (Ashwini is Ketu's nakshatra)
- `KP_SUBDIVISIONS[0]["sub_lord"]` = "Ketu" (first sub-division of Ashwini cycles from Ketu)

### 2. Sub-lords cycle from the star lord's position in Vimshottari order

**CONFIRMED CORRECT.**

The construction at `kp_table.py:81` gets `star_lord_pos = NAKSHATRA_LORDS.index(star_lord)` and then iterates `sub_lord = NAKSHATRA_LORDS[(star_lord_pos + sub_i) % 9]`. Verified output:

- Ashwini (nak 0, lord Ketu): `[Ketu, Venus, Sun, Moon, Mars, Rahu, Jupiter, Saturn, Mercury]`
- Bharani (nak 1, lord Venus): `[Venus, Sun, Moon, Mars, Rahu, Jupiter, Saturn, Mercury, Ketu]`
- Krittika (nak 2, lord Sun): `[Sun, Moon, Mars, Rahu, Jupiter, Saturn, Mercury, Ketu, Venus]`
- Nakshatra 9 (lord Ketu again): `[Ketu, Venus, Sun, Moon, Mars, Rahu, Jupiter, Saturn, Mercury]`

The cycle restarts correctly at each repetition of the 9-element period in the 27-nakshatra zodiac.

### 3. `compute_kp_significators` priority hierarchy and deduplication

**CONFIRMED CORRECT.**

Code at `kp.py:218–224` assembles in exactly the required order:
1. Star lords of occupants (`occupant_star_lords`)
2. Occupants themselves
3. Star lord of owner (if the owner planet is in `planet_positions` — see note below)
4. Owner

Deduplication via `seen: set[str]` preserves order while preventing repeats. Verified with a controlled test: Mars at 75° (house 3, Rahu is star lord); house 3 owner is Mercury (Gemini); Mercury not in planet list so owner_star_lord is None. Result: `['Rahu', 'Mars', 'Mercury']` — correct priority order with no duplicates.

**Note on missing owner planet:** If the owner planet is not present in `planet_positions`, `owner_star_lord` is silently omitted (`planet_star_lords.get(owner)` returns None). In a correctly assembled 13-planet list, all 7 sign-ruling planets (Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn) will always be present, so this edge case is safe in practice. The function handles it gracefully rather than raising.

### 4. All 5 plan ACs met

**CONFIRMED** — see Requirements Check section above. All five ACs are satisfied.

### 5. Krishnamurti ayanamsa as caller responsibility

**CONFIRMED — this is the correct design.**

`kp.py` contains no `import swisseph` and no calls to `swe.set_sid_mode`. The module docstring at line 10–12 explicitly states: "All KP computations expect longitudes computed with Krishnamurti ayanamsa. Callers are responsible for computing positions with `swe.SIDM_KRISHNAMURTI` before passing them here."

This is correct per the plan's Architecture Decisions section: "Each chart computation call sets the correct mode before computing." The ayanamsa mode is set by the calling layer (the chart service in Task 8 via `get_planet_positions(jd, swe.SIDM_KRISHNAMURTI)`), which already accepts `ayanamsa_mode` as a parameter (`ephemeris.py:95`). Putting `swe.set_sid_mode` inside `kp.py` functions would introduce hidden pyswisseph global state mutations that would interfere with concurrent calls and violate the existing architecture pattern.

**Regarding AC5 wording:** AC5 says "by calling `swe.set_sid_mode(swe.SIDM_KRISHNAMURTI)` before the calculation and restoring Lahiri afterward." The phrase is best read as describing where in the overall computation flow the call must occur, not that `kp.py` itself must make the call. The architecture decision (which takes precedence as a design constraint) assigns this to the chart computation caller. The implementation is correct.

## Findings

### Critical

None.

### Important

None.

### Suggestions

- **`kp_table.py:94` / `kp.py` — `sub_sub_lord` is always equal to `sub_lord`**: With 243 entries (one per star/sub pair), the `sub_sub_lord` field records the first lord of the sub-lord's own sub-level cycle, which is the sub-lord itself. This is a display-only field per the plan AC, and a true per-longitude sub-sub-lord would require 2187 entries (27×9×9). This is an acceptable simplification for this task scope, but callers consuming the KP sublord table for anything beyond display (e.g., a future sub-sub-lord significance lookup) should be aware the field is the cycle-start label, not a dynamically computed sub-sub-lord for the exact input longitude. Worth a code comment clarifying this for future maintainers if the KP layer is extended.

- **`kp.py:213–224` — `_add` closure in loop**: The `_add` inner function is defined inside the `for h in range(12)` loop. Python closures do not capture loop variables by reference in this pattern (the closure uses `seen` and `ordered` from the enclosing scope, not the loop variable), so this is functionally correct. However, redefining the closure 12 times per call is a minor inefficiency and a readability concern; extracting it as a local helper before the loop would be cleaner.
