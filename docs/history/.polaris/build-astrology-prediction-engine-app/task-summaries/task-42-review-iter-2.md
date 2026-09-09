# Task 42 Review — Iteration 2

Commits: `21e9f37` (initial) + `9a3d717` (fix iteration 1), branch `polaris/build-astrology-prediction-engine-app`.
Scope: re-verification of both iteration-1 Important findings plus a regression check on the fix; full AC re-check bounded to Task 42.

## Verdict
APPROVE

## Summary
Both iteration-1 Important findings are correctly fixed in commit `9a3d717` and verified against the actual code (not just the summary's claims): the mobile 403 handler now reads the real `ApiError.body` envelope and only treats the explicit `thinking_upgrade_required` marker as the up-sell, and the Thinking rules context is built from the real requesting user, so `rule_service.list_rules`'s own tier re-derivation (rule_service.py:109-117) applies and a PREMIUM Thinking user gets premium-marked admin rules plus their own rules. All verification suites pass; no regressions introduced.

## Verification (all run locally in this iteration)
- Backend pytest: **PASS** — 495 passed, 22 warnings (full suite, incl. 29 Task 42 tests and the two fix-iteration tests).
- Frontend jest: **PASS** — 33 suites / 223 tests.
- Frontend tsc: **PASS**; mobile tsc (`npx tsc --noEmit`): **PASS**.
- Mobile `expo lint`: **PASS** (exit 0).
- Frontend build (`npm run build`): **PASS** — compiled successfully; `/api/subscription/purchase-pack` in the manifest; no barista-chat or `/api/ai/chat` routes.
- Orphan-reference sweep: only comment/doc references to `useBaristaChat` remain (`frontend/hooks/usePrediction.ts:37`, `useCoffeeReading.ts:38`, `frontend/lib/spec-catalog.ts:75`) — all documented as cosmetic drift in the summary.

## Requirements Check (Task 42 ACs, Amendment 7 governs)
- [x] Config drives allowance + per-feature rates — met (verified in iteration 1; unchanged by the fix commit).
- [x] Web chat fully removed — met (build manifest re-verified this iteration).
- [x] Thinking premium gate + rules-context personalization — **now fully met**. Iteration-1 finding #2 resolved: `chat_service.py:31` `_rule_eval_user_context(user_id)` builds the `UserContext` from the real requesting user; `list_rules` (rule_service.py:89-119) scopes by that `user_id` (own rules + admin rules) and re-derives the caller's actual tier, so premium-marked admin rules reach a PREMIUM user's Thinking prompt. Covered by `test_thinking_premium_gate_augments_prompt_with_rules_context` (asserts the real `UserContext(user_id="u", role="USER")` reaches `list_rules`) and the new integration test `test_premium_thinking_rules_context_uses_real_tier` (premium-tier resolution proven to reach the prompt). Gate remains checked before quota consumption (chat_service.py:258-260), so a FREE user is never charged for an unusable mode.
- [x] Subscribe-or-buy-tokens prompt; purchased tokens enable Instant — met (unchanged; mobile discrimination now correct, see below).
- [x] Pack purchase atomic, validated, 422 unknown, simulated label — met (unchanged from iteration 1).
- [x] Per-feature rates default 1 = unchanged behavior — met (full 495-test suite green with defaults).
- [x] Testing expectation honored — backend pytest (config/packs/gate/default-equivalence, 29 tests), frontend jest for the purchase-pack proxy, mobile Expo Go validation honestly noted as not CI-exercisable per the Task 22/40 convention.

## Verification of Iteration-1 Findings

### Finding 1 — mobile 403 error-shape mismatch: RESOLVED, no regression
`mobile/app/(tabs)/kundlis/[id]/ai-chat.tsx:146-164` now extracts `err.body` (verified: `requestJson` in `mobile/lib/api.ts:123` throws `new ApiError(response.status, body)` with the parsed JSON response), then `(body as {detail?}).detail`, then `detail.error`. The up-sell fires **only** on the explicit `gateError === "thinking_upgrade_required"` marker. Traced both 403 shapes:
- Ownership denial (`backend/app/routers/ai_chat.py:58-62`, `HTTPException(403, detail=string)`) → `detail` is a string → `gateError` is `undefined` → generic "You do not have access to this kundli." Correct.
- Thinking gate (`ai_chat.py:81-91`, `detail={"error": "thinking_upgrade_required", ...}`) → up-sell banner. Correct.
The iteration-1 fallback that mislabeled every 403 was removed entirely. Verified the chat call path goes through `requestJson` (`mobile/lib/api.ts:383`), so `body` is always populated.

### Finding 2 — synthetic-user rules context: RESOLVED, no regression
`chat_service.py` no longer contains `_RULE_EVAL_USER_CONTEXT`; `_rule_eval_user_context(user_id)` is built per call with the real `user_id` and `role="USER"` (correct — the router's ownership check at ai_chat.py:58-62 guarantees the caller owns the kundli and is not an admin using this path in a way that would change semantics). No quota-charge or mode-marker behavior changed. Tests were genuinely strengthened, not just updated: the fake `list_rules` in the new integration test mirrors the real tier re-derivation and proves premium rules reach `generate_text`'s system prompt.

## Findings

### Critical
None.

### Important
None.

### Suggestions
(Carried from iteration 1; all non-blocking, none change the verdict.)
- **backend/app/ai_quota_config.py:60-62** — a discarded invalid `AI_CREDIT_RATE_*` override silently clamps to 1; consider logging when an override is rejected.
- **backend/tests/test_task42_quota_config_and_packs.py** — file-wide `pytestmark = pytest.mark.asyncio` causes ~22 PytestWarnings on sync config tests; scope the mark to async test classes.
- **mobile/lib/api.ts** — `CREDIT_PACKS` mirrors the backend catalog; if Task 43 adds real payments, expose a `GET` packs endpoint so mobile stops mirroring the catalog.
- **frontend/hooks/usePrediction.ts / useCoffeeReading.ts** — stale comment-only references to the removed `useBaristaChat`; cosmetic doc drift, already disclosed.

## Deviation Classification Check
No new deviations in the fix commit. Iteration-1 deviations (config-module placement, absorbed pre-existing work, color tokens, out-of-scope items) were reviewed in iteration 1 and are unchanged; the previously under-classified mobile 403 item is now correctly fixed and its "hardening follow-up" classification no longer understates anything.

## Conclusion
Both iteration-1 findings are fixed correctly and verified independently; the fix is minimal and introduces no regressions. All Task 42 acceptance criteria are met, testing expectations honored, and every verification suite passes. APPROVE.
