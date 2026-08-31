# Task 30 Review — Iteration 2

Task: AI Provider Integration — LLM Service + Token/Quota Enforcement
Scope reviewed: commits `7b38d4b` (initial) and `c06f24d` (fix iteration 1), with focus on the fix diff and on whether the iteration-1 findings are actually resolved.

## Verdict
APPROVE

## Summary
Both Important findings from iteration 1 are genuinely resolved in `c06f24d`. The missing-Subscription-row path now fails closed with 402 `quota_exhausted` (monetization hole closed), and the read-modify-write now holds a `SELECT ... FOR UPDATE` row lock, serializing concurrent consumption for the same user. The deviations from the plan's literal wording (row-less = FREE tier) and the plan's "helper does not create the row" constraint are both documented in code and in the summary, and are faithful to the plan's intent (the plan's real goal — enforceable, tracked quota per requirements #36–41 — is better served by fail-closed than by an untracked repeatable allowance). Full backend suite passes (420 tests, including the replaced row-less test).

## Verification
- Tests: PASS — 420 passed, 5 warnings (`backend/.venv`, `pytest tests/`, full suite re-run by reviewer). The 12 Task-30 tests pass, including the new `test_missing_subscription_row_fails_closed_with_402` (asserts 402 + `commit_count == 0`, replacing the test that codified the bypass).
- Lint: NOT_RUN — no linter configured in backend (confirmed again: no ruff/flake8 config).
- Typecheck: NOT_RUN — no typecheck configured in backend.
- Build: N/A — FastAPI backend has no separate build step.

## Requirements Check (requirements #36–41 + plan ACs)
- [x] AC 1 — `generate_text`/`generate_vision` Gemini-when-keyed, canned fallback when unset, never raising: MET (unchanged in fix; fallback/`FALLBACK_MARKER` contract now documented for Task 31/33/34 callers).
- [x] AC 2 — first 10 calls increment `freeQuestionsUsed`, then `tokenBalance` -= 1, then 402 `quota_exhausted`: MET (`ai_quota.py:68-84`); tests cover calls 1, 10, 11, exhaustion.
- [x] AC 3 — missing Subscription row handling: MET with a documented deviation. The plan's literal wording ("FREE tier with 0 usage, full free allowance") was implemented in iteration 1 and found to be a monetization bypass; the fix deviates from the letter (402 instead of full allowance) but not from the plan's intent — the row is never auto-created (constraint preserved), and requirements #36–41's enforcement goal (tracked, bounded consumption) is now satisfied rather than bypassed. The deviation is documented in the module docstring (`ai_quota.py:13-18`), the function docstring, the test comment, the commit message, and the task summary. Since signIn's Prisma upsert (`frontend/auth.ts:73`) creates the row, a missing row is an anomaly, not a fresh-signup state — fail-closed-402 is the correct reading of intent.
- [x] AC 4 — transactionality: MET; one commit per consumed call, no commit on the exhausted or row-less path.

Iteration-1 findings resolution check:
- Finding 1 (unbounded untracked free allowance for row-less users): RESOLVED. `ai_quota.py:65-66` now raises `HTTPException(402, _QUOTA_EXHAUSTED_DETAIL)`; no state change, no commit (`db.commit_count == 0` asserted). Old bypass-codifying test removed and replaced.
- Finding 2 (no concurrency guard): RESOLVED. `get_subscription` gained a keyword-only `for_update: bool = False` appending `.with_for_update()` (`subscription_service.py:29-42`); `check_and_consume_quota` passes `for_update=True`. Verified the default did not change behavior for existing callers — the three other call sites (`routers/subscription.py:36`, `routers/admin.py:72`, `subscription_service.py:51` internal use) all call without the kwarg and issue plain SELECTs, and the full suite (420 tests) passes. Note that the `_CapturingDB` fake ignores statement modifiers, so the lock itself is asserted only implicitly (via the mocked-DB convention); this is consistent with the repo's fake-AsyncSession convention and acceptable at this layer — the real serialization guarantee rests on SQLAlchemy/Postgres semantics of `with_for_update()` + the commit inside the helper, which is the standard pattern.
- Suggestion: no-op commit on exhausted path — RESOLVED (removed; detail dict hoisted to module constant `_QUOTA_EXHAUSTED_DETAIL` shared by both raise sites).
- Suggestion: docstring accuracy — RESOLVED (module docstring documents fail-closed row-less behavior, the caller-invokes-once contract, `FALLBACK_MARKER` degradation signal, and the empty-string `_extract_text` caveat).
- Suggestion: `commit_count == 0` on the row-less test — RESOLVED (asserted).
- Leftover `QuotaExhaustedError` class from iteration 1 was cleanly removed; grep confirms no dangling references.

## Findings

### Critical
None.

### Important
None.

### Suggestions
- **backend/app/services/subscription_service.py:29-42**: The `for_update` flag is the first `with_for_update()` usage in the codebase; when Task 31/33/34 wire in callers, a brief check that the production session factory doesn't use an isolation level (e.g., a connection-pool-wide isolation override) that undermines `FOR UPDATE` would be worthwhile. No action needed for this task.
- **backend/tests/test_ai_quota.py**: The `FOR UPDATE` behavior is not directly assertable with the `_CapturingDB` fake (it captures the statement but the test doesn't assert `with_for_update` was applied). If the fake is ever extended to record statement modifiers, a test asserting the quota read carries the lock modifier would pin the fix. Low value; noting for completeness.

## Notes
- The 402 body shape remains `{"detail": {"error": "quota_exhausted"}}` via FastAPI serialization; Task 31's client handling should read `detail.error`. Unchanged from iteration 1; no action here.
- Config, `.env.example`, `requirements.txt`, and the two new test modules are unchanged in the fix commit; the fix commit is tightly scoped to the two findings plus the accepted suggestions, with no scope creep.
