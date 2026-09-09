# Task 23 Summary: Mobile App — Rules Results + AI Assistant Placeholder

## What Was Implemented

Added the three remaining mobile screens named in plan.md Task 23 (line ~608) — run-rules, results, and an AI chart-assistant placeholder chat — plus their supporting components, mirroring Task 16's web equivalents (`RunRulesForm.tsx`, `ResultsView.tsx`) and following Task 22's established mobile conventions (`mobile/lib/api.ts`'s `requestJson` wrapper with 401-handling, `chart.tsx`/`index.tsx`'s loading/error-state pattern).

- **`mobile/app/(tabs)/kundlis/[id]/run-rules.tsx`** (NEW) — chip-style picker over the 15 backend-supported divisors (`VARGA_DIVISORS`: D1, D2, D3, D4, D7, D9, D10, D12, D16, D20, D24, D30, D40, D45, D60 — deliberately not a literal D1–D60 sequential range), defaulting to `"D1"`. `handleRun` calls `evaluateRules(token, id, divisionalChart)`, stashes the result via `setEvaluateResult`, and navigates to the results screen. Errors branch on `ApiError.status` (403 → "You do not have access to this kundli.", 404 → "Kundli not found.", else generic).
- **`mobile/app/(tabs)/kundlis/[id]/results.tsx`** (NEW) — reads the stashed result via `useMemo(() => (id ? getEvaluateResult(id) ?? null : null), [id])` (a synchronous, side-effect-free read — no `useEffect`/`useState` needed), renders each category's matched rules via `ResultCard`, re-sorted by strength descending client-side as a defensive measure (server already sorts, per `backend/app/routers/evaluate.py`) mirroring `ResultsView.tsx`'s identical defensive re-sort. Empty-state and "no result stashed yet" fallback both link back to run-rules.
- **`mobile/app/(tabs)/kundlis/[id]/ai-chat.tsx`** (NEW) — fetches real subscription data via `getSubscription` on mount (`tier`, `tokenBalance`, `freeQuestionsUsed`); `handleSend` appends the user's message plus a fixed placeholder assistant reply ("AI integration coming soon"), increments a local `questionsAsked` counter, and once over `FREE_AI_QUESTION_LIMIT` (10) decrements the displayed `tokenBalance` (clamped at 0). Renders `UpgradePrompt` once quota is reached. Extensive doc comment records that only the AI response is fabricated — subscription data is real.
- **`mobile/components/rules/ResultCard.tsx`** (NEW) — presentational card: rule name, admin badge, sentiment badge/color, strength, summary.
- **`mobile/components/ai/ChatInterface.tsx`** (NEW) — exports `ChatMessage` type and the `ChatInterface` component: `FlatList` message list + `KeyboardAvoidingView` + `TextInput`/send button, auto-scrolls to the latest message via a ref.
- **`mobile/components/subscription/UpgradePrompt.tsx`** (NEW) — reusable banner (`title`, `message`, `ctaLabel = "Buy tokens"`, `testID`); tapping the CTA swaps it for "Coming soon" text (no real purchase flow exists yet).

### Supporting files not literally in Task 23's Files list (ordinary decomposition)

