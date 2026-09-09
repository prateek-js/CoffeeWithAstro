# Holistic Review — Tasks 42–46 (Amendment 7)

Scope: commits `21e9f37` (Task 42), `9a3d717` (Task 42 fix), `b935a99` (Task 44), `6cfdc1f` (Task 44 fix), `718457c` (Task 45), `a39ad15` (Task 45 fix), `ebf8636` (Task 46) — combined diff `21e9f37^..ebf8636`, 81 files, +4815/−578.

## Verdict
APPROVE

## Summary
The integrated change is coherent: Task 42's token economy, Task 44's admin lock, Task 45's biometric path, and Task 46's tier prediction all hang off a single consistent tier source (`subscription_service.get_subscription_tier`), a single quota config module (`backend/app/ai_quota_config.py`), and consistent error envelopes. Web chat removal left no dangling code references. Cross-protocol token separation (admin-ui scope vs `mobile-refresh` typ vs role-bearing access tokens) is sound and regression-tested. No Critical or Important findings; suggestions below are non-blocking polish and already-recorded tradeoffs.

## Verification
- Backend pytest: **PASS** — 507 passed (4.7s), 28 warnings (asyncio-mark hygiene, see Suggestions)
- Frontend jest: **PASS** — 39 suites, 268 tests
- Frontend `tsc --noEmit`: **PASS** (exit 0)
- Frontend `next build`: **PASS**
- Mobile `tsc --noEmit`: **PASS** (exit 0)
- Mobile `npx expo lint`: **PASS** (exit 0)
- Frontend ESLint: not runnable via `npm run lint` (script absent) / `next lint` enters codemod prompt — pre-existing tooling gap, not caused by this change; jest + tsc + build cover the diff.

## Requirements Check (Amendment 7 / plan.md Tasks 42–46)

- [x] **Task 42 AC — config-driven quota**: `backend/app/ai_quota_config.py` reads `AI_FREE_QUESTIONS_LIMIT` and `AI_CREDIT_RATE_*` dynamically per call (not at import); chat (`chat_service.py:262`, default `FEATURE_CHAT`), prediction (`prediction_service.py:273`, `FEATURE_PREDICTION`), coffee reading (`coffee_reading.py:150`) all consume via feature keys. Default-equivalence tests pass.
- [x] **Task 42 AC — web chat removed**: page `frontend/app/dashboard/kundlis/[id]/barista-chat/page.tsx`, `components/ai/ChatInterface.tsx`, `hooks/useBaristaChat.ts`, and `app/api/ai/chat/route.ts` all deleted; nav link removed from the kundli detail page; spec-catalog entry removed. `POST /ai/chat` backend endpoint retained (mobile calls it directly via `mobile/lib/api.ts postAiChat → ${FASTAPI_URL}/ai/chat`). Only stale *comment* references remain (Suggestion 4).
- [x] **Task 42 AC — Thinking premium-only regardless of balance**: gate runs before quota (`chat_service.py` step 0), 403 `thinking_upgrade_required` envelope; mobile discriminates via `ApiError.body.detail.error` (fixed in `9a3d717`). Thinking prompt rules context built from the *real* requesting user (fix `9a3d717`), with graceful degradation on rules failure.
- [x] **Task 42 AC — packs**: `POST /subscription/purchase-pack` row-locked (`for_update=True`), 422 `unknown_pack` with valid-id list, 402 fail-closed for row-less callers; catalog 500/1100/6000 matches plan. Purchase UI present on web (`TokenPurchaseModal`, labeled simulated) and mobile (`ai-chat.tsx` pack sheet via `purchaseCreditPack`).
- [x] **Task 43**: nothing shipped under its name — no payment provider code in the diff; checkout is labeled simulated end to end. Correct placeholder discipline.
- [x] **Task 44 AC — layered gate**: all six `/api/admin/*` proxies route through `requireAdminBackendToken` (verified by grep), which enforces role → admin-UI cookie in that order; `(panel)` route-group layout + middleware double-guard `/admin/*` pages with `/admin/login` exempted (loop regression-tested by `layout-structure.test.ts`). bcrypt hash-shape validation fails closed; 30-min scoped HS256 JWT via Web Crypto/jose; lockout with per-username counter, reset on success, all covered in `admin-auth.test.ts` / `admin-guard.test.ts` / `login/route.test.ts`.
- [x] **Task 44 AC — role retained both directions**: login route requires ADMIN session *before* credential check (403 for non-admin even with correct password); guards require admin-UI session *after* role (401 `admin_ui_session_required` for role-without-password).
- [x] **Task 45 AC**: enable path is hardware+enrollment-verified, live-prompt-gated, persists refresh material + enabled flag to SecureStore only on a fully successful exchange (fix `a39ad15`); disable/sign-out/session-expiry all clear both keys; gate renders before any authenticated screen and auto-prompts once per mount; fallback wipes all material. `app.json` faceID permission string present. Biometric hardware behavior unverifiable in CI — honestly noted, per plan convention.
- [x] **Task 46 AC**: tier branch selects `GEMINI_PREMIUM_MODEL` vs `GEMINI_MODEL`; `_filter_rules_for_tier` matrix (FREE/PREMIUM/unmarked × caller tier) is symmetric and tested including case-insensitivity and graceful degradation; `engine` marker in schema, endpoint, web badge (`PredictionOutput`), and mobile badge (`predictions.tsx`); quota flow asserted unchanged (`feature=FEATURE_PREDICTION`).

