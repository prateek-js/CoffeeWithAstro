# Task 30 Summary: AI Provider Integration — LLM Service + Token/Quota Enforcement

## What Was Implemented
- `backend/app/services/ai_provider.py`: Gemini wrapper via `google-genai` with `generate_text(system_prompt, user_prompt)` (JSON-mode `response_mime_type=application/json`) and `generate_vision(system_prompt, user_prompt, image_bytes, mime_type)` (in-memory `types.Part.from_bytes`). Lazy client singleton keyed off `settings.GEMINI_API_KEY`; when unset (or on API failure) both return a clearly-labeled deterministic canned JSON string prefixed with `[LOCAL CANNED RESPONSE — GEMINI_API_KEY not configured]` — mirroring the reference prototype's `server.ts` graceful degradation, so local dev/CI never needs a live key.
- `backend/app/services/ai_quota.py`: `check_and_consume_quota(user_id, db) -> QuotaResult` implementing requirements #36–41 — first 10 calls increment `Subscription.freeQuestionsUsed` (returning `free_questions_remaining`), then each call deducts 1 from `tokenBalance`, then a 402 with `{"error": "quota_exhausted"}` is raised once both are exhausted. A missing Subscription row is treated as FREE tier with zero usage (full free allowance); the helper never creates the row (that stays in Task 20's signIn logic). Each consumed call applies the state change and commits exactly once, so a failed AI call afterwards doesn't roll back or double-charge within the request.
- Config: `GEMINI_API_KEY` (default empty) and `GEMINI_MODEL` (default `gemini-2.0-flash`) added to `app/config.py::Settings`, `.env.example`, and `google-genai` added to `requirements.txt` (installed in backend/.venv: google-genai 1.47.0).
- Tests: `tests/test_ai_provider.py` (mocked Gemini client — success path asserting model/contents/JSON-mode config, no-key fallback, exception fallback, vision image part assertions) and `tests/test_ai_quota.py` (free-counter increment through call 10, token deduction from call 11, 402 exhaustion, missing-row behavior, commit-once transactionality) — following the repo's existing fake-AsyncSession `_CapturingDB` conventions.

## Files Modified
- `backend/app/services/ai_provider.py` — CREATE: Gemini text/vision wrapper with canned fallback
- `backend/app/services/ai_quota.py` — CREATE: quota helper (10 free → tokens → 402)
- `backend/app/config.py` — added `GEMINI_API_KEY`, `GEMINI_MODEL`
- `backend/requirements.txt` — added `google-genai`
- `backend/.env.example` — added `GEMINI_API_KEY`, `GEMINI_MODEL`
- `backend/tests/test_ai_provider.py` — CREATE: 6 tests
- `backend/tests/test_ai_quota.py` — CREATE: 6 tests

## Verification
- Tests: passed — 420 passed (12 new) in `backend/.venv`, full suite
- Lint: skipped — no linter configured in backend
- Typecheck: skipped — no typecheck configured in backend
- Build: skipped — no separate build step for the FastAPI backend

## Deviations
- **[auto-fix]**: Initial tests lacked `pytest.mark.asyncio` collection config (async tests failed with "async def functions are not natively supported") → added `pytestmark = pytest.mark.asyncio` to both new test modules, matching the repo's per-test decorator convention — Files: `backend/tests/test_ai_provider.py`, `backend/tests/test_ai_quota.py`

## Fix Iteration 1

## Findings Addressed
- **Finding 1 (missing-Subscription-row monetization bypass)**: Resolved by failing closed. Chose the "missing row = immediately quota-exhausted with 402" option rather than auto-creating a FREE row, because (a) the repo has no backend row-creation pattern to mirror — Task 20 creates the row in the frontend Auth.js signIn hook (`frontend/auth.ts`), and `subscription_service.get_subscription` is deliberately read-only, and (b) the plan constraint "the helper does not itself create the record" is preserved while closing the unbounded-untracked-allowance hole. A missing row now means the signIn upsert failed or the row was deleted — an anomaly, not a fresh signup state — so `check_and_consume_quota` raises `HTTPException(402, {"error": "quota_exhausted"})` on that path. The invariant holds: a row-less user can never get an unbounded untracked free supply. The old `test_missing_subscription_row_treated_as_free_with_full_allowance` (which codified the bypass) was replaced with `test_missing_subscription_row_fails_closed_with_402`, which asserts the 402 plus `db.commit_count == 0` (also addressing the review's suggestion that the row-less test pin "no commit occurred").
- **Finding 2 (concurrency double-spend)**: Added `SELECT ... FOR UPDATE` row locking. `get_subscription` gained a `for_update: bool = False` keyword that appends `.with_for_update()` to the select; `check_and_consume_quota` now reads with `for_update=True`, so concurrent requests for the same user serialize on the row lock and cannot double-spend `freeQuestionsUsed` or `tokenBalance`. The existing `_CapturingDB` fake already ignores statement modifiers (`MagicMock` result), so no fake change was needed — consistent with the repo's fake-AsyncSession convention.
- **Suggestion (no-op commit on exhausted path)**: Removed the trailing `await db.commit()` on the 402 path in `ai_quota.py`; the detail dict is now a module-level constant used by both raise sites.
- **Suggestion (docstring accuracy)**: `ai_quota.py` module docstring now states the fail-closed row-less behavior and rewords the transactionality note to "callers must invoke at most once per request" (caller contract, not self-enforced). `ai_provider.py` module docstring now documents the `FALLBACK_MARKER` prefix as the intended degradation-detection mechanism for Task 31/33/34 callers and warns that `_extract_text` can return `""` for a well-formed but empty Gemini response.
- Suggestions not applied (documented, left as-is): the exception-path canned fallback itself (kept — mirrors reference `server.ts`, clearly labeled, and callers are now pointed at `FALLBACK_MARKER`); a test for `_extract_text` returning `""` (out of scope for a quota/provider wrapper test cycle; the docstring now flags the contract).

## Files Modified
- `backend/app/services/ai_quota.py` — fail-closed 402 on missing row; `FOR UPDATE` read via `get_subscription(for_update=True)`; removed no-op commit; docstring corrections (fail-closed behavior, caller-invokes-once contract)
- `backend/app/services/subscription_service.py` — `get_subscription` gained `for_update` keyword appending `.with_for_update()` (default False, so all existing callers unchanged)
- `backend/app/services/ai_provider.py` — module docstring: `FALLBACK_MARKER` as the degradation signal, and the empty-string `_extract_text` caveat for callers
- `backend/tests/test_ai_quota.py` — replaced row-less full-allowance test with `test_missing_subscription_row_fails_closed_with_402` (asserts 402, `commit_count == 0`)

## Verification
- Tests: passed — 420 passed (full backend suite, `backend/.venv`, `pytest tests/`)
- Lint: skipped — no linter configured in backend (unchanged from prior iteration)
- Typecheck: skipped — no typecheck configured in backend
- Build: skipped — no separate build step for the FastAPI backend
