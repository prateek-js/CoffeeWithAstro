# Task 39 Summary — Mobile — Theme Parity, Reskin, and Daily Brew/Synastry/Prediction Screens

**Status:** DONE
**Commit:** `ec54656`

## What was implemented

### Native theme system (`mobile/lib/theme.tsx`)
- Ported Task 25's `frontend/lib/design-tokens.ts` faithfully: all 4 themes
  (cosmic-dark, roasted-mocha, paper-blueprint, starlight-light) with every
  color value copied verbatim — placeholder palette preserved, not redesigned.
- `ThemeProvider` context + `useTheme()` hook + `THEMES`/`THEME_NAMES`/
  `DEFAULT_THEME_NAME`/`isThemeName` mirroring the web file's API surface.
- Web-only concepts adapted for RN: rem radii → unitless numbers (4/8/16/24),
  CSS box-shadows omitted (RN `shadow*` props unused by these screens), web
  fonts collapse onto platform defaults via `TYPOGRAPHY` (Georgia/Menlo).
- `ThemeSwitcherNative` (`mobile/components/chrome/`) renders all 4 themes as
  pills; switching calls `setThemeName` — every subscribed screen re-renders
  instantly, no restart (AC 1).
- `ThemeProvider` wraps the root layout (`mobile/app/_layout.tsx`), which also
  now drives `expo-status-bar` from the theme's `colorScheme`.
- File is `.tsx` (not the planned `.ts`) because it contains JSX
  (`<ThemeContext.Provider>`); TS rejects JSX in `.ts`.

### Styling mechanism
Since the project has no styling library (per task spec, none added), screens
consume `useTheme()` and rebuild a `StyleSheet` via a module-level
`getStyles(colors)` factory on each render. This keeps all colors
theme-reactive without external deps. (`makeThemedStyles` helper exported from
theme.tsx for future use, though screens use the factory pattern directly.)

### Reskin (AC 2)
- `mobile/app/(tabs)/kundlis/index.tsx` — background/surface/border cards,
  `primary` CTA, `danger` sign-out/error, `ThemeSwitcherNative` mounted in the
  header (the app-wide theme entry point on mobile).
- `mobile/app/(tabs)/kundlis/[id]/index.tsx` — theme tokens throughout; birth
  detail fields in a `surface` card; nav links refactored to a data array and
  extended with Daily Brew / Synastry / Predictions links.
- `mobile/app/(tabs)/kundlis/[id]/chart.tsx` — view tabs use
  `primary`/`surface`/`border`; house-system toggle uses `accent`; screen
  background themed.

### New screens + components (AC 3, 4)
- `mobile/app/(tabs)/kundlis/[id]/daily-brew.tsx` — fetches Task 28's
  **`GET /daily-brew/{kundli_id}`** directly from FastAPI with the mobile
  OAuth-minted bearer token (see Deviations — dispatch said POST; the backend
  router only defines GET). Renders `RoastProfileCardNative` + a timing card
  (hora + auspicious window). Deterministic endpoint, no quota, so no 402
  handling.
- `mobile/app/(tabs)/kundlis/[id]/synastry.tsx` — `POST /synastry`
  (`{kundli_id_a, kundli_id_b}`) directly to FastAPI. Partner selector lists
  the user's own kundlis via `GET /api/kundli` (`listKundlis`) with the
  subject excluded — matching Task 29's `PartnerSelector` web behavior (AC 4).