## Cross-cutting probes (per dispatch)

1. **Quota config coherence across chat/prediction/coffee**: all three surfaces consume through `check_and_consume_quota` with a feature key; the shared `freeQuestionsUsed` allowance and per-feature token rates are read dynamically. One free user token debit semantics documented. Coherent.
2. **Tier source consistency**: Task 42 (`ai_chat.py` router) and Task 46 (`prediction_service.get_prediction`) both resolve tier via `subscription_service.get_subscription_tier` with the same no-row→FREE default; `PREMIUM_TIER` imported rather than duplicated. Consistent.
3. **Admin session vs mobile refresh interaction**: no unexpected interaction. The admin-UI JWT carries `scope: "admin-ui"`; the mobile refresh token carries `typ: "mobile-refresh"` and no `role`; access tokens carry `role` and no `typ`/`scope`. Each validator rejects the other shapes, and `admin-auth.test.ts` plus `mobile-refresh/route.test.ts` prove the cross-replays fail. The one shared root is `AUTH_SECRET` (admin falls back to it when `ADMIN_UI_SESSION_SECRET` is unset) — a deliberate, documented fallback; separating the secrets in production remains advisable (Suggestion 6).
4. **Dangling web-chat references**: none functional. Only two stale doc comments mirror the removed hook's name (Suggestion 4). `QuotaCounter`, `TokenPurchaseModal`, and spec-catalog are cleanly reused by prediction/coffee surfaces.
5. **Error-shape conventions**: mobile surfaces consistently use `ApiError.body` (the raw FastAPI envelope) — `isQuotaExhausted` checks `body.detail`, and the Thinking gate reads `body.detail.error` after the `9a3d717` fix. Web proxies pass upstream status + body verbatim. Consistent across Tasks 42/45.
6. **Mobile-refresh endpoint and admin JWT secrets/scopes**: see probe 3 — safe by claim discrimination; both verified cryptographically (real `jose`-signed tokens, not mock shapes) in tests.

## Findings

### Critical
None.

### Important
None.

### Suggestions
- **mobile/lib/config.ts:47** — `FREE_AI_QUESTION_LIMIT = 10` is a hardcoded display constant while the backend limit is now env-overridable (`AI_FREE_QUESTIONS_LIMIT`). Pre-first-message counter copy can drift from actual enforcement. Display-only (the chat response drives the live counter); worth a follow-up to source it from `/subscription/me` or drop it.
- **backend/app/services/ai_quota.py:51** — the retained `FREE_QUESTIONS_LIMIT = 10` module alias is asserted against by `tests/test_ai_quota.py:58` ("backwards compatibility") while the docstring says it is NOT the enforcement source. If an operator sets `AI_FREE_QUESTIONS_LIMIT`, this legacy test still passes (it doesn't set the env), but the alias invites future misuse; consider migrating the old test to `get_free_questions_limit()` and deleting the alias.
- **backend/tests/test_task46_tier_prediction.py:265** — `pytestmark = pytest.mark.asyncio` applies to the sync `TestPredictionEndpointEngineMarker` class, producing a PytestWarning per run; move the marker to the async tests or split the class (same hygiene issue noted by QA across the Task 42 suite).
- **frontend/hooks/usePrediction.ts:39, frontend/hooks/useCoffeeReading.ts:38** — doc comments still say "Mirrors the `useBaristaChat` fetch-and-map pattern"; the hook was deleted in Task 42. Cosmetic staleness only.
- **mobile/lib/auth.tsx:290** — a stray orphaned `/**` line opens a block comment that swallows the start of the "Task 45 — disable" doc comment (the two merge into one comment). No functional effect; delete the orphan line.
- **Recorded tradeoffs re-confirmed, not new findings**: per-process in-memory admin lockout (multi-instance deploys weaken it; Task 41's private-network runbook is the mitigation, documented in `admin-auth.ts`); non-atomic best-effort refresh-token rotation and stateless 30-day refresh JWT (documented in `backend-token.ts`; DB role re-read at refresh time bounds role-freeze risk); biometric hardware behavior validated only via Expo Go.
- **`ADMIN_UI_SESSION_SECRET` unset → falls back to `AUTH_SECRET`** — claim scoping makes cross-replay safe (tested), but in production set the dedicated secret so an `AUTH_SECRET` compromise cannot forge admin-UI sessions; the `.env.example` already documents this.

## Acceptance-criteria safety net
Every Amendment 7 acceptance criterion for Tasks 42/44/45/46 was re-checked against the integrated diff (not just per-task views) and is met; Task 43 correctly ships nothing. No requirement contradiction emerges from combining the tasks: the removed web chat leaves the backend `/ai/chat` intact for mobile only, the pack purchase works on both platforms via the same backend catalog, and prediction/coffee consumption flows through the same quota config as chat.
