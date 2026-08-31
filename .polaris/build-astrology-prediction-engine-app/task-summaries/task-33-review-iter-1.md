# Task 33 Review — Prediction Engine (Transit Forecast + AI Narrative) — iter 1

**Commit:** `25f09a2` — "Add Task 33: prediction engine (transit forecast + AI narrative) with web UI"
**Reviewer verdict:** APPROVE

## Verification (re-run by reviewer, not trusted from summary)

- Backend pytest: **PASS** — `444 passed, 5 warnings in 4.33s`
- Frontend `npx tsc --noEmit`: **PASS** (exit 0)
- Frontend `npm test` (jest): **PASS** — 28 suites, 186 tests
- `npx next build`: **PASS** — `/api/prediction` and `/dashboard/kundlis/[id]/predictions` present in route output
- Scope: `git show 25f09a2 --stat` confirms exactly the 12 planned files, all CREATE except `main.py` (the two-line router registration). `status.json` untouched. No unrelated files.

## Independent ephemeris sanity check

I wrote my own daily pyswisseph scan (Lahiri sidereal, 00:00 UT, `swe.TRUE_NODE`) independent of the project code and of the test suite, and confirmed:

- Saturn: sign change during **2025-03-29** → Pisces (index 11). Matches published Lahiri date (Mar 29, 2025).
- Jupiter: crossing during **2025-05-14** → Gemini (index 2); second crossing during **2025-12-05** → Gemini (index 2) — i.e., retrograde re-entry Cancer→Gemini, confirming the engineer's correction was right and the original test's Gemini→Taurus expectation was wrong (the engine enters Cancer Oct 2025 first, so Dec 5 can only be Cancer→Gemini).
- Rahu (True Node): crossing during **2025-05-29** → Aquarius (index 10); Ketu = opposite, Leo, same day. Matches published node-transit data.

The engine's date-attribution logic (`transit_forecast.py:118-134`) is correct: it samples signs at 00:00 UT on day N and N+1 and attributes the crossing to day N — the calendar day during which the boundary was crossed — which is the convention published panchang sources use for late-in-day crossings (e.g. Saturn's ~16.4h UT crossing on 2025-03-29).

## Acceptance criteria check

1. **`find_upcoming_ingresses` identifies known sign-change dates** — MET. Tests assert Saturn 2025-03-29, Jupiter 2025-05-14, Jupiter retrograde 2025-12-05 (Cancer→Gemini), Rahu/Ketu 2025-05-29; independently reproduced above.
2. **403/404/402 mirroring Task 31** — MET. `prediction.py:45-55` replicates `ai_chat.py`'s 404-then-403 ownership checks verbatim. `prediction_service.get_prediction` calls `check_and_consume_quota` at step 1, *before* `generate_chart`, the scan, and `generate_text` — identical ordering to `chat_service.py:184` (quota first, chart second). Both service-level and endpoint-level tests assert `generate_chart.await_count == 0` and `generate_text.await_count == 0` on the 402 path, so the AI call provably never fires on quota exhaustion.
3. **Real transit timeline, no hardcoded data** — MET. `TransitTimeline.tsx` maps `result.ingresses` directly (planet, from_sign → to_sign, date); grep shows no transit data literals in any frontend file. Empty state renders only for a genuinely empty API list.
4. **Submission renders narrative, highlights, quota counter** — MET. `PredictionView` → `usePrediction.getPrediction` POSTs `/api/prediction` with `kundli_id`/`category`/optional trimmed `question`; `PredictionOutput` renders `result.narrative`, `result.highlights` chips, and `QuotaCounter` from `free_questions_remaining`/`token_balance` in the same response (no second request).

## Additional checks

- **Timeline is quota-free / deterministic**: The scan runs in-process with no quota interaction; quota is consumed only for the narrative. The timeline data rides along in the same response as the (quota-gated) narrative — there is no separate timeline endpoint, which is acceptable: the plan says the scan itself is deterministic and quota-free, which it is, and no standalone transit endpoint was specified. Note as an observation that the timeline is not visible until the first (quota-consuming) prediction succeeds.
- **Proxy JWT**: `route.ts:33-37` resolves the session once, mints via `getBackendToken(session)`, never forwards the Auth.js cookie; 401 when no token. Mirrors `/api/ai/chat`. Upstream statuses pass through verbatim (`route.ts:84`).
- **Server Component guard**: `predictions/page.tsx` matches the Task 29/32 pattern exactly — `auth()` redirect → single collapsed `notFound()` for missing/foreign kundli.
- **Code quality**: `prediction_service.py` closely follows `chat_service.py`'s structure (persona constant, lenient JSON parse with fallback, `_summarize_natal`, quota-first ordering). No dead code or unused imports found in the diff.

## Findings

### Critical
None.

### Important
None.

### Suggestions
- `backend/tests/test_transit_forecast.py:8-9` and `:51`: the module and test docstrings still say "Jupiter retrogrades back into **Taurus** on 2025-12-05" and "Rahu → **Libra**" — stale text from the pre-correction expectations. The assertions themselves are correct (Cancer→Gemini, Pisces→Aquarius); only the prose is out of date.
- `backend/tests/test_transit_forecast.py:118`: the field-presence assertion is a tautology (`set(e.__dict__) | {...same keys}` is always a superset of itself) and effectively asserts nothing; line 122 already covers the type check. Could be simplified to `assert set(e.__dict__) >= {"planet", "from_sign", "to_sign", "date"}`.
- `frontend/components/predictions/TransitTimeline.tsx:29` and `PredictionOutput.tsx:40`: index-keyed composite keys are fine here (list is append-only per render), no action needed — noted only for consistency with the house keying pattern.
- Summary's noted follow-ups (generic `_DEFAULT_HIGHLIGHTS`, `30 * FORECAST_MONTHS` vs calendar months) are reasonable known trade-offs, non-blocking.
