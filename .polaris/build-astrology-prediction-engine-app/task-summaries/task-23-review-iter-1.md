
# Task 23 Review — Iteration 1

## Verdict
REQUEST_CHANGES

## Summary
Reviewed commit `9fcf18e` (Task 23: mobile run-rules/results/AI-chat screens) against plan.md Task 23 and the engineer's self-reported summary. Static verification (tsc, lint, export) is accurate and all files/ACs required by the plan are present and structurally correct — divisional-chart picker defaults to D1 and matches the backend's exact `VARGA_DIVISORS` set, results grouping/sentiment/strength field names match the real FastAPI `POST /evaluate` response shape, and the subscription field names (`tokenBalance`, `freeQuestionsUsed`) match the real `GET /subscription/me` response exactly. However, there is a critical, previously-unnoticed integration bug: the two Next.js proxy routes this task's mobile code depends on (`/api/evaluate`, `/api/subscription`) authenticate callers via `auth()` (Auth.js cookie session only) and were never updated to use `resolveSession()` (the cookie-or-bearer-token helper Task 22 introduced and wired into `/api/kundli` routes). Since the mobile app has no cookie jar, every real call from `evaluateRules`/`getSubscription` will receive a 401 from these two routes before FastAPI is ever reached — and that 401 triggers `onUnauthorized()`, force-logging the user out. The claimed design decision ("route through the proxy to inherit ownership checks, avoiding the BOLA gap") is architecturally correct in intent, but the implementation never verified that these specific routes actually authenticate mobile bearer tokens — they don't, so both new mobile features (Run Rules and AI Assistant's subscription/token display) are non-functional against the real backend.

## Verification
- Tests: NOT_RUN — no test infra on `mobile/` (consistent with Task 23's own "Testing: none" line; confirmed no `.test.` files were added)
- Lint: PASS — `cd mobile && npx expo lint` exit 0, no output (matches claim)
- Typecheck: PASS — `cd mobile && npx tsc --noEmit` exit 0, no output (matches claim)
- Build: PASS — `cd mobile && npx expo export --platform ios` exit 0, "iOS Bundled … (1274 modules)", `Exported: dist` (matches claim exactly)

## Requirements Check
- [x] Run-rules screen shows a divisional chart picker (D1 default) and a Run button — `mobile/app/(tabs)/kundlis/[id]/run-rules.tsx:20-34,58` chip grid, `useState("D1")`, matches backend `VARGA_DIVISORS` (`backend/app/astro/constants.py:100-116`) exactly (15 entries, same order)
- [~] Run-rules button actually calls the real evaluate-rules endpoint via the Next.js proxy — code correctly calls `evaluateRules` → `POST ${WEB_API_URL}/api/evaluate` via `requestJson` (real endpoint, real payload matching `EvaluateRequest`), but the target route (`frontend/app/api/evaluate/route.ts`) does not authenticate the mobile bearer token, so this call will 401 in practice (see Critical finding)
- [x] Results screen displays matched rules grouped by category with sentiment color and strength — `results.tsx:38-56` + `ResultCard.tsx`; field names (`id, name, sentiment, strength, summary, is_admin_rule`) match `EvaluatedRuleResponse`/`RuleResponse` exactly; sentiment colors/labels mirror `frontend/lib/sentiment.ts`
- [x] AI chat screen shows text input + message list; sending appends user message + placeholder ("AI integration coming soon.") — `ai-chat.tsx:74-92`, `ChatInterface.tsx`
- [x] Free questions counter displayed; after 10 messages an upgrade/token prompt shown — `FREE_AI_QUESTION_LIMIT = 10` (`mobile/lib/config.ts`), `quotaReached` gate renders `UpgradePrompt` (`ai-chat.tsx:118-124`)
- [~] Token balance displayed and decremented (UI-only) after free quota — logic is correct (`ai-chat.tsx:99-108`), but the balance shown is seeded from `getSubscription`, which is subject to the same 401 issue as above — in practice the screen will show the "Failed to load your subscription" error path and `tokenBalance` will remain `0` rather than the real balance

## Findings

### Critical
- **`frontend/app/api/evaluate/route.ts:40`** and **`frontend/app/api/subscription/route.ts:22`**: Both routes authenticate solely via `const session = await auth();` (Auth.js cookie session). Neither uses `resolveSession(request)` (the cookie-or-bearer-token helper introduced in Task 22 — `frontend/lib/resolve-session.ts` — and already wired into `frontend/app/api/kundli/route.ts` and `frontend/app/api/kundli/[id]/route.ts`). The mobile app has no cookie jar; it sends only `Authorization: Bearer <token>`. Since `auth()` never reads the Authorization header, `session` is always `null` for mobile callers, and both routes return 401 immediately — before ever reaching FastAPI or the ownership check. Task 23's headline features (Run Rules and the AI chat's subscription/token display) are non-functional against the real backend: every attempt to run rules or open AI chat will fail with an "unauthorized" error.
- **`mobile/lib/api.ts` `requestJson` interacting with the above**: A 401 response triggers `onUnauthorized?.()`, which per `mobile/lib/auth.tsx` forces the user back to the sign-in screen. Every legitimate attempt to use Run Rules or AI Assistant on mobile will force-log the user out of the app, not merely show an error — a materially worse UX regression than "feature doesn't work."
- This is an implementation gap, not a plan-level flaw — the fix (extending `resolveSession` support to `/api/evaluate` and `/api/subscription`, mirroring the kundli routes' established pattern) is straightforward and consistent with existing conventions, so REQUEST_CHANGES rather than ESCALATE.

### Important
None beyond the Critical items above.

### Suggestions
- `ai-chat.tsx`: free-question counter/token balance reset-per-visit is explicitly scoped as UI-only placeholder in plan.md — reasonable, not a defect.
- `ai-chat.tsx`: `if (!token) return;` inside the subscription-fetch effect leaves `loadingSubscription` stuck at `true` indefinitely if `token` is ever null — worth a defensive `else` branch.
- `ChatInterface.tsx`: `sendDisabled` prop accepted but never passed by `ai-chat.tsx`, so chat remains usable after quota/UpgradePrompt shown — consistent with plan.md's AC (no hard block required), but confirm intended long-term UX once Tasks 30/31 add real enforcement.

## Files reviewed
`mobile/app/(tabs)/kundlis/[id]/run-rules.tsx`, `results.tsx`, `ai-chat.tsx`, `mobile/components/rules/ResultCard.tsx`, `mobile/components/ai/ChatInterface.tsx`, `mobile/components/subscription/UpgradePrompt.tsx`, `mobile/lib/api.ts`, `mobile/lib/config.ts`, `mobile/lib/evaluate-store.ts`, `mobile/lib/sentiment.ts`, `mobile/types/evaluate.ts`, `frontend/app/api/evaluate/route.ts`, `frontend/app/api/subscription/route.ts`, `frontend/lib/resolve-session.ts`, `frontend/app/api/kundli/route.ts`, `frontend/app/api/kundli/[id]/route.ts`, `backend/app/routers/evaluate.py`, `backend/app/schemas/subscription.py`, `backend/app/astro/constants.py`.