- **`mobile/types/evaluate.ts`** (NEW) — `Sentiment`, `MatchedRule` (narrowed: `id, name, sentiment, strength, summary, is_admin_rule` — omits `condition_tree`/`user_id`/`category_id`/timestamps, mirroring `frontend/types/evaluate.ts`'s scoping), `EvaluateResults = Record<string, MatchedRule[]>`, `StoredEvaluateResult`.
- **`mobile/lib/evaluate-store.ts`** (NEW) — module-level `Map<string, StoredEvaluateResult>` with `setEvaluateResult`/`getEvaluateResult`. This is the RN analogue of the web's `sessionStorage` bridge between `RunRulesForm.tsx` and `ResultsView.tsx` (Task 16) — RN has no `sessionStorage`, and nothing about this hand-off needs to survive an app restart, so an in-memory singleton (not `AsyncStorage`) was used deliberately.
- **`mobile/lib/sentiment.ts`** (NEW) — `SENTIMENT_LABEL`/`SENTIMENT_COLORS` hex pairs for RN inline styling, mirroring `frontend/lib/sentiment.ts`.

### Modified

- **`mobile/lib/api.ts`** — added `evaluateRules(token, kundliId, divisionalChart): Promise<EvaluateResults>` (POSTs `{kundli_id, divisional_chart}` to `${WEB_API_URL}/api/evaluate`) and `SubscriptionData`/`getSubscription(token): Promise<SubscriptionData>` (GETs `${WEB_API_URL}/api/subscription`). Both route through the Next.js proxy, not FastAPI directly — see "Design decision: evaluate via proxy" below.
- **`mobile/lib/config.ts`** — added `FREE_AI_QUESTION_LIMIT = 10` with a doc comment noting it is UI-only (no backend enforcement exists yet; that is Tasks 30/31's scope).
- **`mobile/app/(tabs)/kundlis/_layout.tsx`** — registered `Stack.Screen` entries for `[id]/run-rules` ("Run Rules"), `[id]/results` ("Results"), `[id]/ai-chat` ("AI Assistant").
- **`mobile/app/(tabs)/kundlis/[id]/index.tsx`** — added "Run Rules" and "Ask AI Assistant" buttons (between the existing "View Birth Chart" and "Delete Kundli" buttons) so these new screens are reachable in-app, mirroring the discoverability-link precedent Task 16 set on web (`frontend/app/dashboard/kundlis/[id]/page.tsx`'s "Run Rules" link) for the identical gap.

## Files Modified / Created

Per Task 23's own Files list (all NEW):
- `mobile/app/(tabs)/kundlis/[id]/run-rules.tsx`
- `mobile/app/(tabs)/kundlis/[id]/results.tsx`
- `mobile/app/(tabs)/kundlis/[id]/ai-chat.tsx`
- `mobile/components/rules/ResultCard.tsx`
- `mobile/components/ai/ChatInterface.tsx`
- `mobile/components/subscription/UpgradePrompt.tsx`

Additional supporting files (see above):
- `mobile/types/evaluate.ts` — NEW
- `mobile/lib/evaluate-store.ts` — NEW
- `mobile/lib/sentiment.ts` — NEW

Modified:
- `mobile/lib/api.ts` — added `evaluateRules` and `getSubscription`/`SubscriptionData`
- `mobile/lib/config.ts` — added `FREE_AI_QUESTION_LIMIT`
- `mobile/app/(tabs)/kundlis/_layout.tsx` — registered the three new routes
- `mobile/app/(tabs)/kundlis/[id]/index.tsx` — added discoverability links to run-rules and ai-chat

## Testing

Task 23's own `Testing:` line says "none — validated in Expo Go." No test infrastructure exists on `mobile/` (confirmed already true as of Task 22's final state), and no simulator/Expo Go run was actually performed in this session — verification below is limited to static checks (typecheck, lint, export build), consistent with the same limitation Task 22's summary documented and the explicit instruction not to claim device/simulator verification that wasn't actually done.

## Verification

- **Typecheck (`npx tsc --noEmit`, run from `mobile/`)**: PASS — exit code 0, no output.
- **Lint (`npx expo lint`, run from `mobile/`)**: PASS — exit code 0, no output. (One error was found and fixed during this session — see Deviations.)
- **Build/export (`npx expo export --platform ios`, run from `mobile/`)**: PASS — exit code 0.
  ```
  Starting Metro Bundler
  iOS Bundled 3042ms node_modules/expo-router/entry.js (1274 modules)
  › Assets (23): ...
  › ios bundles (1):
  _expo/static/js/ios/entry-9507f793609bdba34b851833ac267821.hbc (2.7MB)
  › Files (1):
  metadata.json (1.6KB)
  Exported: dist
  ```
  (`dist/` is a gitignored build artifact per `mobile/.gitignore`'s `dist/` entry — not committed.)

Acceptance criteria checked against the implementation:
- Run-rules screen shows a divisional chart picker (D1 default) + Run button; results screen groups matched rules by category with sentiment color and strength — `run-rules.tsx`'s chip grid defaulting to `"D1"`, `results.tsx`'s per-category sections rendering `ResultCard` (sentiment color via `mobile/lib/sentiment.ts`, strength text).
- AI chat screen shows a text input + message list; sending appends the user message and a placeholder response — `ChatInterface`'s `FlatList` + `TextInput`, `ai-chat.tsx`'s `handleSend` appending both messages synchronously.
- Free questions counter displayed; after 10 messages an upgrade/purchase prompt shows — `ai-chat-question-counter` testID text, `quotaReached = questionsAsked >= FREE_AI_QUESTION_LIMIT (10)` gating `UpgradePrompt`.
- Token balance displayed and decremented (UI-only) after the free quota — `ai-chat-token-balance` testID text; `setTokenBalance((balance) => Math.max(balance - 1, 0))` only fires once `next > FREE_AI_QUESTION_LIMIT`.

## Deviations

- **[bug found and fixed, in-scope]**: `results.tsx` originally used `useState` + `useEffect` (`setStored(getEvaluateResult(id))` called synchronously inside the effect body), which `npx expo lint` flagged under `react-hooks/set-state-in-effect`:
  ```
  /Users/pdesai/Coding/Work/CoffeeWithAstro/mobile/app/(tabs)/kundlis/[id]/results.tsx
    26:5  error  Error: Calling setState synchronously within an effect can trigger cascading renders
  ```
  Unlike `chart.tsx`/`index.tsx` (which wrap an async `load()` in an inner IIFE so their `setState` calls happen after an `await`), `getEvaluateResult` is a synchronous, side-effect-free pure read — there is no async work to await here, so the IIFE workaround doesn't apply. Fixed by replacing the `useState`/`useEffect` pair with a single `useMemo(() => (id ? getEvaluateResult(id) ?? null : null), [id])`, eliminating the effect entirely (no external system to synchronize with, per the lint rule's own guidance). Re-ran `npx expo lint` after the fix: clean, exit code 0.
- **[design decision]**: `evaluateRules` and `getSubscription` both call the Next.js web app's `/api/*` proxy routes, not FastAPI directly — unlike `fetchChart` (Task 22), which calls FastAPI's `/chart/{kundli_id}` directly and is documented as inheriting a known BOLA/IDOR gap (no ownership check) because of that. `frontend/app/api/evaluate/route.ts` enforces kundli ownership via Prisma (404/403) before ever calling FastAPI's `/evaluate`; routing through it here avoids introducing the same gap into a second endpoint. Confirmed the JSON field names sent (`kundli_id`, `divisional_chart`) match exactly what both the proxy route and FastAPI's `EvaluateRequest` model (`backend/app/routers/evaluate.py`) expect.
- **[design decision, per plan.md's explicit "left to engineer judgment"]**: The free-question counter and token-balance decrement in `ai-chat.tsx` are strictly UI-only local component state — no backend endpoint exists yet to debit tokens or increment `free_questions_used` (that's Tasks 30/31). `questionsAsked` initializes from the real `subscription.freeQuestionsUsed` on mount (so a user with real prior usage sees an accurate starting count), then increments locally per message sent this screen visit; it is not persisted (no `AsyncStorage`/`SecureStore` write). Closing/reopening the screen, navigating away and back, or restarting the app re-fetches the real, unaffected server value and the local counter restarts from it. This is intentional: since there is no backend truth to persist this simulation against, persisting it locally would let the displayed balance silently drift from the real server value with no way to reconcile until a real endpoint lands.
- **[in-scope, small addition]**: Added "Run Rules" and "Ask AI Assistant" links on `mobile/app/(tabs)/kundlis/[id]/index.tsx` and registered the three new routes in `_layout.tsx`. Neither file is in Task 23's literal Files list, but without them there is no in-app path to these new screens (a user would have to type the route directly) — mirrors the discoverability-link precedent Task 16 established on web for the identical gap.
- **[out-of-scope discovery, not acted on]**: No new issues were discovered outside this task's scope. The known FastAPI-direct BOLA/IDOR gap (`fetchChart`, Task 22) remains unfixed here as instructed — it was avoided for the two new endpoints added by this task by routing through the ownership-checked Next.js proxy instead, not by fixing the underlying gap itself.
