# Task 39 Review — Iteration 2 — Mobile: Theme Parity, Reskin, Daily Brew/Synastry/Prediction Screens

**Verdict: APPROVE**
**Commit reviewed:** `d167ffd` (fix iteration 2; base was `ec54656` reviewed in iteration 1)

## Summary

Both iteration-1 findings are correctly fixed, in scope, and independently verified. The mount-time quota-debiting prefetch of `POST /prediction` is fully removed — the screen now fetches only on explicit submit, matching web's `PredictionView` — and `quotaExhausted` is reset at the start of each attempt so the UpgradePrompt no longer sticks permanently. No regressions found in the previously approved surface.

## Verification

- Typecheck: PASS (`cd mobile && npx tsc --noEmit`, exit 0)
- Lint: PASS (`npx expo lint`, exit 0)
- Build: PASS (`npx expo export --platform ios`, exit 0, bundle produced; `mobile/dist` removed afterward)
- Tests: NOT_RUN — plan specifies "none — validated in Expo Go / iOS simulator"; no simulator available. Logic verified by code read and call-site tracing.

## Fix Verification

### Critical — mount-time quota-debiting prefetch (FIXED)

- `git diff ec54656 d167ffd` removes the entire `useEffect` block (the `setTimeout` → `getPrediction(PREDICTION_CATEGORIES[0])` mount prefetch) and the now-unused `useEffect` import.
- Read the full current `mobile/app/(tabs)/kundlis/[id]/predictions.tsx`: there are **zero remaining `useEffect` hooks**, no focus/blur handlers, no initial-state async work, and no other mount-time call paths. A grep of the whole `mobile/` tree for `postPrediction` / `/prediction` confirms the only invocation site is `getPrediction` inside the screen, and the only trigger of `getPrediction` is `onSubmit` (bound to the "Get prediction" button's `onPress`, lines 73–76 and 132–137).
- Net effect: opening the Predictions screen performs no network call to `POST /prediction`, so `check_and_consume_quota` (which runs unconditionally first in `backend/app/services/prediction_service.get_prediction`) is never triggered on screen open. Quota is debited only when the user explicitly submits — identical to web.
- **Timeline AC still holds through the submit path**: a successful submit sets `result`, and lines 148–156 render the "Transit timeline" card from `result.ingresses` via `TransitTimelineNative` (the real ingress list for Jupiter/Saturn/Rahu/Ketu, port of web's `TransitTimeline`). The timeline now appears after a submit rather than on mount — which is exactly the web behavior the iteration-1 review prescribed. The AC's intent (real ingress list renders, not mocked) is satisfied; the "immediately on mount" framing was part of the rejected plan premise, and the fix engineer correctly declined to invent a quota-free transit-only backend endpoint (documented as a plan-level follow-up).

### Important — `quotaExhausted` never reset (FIXED)

- `setQuotaExhausted(false)` at line 54, at the start of every `getPrediction` attempt, before the try block — mirroring `setError(null)` at line 51.
- Cycle traced: 402 → `isQuotaExhausted(err)` → `setQuotaExhausted(true)` and `setResult(null)` → UpgradePrompt renders (line 80). User edits category/question and submits again → `setQuotaExhausted(false)` runs first → if quota now exists (purchase, free-question rollover), success sets `result` and the prompt is gone; if still exhausted, the prompt re-renders. Success path never leaves the prompt visible. State cycle is correct.

## Scope

- `git diff ec54656 d167ffd --stat`: exactly one file, `mobile/app/(tabs)/kundlis/[id]/predictions.tsx`, +4/−15. No backend, web, theme, synastry, daily-brew, route, or `.polaris` files touched by the fix commit.

## No regressions from iteration-1 approved surface

- Theme port: `mobile/lib/theme.tsx` untouched since `ec54656`; the screen still consumes `useTheme()` with zero hardcoded hex in the touched file.
- Synastry screen, Daily Brew screen, route registration (`_layout.tsx`), and `mobile/lib/api.ts` endpoint functions: unchanged by `d167ffd` (verified via the diff); the API-layer `postPrediction` is called correctly with the same signature as before.
- The removed code was pure subtraction plus the reset line — no shared logic was affected.

## Findings

### Critical
None.

### Important
None.

### Suggestions
- (Carried from iter 1, non-blocking, outside this fix's scope) Theme preference not persisted on mobile; stack headers unthemed; `isQuotaExhausted` string matching is brittle but tested against the real serialization shape. All previously noted as follow-ups.
- `mobile/app/(tabs)/kundlis/[id]/predictions.tsx:20-25` — the doc comment still describes the screen as matching web's `PredictionView`, which is now accurate post-fix; no stale claims remain in the code.

## Notes for the orchestrator

- Both findings were implementation-level and are resolved; no replan needed.
- The plan-level follow-up (a quota-free transit-only backend endpoint if a mount-time timeline is desired on mobile) is documented in the fix summary and should live in the backlog, not block this task.
