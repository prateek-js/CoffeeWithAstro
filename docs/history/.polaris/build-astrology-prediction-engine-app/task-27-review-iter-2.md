# Task 27 Review — Iteration 2

## Verdict
APPROVE

## Summary
Verified the iteration-2 fix cycle for Task 27 (Ashta Koota Synastry Engine). Both Critical findings (Nadi Rohini/Mrigashira swap, Vashya Sag/Cap pada-parity rule) are fixed correctly, both Important findings (published reference pair, docstring honesty) are addressed, and all four Suggestions were implemented. Mutation testing confirms the new regression tests actually fail against the old bugs. Full suite green: 66 synastry / 379 total.

## Verification
- Tests (synastry): PASS — 66 passed
- Tests (full): PASS — 379 passed
- Mutation test (Nadi): restored old swapped array → `test_rohini_vs_pushya_scores_8` FAILS (correctly killed). Restored.
- Mutation test (Vashya): restored the old `pada <= 2` half rule → 6 of 9 `TestVashyaSagCapRegression` tests FAIL (moola p3, U.Ashadha p2-Cap, U.Ashadha p1-Sag, Shravana p3, Dhanishta p1/p2, P.Ashadha p2). Restored; suite green again.
- Published reference: fetched `all_nak_pad_boy_girl.txt` live from PyJHora master (11,664 rows). Row `[1, 1, 17, 4, ...]` = Ashwini p1 (boy) vs Anuradha p4 (girl) reads `varna 0, vasiya 1.0, gana 6, tara 1.5, yoni 1, maitri 5.0, bhakoot 0, nadi 8, total 22.5` — exactly matching `TestPublishedReferencePair`'s expectations and total. The source is genuine and independent of this codebase.
- Scope check: `git diff HEAD` shows only `backend/app/main.py` (2-line router registration); synastry.py, routers, schemas, tests are new untracked files with no endpoint/API drift.

## Requirements Check
- [x] AC 1: met — `compute_ashta_koota(moon_a, moon_b)` public signature unchanged; returns 8 `FactorScore`s + total/max/percentage (synastry.py:429-519). The new nakshatra parameter on `_vashya`/`_vashya_group` is private-only.
- [x] AC 2: met — Nadi array (synastry.py:380-386) verified entry-by-entry: all six blocks are `["Adi","Madhya","Antya","Antya","Madhya","Adi"]`, Rohini (idx 3)=Antya, Mrigashira (idx 4)=Madhya, matching PyJHora's `bvk=[0,1,2,2,1,0]`. Vashya table (synastry.py:136-145) matches the corrected split exactly. Non-Sag/Cap sign paths untouched.
- [x] AC 3: met — endpoint tests unchanged from iter 1 (404/403 both partners, 404-before-403 ordering).
- [x] AC 4: met — `await_count == 2` chart-service test still present and passing.

## Findings

### Critical
None.

### Important
None. Both iteration-1 Criticals are verified fixed and mutation-tested; both Importants are resolved (the published-pair test is genuine — independently fetched and grepped the cited source row; the docstring now honestly separates exact-match factors, PyJHora-inconsistency factors, and the 4 deliberate deviations, and the Nadi comment no longer contradicts the array).

### Suggestions
- **backend/app/astro/synastry.py:152-156**: `_vashya_group` silently falls through to `"Keeta"` if a (nakshatra, pada) key is missing for Sag/Cap. The table currently covers all 18 valid padas, but a typo in a future edit would surface as Keeta rather than a loud error. A `raise`/fallback assertion would be more defensive. Non-blocking.
- **backend/tests/test_synastry.py:283-287**: `test_rohini_vs_mrigashira_scores_8` honestly documents itself as a pin (not a bug-catcher), and the mutation run confirmed the Rohini-vs-Pushya test is the one that kills the swap — fine as-is.

The published-pair test satisfies the spec's "known reference pair with a published Guna Milan score" requirement: the row was spot-checked against the live upstream file, the engine computes an identical 8-factor breakdown and total 22.5, and the test's NOTE correctly scopes the reference's independence (PyJHora database, not this codebase) and states the documented deviations don't apply to this pair.

Files reviewed:
- /Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/astro/synastry.py
- /Users/pdesai/Coding/Work/CoffeeWithAstro/backend/tests/test_synastry.py
- /Users/pdesai/Coding/Work/CoffeeWithAstro/backend/app/main.py (2-line registration only)
