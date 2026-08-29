# Task 27 Review — Iteration 1

## Verdict
REQUEST_CHANGES

## Summary
Reviewed the uncommitted Task 27 changes (5 files: synastry engine, router, schemas, main.py registration, tests). The implementation is structurally solid — endpoint auth/404/403 logic and chart_service reuse are correct and tested, tests pass (54 synastry / 367 full). However, the lookup tables were verified byte-for-byte against PyJHora's actual `compatibility.py` source (fetched from GitHub) and **two genuine classical-table bugs** were found: the Nadi array has Rohini/Mrigashira swapped (contradicting both PyJHora and the module's own docstring), and the Vashya Sag/Capricorn "pada-parity" half rule misclassifies several nakshatra padas that are unambiguously in the sign's first half.

## Verification
- Tests (synastry): PASS — `.venv/bin/python -m pytest tests/test_synastry.py` → 54 passed
- Tests (full): PASS — 367 passed
- Lint: NOT_RUN (not configured)
- Typecheck: NOT_RUN (not configured)
- Build: N/A (pytest is the project's verification)
- Table cross-check: DONE — fetched `src/jhora/horoscope/match/compatibility.py` and `src/jhora/utils.py` from PyJHora master; diffed every table. Web search was unavailable (gateway 503), so the second-source check for Nadi relied on a fetched page's quoted standard classification, which agrees with PyJHora.

## Requirements Check
- [x] AC 1: met — `compute_ashta_koota(moon_a, moon_b)` returns 8 `FactorScore{name, score, max_score, insight}` + `total_score`/`max_score=36`/`percentage` (synastry.py:377-467)
- [ ] AC 2: **partially met** — 6 of 8 factor tables verified correct; Nadi (2 wrong cells) and Vashya (half-boundary rule) are incorrect for specific Moon positions. See Critical findings.
- [x] AC 3: met — router fetches both rows, 404 before 403 per kundli, checks `kundli.user_id != user.user_id` for **both** A and B (routers/synastry.py:48-59); tests cover 404-a, 404-b, 403-a, 403-b
- [x] AC 4: met — endpoint calls the same `generate_chart` (house_system "P", same as chart.py default) for both kundlis and extracts Moon from `planets`; tested with `await_count == 2` (test_synastry.py:502-527)

## Findings

### Critical

1. **backend/app/astro/synastry.py:328-334 — Nadi array has Rohini and Mrigashira swapped.** PyJHora's mapping is `bvk = [0,1,2,2,1,0]` repeating (0=Adi): Rohini (idx 3) = 2 = **Antya**, Mrigashira (idx 4) = 1 = **Madhya**. The standard published classification (cross-checked) also says Antya: Krittika, **Rohini**, Ashlesha… and Madhya: Bharani, **Mrigashira**, Pushya…. The implementation's array gives Rohini="Madhya", Mrigashira="Antya". Ironically, the module's own docstring comment (lines 320-326) says the correct thing — the array betrays its own documentation. Impact: any pair with one Moon in Rohini or Mrigashira and the other in a Madhya/Antya nakshatra is mis-scored by 8 points — the single largest factor. Example: Rohini vs Pushya → implementation 0 (same "Madhya"), correct answer 8 (Antya vs Madhya). Fix: change `_NADI_BY_NAKSHATRA` entries at idx 3 to "Antya" and idx 4 to "Madhya" (i.e., block 0-5 should be `["Adi","Madhya","Antya","Antya","Madhya","Adi"]`, matching blocks 6-11 which are already correct).

2. **backend/app/astro/synastry.py:104-118 — Vashya Sag/Capricorn half rule misclassifies Moola 3-4 and U.Ashadha 1-4.** The rule keys only on the Moon's own nakshatra pada (`pada <= 2 → first half`), but the sign halves are defined by **degree within the sign**, and pada boundaries do not align with the 15° boundary (PyJHora's own TODO in `vasiya_porutham` explicitly warns: "Rasi half does not map to exactly patham 1/2 or 3/4. Rasi half is equal to 4.5 paadham precisely."). Concretely, with exact degrees:
   - **Moola padas 3-4** (Sag 6.67°-13.33°): unambiguously first half → Manava. Implementation returns Chatushpada. PyJHora's documented split (first half = Moola 1-4, P.Ashadha 1-2) agrees with exact degrees here.
   - **U.Ashadha p1** (Sag 26.67°-30°): second half → Chatushpada. Implementation returns Manava.
   - **U.Ashadha p2-4** (Cap 0°-10°): first half (all < 15° of Cap) → Chatushpada. Implementation returns Jalachara for all three padas.

   Correct pada-keyed approximation (per PyJHora's documented split): Sag → Manava for Moola (any pada) and P.Ashadha 1-2; Chatushpada for P.Ashadha 3-4 and U.Ashadha p1. Cap → Chatushpada for U.Ashadha p2-4 and Shravana 1-2; Jalachara for Shravana 3-4 and Dhanishta 1-2. The current code affects ~3.7% of births (one partner) on the Vashya factor. The existing tests (`test_sagittarius_halves`, `test_capricorn_halves`) happen to use Moola p1 and P.Ashadha p3 / Shravana p1 / Dhanishta p3 — exactly the cells where the wrong rule still agrees — so they don't catch it (see also Important #2 on tautology).

### Important

1. **backend/tests/test_synastry.py:272-296 — testing requirement only partially met: no externally published reference-pair total.** The spec asks for tests "against a known reference pair with a published Guna Milan score." The 28/36 (self-match) and 33/36 (Ashwini-Aries vs Bharani-Aries) totals were derived from the implementation's own tables, so they cannot catch a systematically wrong table (as the two Critical findings prove — a wrong cell can coexist with a passing "totals" test). The per-factor tests are individually grounded in classical values and were verified, but the spec's spirit requires at least one end-to-end pair whose total is quoted from an independent published source. Fix: pick a pair (e.g., from a published Guna Milan table or a reputable calculator), record its published 8-factor scores and total, and pin them in the test. If the totals then disagree with the implementation, that's a table bug, not a test bug.

2. **backend/app/astro/synastry.py:17-29 (module docstring) — verification claims are overstated.** The docstring says the tables were "cross-checked against PyJHora", but the Nadi array demonstrably does not match PyJHora (two swapped cells, undocumented), and the Vashya half approximation differs from PyJHora's documented split without being flagged as a deviation (only Varna and Graha Maitri deviations are documented). The Nadi docstring comment (lines 320-326) also contradicts the array directly below it. Fix the docstring as part of fixing the arrays.

### Suggestions

1. **backend/app/astro/synastry.py:136-137 and test_synastry.py:98-100 — same-nakshatra Tara rationale is wrong (score coincidentally right).** The code comment says "same nakshatra gives count 27 → 27 % 9 = 0 → Tara 9", and the test repeats it. But `((nak_to - nak_from) % 27) + 1` yields **1** (Janma tara, auspicious → 1.5) for the same nakshatra, not 27. Both give 3.0 total so behavior is unchanged, but the documented reasoning is incorrect and will mislead a future maintainer. Note also that PyJHora's `nakshathra_porutham` awards 1.5 when count%9 ∈ {3,5,7} — the *inverse* of the classical rule the implementation (correctly) encodes; the docstring's blanket "verified against PyJHora" claim should not be read as covering Tara.
2. **backend/app/astro/synastry.py:226-233 — Graha Maitri scale deviation deserves a worked example in the docstring.** PyJHora's `raasi_adhipathi_array` is inconsistent with the published scale (e.g., PyJHora gives Sun-Mercury 4.0 where friend+neutral scale gives 3; Mars-Venus 3.0 where both-neutral gives 2.5). The chosen scale is a defensible published standard, but since the user is a domain practitioner, list one or two concrete differing cells in the docstring so the choice can be reviewed consciously.
3. **backend/tests/test_synastry.py:489-491 — leftover editorial comment** ("total 28 like the self-match? … = 33") reads as unresolved thinking; clean it up.
4. Vashya `_VASHYA_MATRIX` indexing `[girl][boy]` via `matrix[gj][gi]` is consistent with PyJHora's `VasiyaArray[Gvk][Bvk]` — verified correct; no change needed, but a one-line comment naming PyJHora's variable names would help future audits.

## Notes for the fix cycle
1. Fix the two Nadi cells (synastry.py:328-334) and add tests for Rohini-vs-Pushya (expect 8) and Rohini-vs-Mrigashira (expect 8, currently 8 either way — the swap is only visible against third nakshatras).
2. Rewrite `_vashya_group` to key on (nakshatra, pada) as documented above; add regression tests for Moola p3 (expect Manava) and U.Ashadha p2-3 in Capricorn (expect Chatushpada).
3. Add at least one externally-published reference-pair test with a cited total.
4. Correct the module docstring and the Tara comment.
5. Endpoint, auth, 404/403 ordering, and chart_service integration all verified correct — no schema/router changes are needed.

Sources:
- [PyJHora compatibility.py (verified tables)](https://github.com/naturalstupid/PyJHora/blob/master/src/jhora/horoscope/match/compatibility.py)
- [PyJHora utils.py (count_stars)](https://github.com/naturalstupid/PyJHora/blob/master/src/jhora/utils.py)
