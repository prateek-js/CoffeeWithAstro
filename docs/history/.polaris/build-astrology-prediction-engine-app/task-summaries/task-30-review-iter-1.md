# Task 30 Review — Iteration 1

Task: AI Provider Integration — LLM Service + Token/Quota Enforcement (commit `7b38d4b`)
Scope reviewed: `backend/app/services/ai_provider.py`, `backend/app/services/ai_quota.py`, `backend/app/config.py`, `backend/.env.example`, `backend/requirements.txt`, `backend/tests/test_ai_provider.py`, `backend/tests/test_ai_quota.py`

## Verdict
REQUEST_CHANGES

## Summary
The implementation is clean, well-documented, and matches the plan's shape (Gemini wrapper with canned fallback; 10-free-then-tokens quota helper; 402 `quota_exhausted`). Tests pass (12 new, 420 total). However, this is a monetization-critical component and there is one Important hole: the missing-Subscription-row path returns "full free allowance" **without persisting anything**, so a user with no Subscription row gets unbounded free AI calls — the helper both never charges and never records usage, defeating requirement #37/#39 enforcement for that user. The plan text did specify this reading, so the implementer followed instructions, but the resulting behavior is a monetization bypass that a fix cycle should close (see Finding 1 and the note under it).

## Verification
- Tests (new modules): PASS — 12 passed (`backend/.venv`, `pytest tests/test_ai_provider.py tests/test_ai_quota.py`)
- Tests (full backend suite): PASS — 420 passed
- Lint: NOT_RUN — no linter configured in backend (confirmed: no ruff/flake8 config present)
- Typecheck: NOT_RUN — no typecheck configured in backend
- Build: N/A — FastAPI backend has no separate build step

## Requirements Check (requirements #36–41 + plan ACs)
- [x] AC 1 — `generate_text`/`generate_vision` call Gemini when key set, canned fallback when unset, without raising: MET. Both paths tested; failure-path also degrades to fallback (logged via `logger.exception`).
- [x] AC 2 — first 10 calls increment `freeQuestionsUsed`, then `tokenBalance` -= 1, then 402 `quota_exhausted`: MET (`ai_quota.py:56-79`); tests cover calls 1, 10, 11, and exhaustion.
- [ ] AC 3 — missing Subscription row = FREE tier with 0 usage, row never auto-created: **partially met / problematic**. Row is never created (correct — only a SELECT runs), and the read is FREE-tier-with-zero-usage as the plan specified. But the QuotaResult is returned **without any state change or persistence**, so every request for a row-less user re-grants a full free allowance. See Finding 1.
- [x] AC 4 — transactionality: MET for the stated AC. One commit per consumed call, applied before commit; a failed AI call afterwards does not roll back or double-charge. The "no double-charge on retry" property rests on the caller invoking the helper once per request — that discipline is documented in the module docstring and is Task 31/33/34's obligation, which is acceptable at this layer.

Testing expectation ("unit — pytest for ai_provider.py mocking the Gemini client... pytest for ai_quota.py asserting free counter, deduction, 402"): honored — 6 + 6 tests, Gemini client mocked at the module singleton, no live network.

## Findings

### Critical
None.

### Important
- **backend/app/services/ai_quota.py:54-57 (missing-Subscription-row path)**: When `get_subscription` returns `None`, the helper returns `QuotaResult(free_questions_remaining=10, token_balance=0)` and persists nothing. A user with no Subscription row therefore gets **unlimited free AI calls** — each request reads "0 usage" again and nothing is ever written, so neither the free counter nor token deduction ever applies. Requirement #37/#39 quota enforcement is fully bypassed for such users. This is plan-specified wording ("treated as FREE tier with 0 usage (full free allowance)"), and Task 20 auto-creates the row on signIn, so in the happy path this is a narrow race — but any user whose Subscription row creation failed or was deleted permanently escapes all charges. The implementer implemented the plan faithfully; the fix (e.g., treating a missing row as first-free-question consumption via an upsert of `freeQuestionsUsed = 1`, or at minimum logging/alerting on the rowless path) is small and does not require replanning — hence REQUEST_CHANGES, not ESCALATE. There is no test asserting repeated row-less calls stay bounded; the existing `test_missing_subscription_row_treated_as_free_with_full_allowance` only asserts a single call's shape and in fact codifies the bypass.
- **backend/app/services/ai_quota.py:56-79 (no concurrency guard)**: The read-modify-write on `free_questions_used` / `token_balance` uses a plain `SELECT` then in-Python increment + commit, with no `SELECT ... FOR UPDATE` or optimistic guard. Two concurrent requests for the same user can both read `free_questions_used=9` and both "consume" the 10th free question (or both deduct from the same token balance), i.e., double-spend / lost-increment across requests. The plan's AC only covers retry-within-a-request, so this is not an AC violation, but for a monetization-critical helper serving three AI features it should be fixed in this layer rather than left to callers.

### Suggestions
- **backend/app/services/ai_quota.py:78**: `await db.commit()` on the exhausted path is a no-op commit — misleading; remove it or replace with a comment. (Harmless.)
- **backend/app/services/ai_provider.py:107-113 / 139-144**: The exception-path fallback (API failure → canned response) goes beyond the plan's "fallback when GEMINI_API_KEY is unset." It mirrors the reference `server.ts` and is clearly labeled, so it is a reasonable extension, but Task 31/33/34 callers will serve canned content as a normal response while quota was already consumed. Callers should be reminded (or the docstring here should state) that the `FALLBACK_MARKER` prefix is the intended way to detect degradation. Also note `_extract_text` can return `""` for a well-formed but empty Gemini response — callers must handle an empty string, which is not covered by any test.
- **backend/app/services/ai_quota.py:23-31 (docstring)**: The docstring's "no double-charge on retry within the same request" claim is a caller contract, not something this module enforces. Consider rewording to "callers must invoke at most once per request" so the invariant isn't read as self-enforcing.
- **backend/tests/test_ai_quota.py:96**: The assertion `db.captured_stmt is not None` verifies a SELECT ran but not that *no INSERT/commit* occurred; asserting `db.commit_count == 0` would more directly pin the "helper never creates the row" behavior.

## Notes
- 402 shape: `HTTPException(402, detail={"error": "quota_exhausted"})` serializes as `{"detail": {"error": "quota_exhausted"}}` in FastAPI's body. The plan's wording "raising a 402 with `{"error": "quota_exhausted"}`" is satisfied via `detail`; Task 31's client handling should read `detail.error`, not top-level `error`. No action needed here.
- Config, `.env.example`, and `requirements.txt` additions match the plan's file list exactly; no extraneous scope.