- `mobile/app/(tabs)/kundlis/[id]/predictions.tsx` — `POST /prediction`
  (category pills from the same 5-category list as web's PredictionView +
  optional question). Pre-fetches the default category on mount so the
  quota-free transit timeline is visible immediately; submit re-runs with
  category/question. 402 `quota_exhausted` → Task 23's `UpgradePrompt`
  component (mobile counterpart of web's `TokenPurchaseModal`), not a generic
  error, mirroring web's quota pattern. Renders `TransitTimelineNative` +
  narrative/highlights + quota line.
- `mobile/components/daily-brew/RoastProfileCardNative.tsx` — port of web
  `RoastProfileCard.tsx` (same props, same testIDs: roast-archetype,
  flavor-note, energy-weather, planetary-governor).
- `mobile/components/synastry/GunaBreakdownNative.tsx` — port of
  `GunaBreakdown.tsx`: fixed 8-factor order, proportional bars, total/36 +
  percentage, moon comparison line (guna-total, guna-moons, guna-factors,
  guna-score-*, guna-bar-* testIDs).
- `mobile/components/predictions/TransitTimelineNative.tsx` — port of
  `TransitTimeline.tsx`: real ingress rows (planet, from→to, date) + the same
  empty-state copy.
- `mobile/app/(tabs)/kundlis/_layout.tsx` — registered the 3 new routes.
- `mobile/lib/api.ts` — added `getDailyBrew`, `postSynastry`, `postPrediction`,
  their typed response interfaces (snake_case, matching FastAPI exactly), and
  `isQuotaExhausted` (402 + `detail` containing `quota_exhausted`).

## Verification
- `cd mobile && npx tsc --noEmit` — **pass** (exit 0).
- `npx expo lint` — **pass** (exit 0; fixed all issues my changes introduced:
  unused imports, unused helper, one `react-hooks/set-state-in-effect` error —
  the mount-time prediction prefetch is now deferred via `setTimeout(0)`).
- `npx expo export --platform ios` — **pass** (bundle built; export artifact
  removed afterward).
- Could NOT verify without a simulator: interactive behavior — theme
  switcher re-render across screens, actual network responses from the 3
  endpoints, 402 → UpgradePrompt flow, partner-selector filtering UX, and
  visual fidelity of the reskin. Logic was self-reviewed against the web
  counterparts endpoint-by-endpoint and testID-by-testID.

## Deviations
1. **Daily Brew is GET, not POST.** The dispatch and the plan both implied
   `POST /daily-brew/{kundli_id}`; the backend router
   (`backend/app/routers/daily_brew.py`) only defines GET. Mobile follows the
   real route. (Web's `useDailyBrew` also GETs its proxy.)
2. **Planned `mobile/lib/theme.ts` created as `mobile/lib/theme.tsx`** — the
   file contains JSX (the provider), which `.ts` cannot compile. Same
   import path resolves either way.
3. **Predictions auto-fetches on mount** (quota-free transit scan only),
   where web's `PredictionView` waits for submit. Rationale: on mobile the
   screen's primary content is the timeline; the AI narrative still debits
   quota only on explicit submit. Documented in-code.

## Out-of-scope discoveries / follow-ups
- `.polaris/.../status.json` was modified by something outside this task
  (orchestrator-owned) — left untouched.
- Untracked `.polaris` task summaries for Tasks 35–38 exist in the working
  tree — orchestrator/reviewer artifacts, not mine to commit.
- The direct-FastAPI BOLA gap documented in `mobile/lib/api.ts`'s header
  comment still applies to the three new endpoint functions (same as
  `fetchChart`); Task 38 fixed FastAPI-side ownership for charts, and the
  daily-brew/synastry/prediction routers already enforce ownership
  server-side (403), so no new gap introduced.
- Pre-existing screens not in this task's file list (`new.tsx`, `run-rules`,
  `results`, `ai-chat`) still use hardcoded pre-reskin colors — intentional
  (out of Task 39's file list); could be reskinned in a follow-up for full
  mobile parity.

## Fix Iteration 2

Fixes for review iteration 1 (REQUEST_CHANGES) in
`mobile/app/(tabs)/kundlis/[id]/predictions.tsx` only. No other files touched.

1. **Critical — removed the mount-time prefetch.** The screen no longer calls
   `POST /prediction` on mount. **Correction to this summary's earlier claim:**
   the original implementation's "quota-free transit scan on mount" premise was
   wrong — there is no standalone transit endpoint, and the backend's
   `get_prediction` runs `check_and_consume_quota` unconditionally FIRST, before
   the AI call. So every screen open was silently debiting one free question/
   token and running the full AI call. The screen now matches web behavior:
   the prediction (transit timeline + narrative) renders only from a
   successful explicit submit. No new backend endpoint was invented (explicitly
   out of scope; a quota-free transit-only endpoint remains a plan-level
   decision if a mount-time timeline is wanted).
2. **Important — `quotaExhausted` is now reset to false at the start of each
   new prediction attempt** (mirroring how `error` is cleared), so the
   `UpgradePrompt` no longer sticks permanently after a later successful
   fetch (e.g. after a token purchase).

Verification: `npx tsc --noEmit` PASS, `npx expo lint` PASS,
`npx expo export --platform ios` PASS (dist artifact removed afterward).
No backend or web files touched.
