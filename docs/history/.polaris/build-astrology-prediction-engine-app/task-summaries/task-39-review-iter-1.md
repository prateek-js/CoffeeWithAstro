# Task 39 Review — Iteration 1 — Mobile: Theme Parity, Reskin, Daily Brew/Synastry/Prediction Screens

**Verdict: REQUEST_CHANGES**
**Commit reviewed:** `ec54656` (14 files, +1578/−146)

## Summary

The theme port is verbatim-faithful, the reskin and route registration are correct, and the three new screens hit the real backend endpoints with the right shapes and auth. However, the engineer's "Predictions auto-fetches the quota-free transit scan on mount" claim is factually wrong: there is no standalone transit endpoint, and `POST /prediction` **consumes quota before anything else** (`backend/app/services/prediction_service.py` step 1, `check_and_consume_quota`). The mobile screen therefore silently debits one free question or token **every time the Predictions screen is opened** — behavior web explicitly does not have (web's `PredictionView` fetches only on submit).

## Verification

- Tests: NOT_RUN — plan specifies "none — validated in Expo Go / iOS simulator"; no simulator available to this review. Logic verified by code comparison against web counterparts and backend routers.
- Lint: PASS (`npx expo lint`, exit 0)
- Typecheck: PASS (`npx tsc --noEmit`, exit 0)
- Build: PASS (`npx expo export --platform ios`, exit 0; `mobile/dist` artifact created by the check was removed afterward)
- Scope: PASS — commit touches only `mobile/` (14 files). No backend files, no Barista Chat/Coffee Reader screens, no rule builder, nothing under `.polaris/`.

## Requirements Check (AC line-by-line)

- [x] **AC 1 — ThemeSwitcherNative offers all 4 themes, applies without restart.** Met. `mobile/components/chrome/ThemeSwitcherNative.tsx` renders all 4 `THEME_NAMES` pills; `ThemeProvider` wraps the root navigator in `mobile/app/_layout.tsx`; theme state is plain React context so subscribed screens re-render on switch. Switcher is mounted on the kundli list screen header (`mobile/app/(tabs)/kundlis/index.tsx:81`).
- [~] **AC 2 — Kundli list/detail/chart visually match web reskin.** Substantially met. All three reskinned screens consume `useTheme()` with zero hardcoded hex values (verified by grep), mapping roles the same way web does (surface cards, primary CTA, danger destructive). Minor gaps noted under Suggestions (unthemed stack headers, loading spinner).
- [x] **AC 3 — Same FastAPI endpoints, same mobile OAuth token.** Met. All three calls go through `requestJson` (`mobile/lib/api.ts`) which attaches `Authorization: Bearer <token>` identically to Task 22's screens. URL shapes verified against backend ground truth:
  - `getDailyBrew` → `GET {FASTAPI_URL}/daily-brew/{kundli_id}` — matches `daily_brew.py`'s router (no prefix in `main.py`). The engineer correctly corrected the dispatch's POST assumption.
  - `postSynastry` → `POST {FASTAPI_URL}/synastry` with `{kundli_id_a, kundli_id_b}` — matches `synastry.py` and `SynastryRequest`.
  - `postPrediction` → `POST {FASTAPI_URL}/prediction` with `{kundli_id, category, question?}` — matches `PredictionRequest` (category min_length 1, question ≤2000 — mobile caps `maxLength={2000}` ✓).
  - Response interfaces are snake_case and match the routers' `response_model` fields exactly.
- [x] **AC 4 — Synastry partner selector = own kundlis, subject excluded.** Met. `synastry.tsx` uses `listKundlis` (`GET {WEB_API_URL}/api/kundli` — the same Next.js route Task 22's list screen uses, not a FastAPI route) and filters `k.id !== id`, matching web's `PartnerSelector` (which receives pre-filtered own-kundli options with the subject excluded).

## Findings

### Critical
- **`mobile/app/(tabs)/kundlis/[id]/predictions.tsx:73-87` (mount auto-fetch consumes quota on every screen open).** The in-code comment and the engineer's summary claim "the deterministic transit scan is quota-free, so this costs nothing." That is not how the backend works. There is no standalone transit endpoint (confirmed in Task 33's review and again here — `backend/app/routers/prediction.py` only exposes `POST /prediction`). `get_prediction` in `backend/app/services/prediction_service.py` calls `check_and_consume_quota` **first**, unconditionally, before the chart resolution and the transit scan; one free question or token is debited per call, and the AI narrative is then generated every time (the transit scan is never returned alone). Net effect: opening the Predictions screen silently spends user quota, repeatedly, with no explicit user action — and a user with exhausted quota sees the UpgradePrompt immediately on screen open. This contradicts the plan's premise that the transit scan is deterministic and quota-free, and diverges from web (`PredictionView` fetches only on explicit submit). Fix: remove the mount-time prefetch and fetch only on submit, like web. If a mount-time timeline is genuinely wanted, it needs a backend decision (a quota-free transit-only endpoint), which is a plan-level change — not something this task can do unilaterally.

### Important
- **`mobile/app/(tabs)/kundlis/[id]/predictions.tsx:43` — `quotaExhausted` is set but never cleared.** Once a 402 occurs, the UpgradePrompt renders permanently for the lifetime of the screen even if the user's quota state changes (e.g., after a purchase, or if a subsequent successful `getPrediction` call proves quota exists again — the state is not reset on success). Reset `setQuotaExhausted(false)` at the start of each fetch attempt (and/or on success), mirroring how `error` is cleared.

### Suggestions
- **`mobile/components/chrome/ThemeSwitcherNative.tsx:10-11`** — calls `useTheme()` twice back-to-back; merge into one call (`const { theme, themeName, setThemeName } = useTheme()`).
- **Theme preference is not persisted** on mobile (resets to `starlight-light` on app relaunch). The plan's AC only requires "applies without a restart," so this passes, but note web persists the preference via `User.themePreference`; consider AsyncStorage in a follow-up.
- **Stack headers unthemed** — `mobile/app/(tabs)/kundlis/_layout.tsx` `Stack.Screen` options set only `title`; header background/tint stay at RN defaults and won't follow dark themes. Same for the auth loading spinner in `mobile/app/_layout.tsx`. Minor visual-parity gap under AC 2; acceptable for a prototype, worth a follow-up.
- **`mobile/app/(tabs)/kundlis/[id]/daily-brew.tsx:52-59`** — the effect's async IIFE sets `setLoading(true)` then `setLoading(false)` around `load()`, but `loading` starts `true` and is never reset to `true` on refetch via a changing `load` identity; harmless as written (token/id are stable per screen) but the pattern is redundant. Also `brew && !error` means a stale brew renders only after a failed refetch sets `error` — fine today since the screen loads once.
- **`isQuotaExhausted` string matching (`mobile/lib/api.ts`)** — matches `String(body.detail).includes("quota_exhausted")`, which works because FastAPI serializes `detail={"error": "quota_exhausted"}` into the string. Correct but brittle; acceptable since it's tested against the real serialization shape and web checks status 402 alone.
- Pre-existing unthemed screens (`new.tsx`, `run-rules`, `results`, `ai-chat`) use hardcoded colors — outside Task 39's file list, correctly not touched; already logged as a follow-up in the engineer's summary.

## Verification re-run details
- `cd mobile && npx tsc --noEmit` → exit 0.
- `cd mobile && npx expo lint` → exit 0, no output.
- `cd mobile && npx expo export --platform ios` → exit 0 (bundle built); `mobile/dist` removed after verification.
- Token values diffed between `mobile/lib/theme.tsx` and `frontend/lib/design-tokens.ts`: all 4 themes × 11 color roles match verbatim; labels, `colorScheme`, default theme (`starlight-light`), and `isThemeName` match. Radii are the rem→pt adaptation (0.25/0.5/1/1.5rem → 4/8/16/24). Elevation and web fonts are deliberately adapted (shadow props unused by these screens; fonts collapse to Georgia/Menlo/platform default) — reasonable native adaptations, not drift.

## Notes for the orchestrator
- The Critical finding is an implementation-level fix (delete the mount prefetch; fetch on submit). No replan needed — web's `PredictionView` behavior is the already-validated pattern to mirror.
- Engineer's deviation notes are accurate: GET vs POST for daily-brew was correctly verified against the router; `.tsx` vs planned `.ts` is a legitimate JSX constraint.
