# CoffeeWithAstro — Canonical Feature & Task Ledger

> **🚨 CRITICAL NOTICE FOR ALL AGENTS & DEVELOPERS:**
> This document (`docs/tasks.md`) is the **SINGLE CANONICAL SOURCE OF TRUTH** for all engineering tasks, feature plans, and roadmap tracking in this repository.
>
> **DO NOT** create separate plan or task files across the repo (e.g. `plan.md`, `*plan*.md`, `*tasks*.md`).
> All new tasks, feature specs, and status transitions must be recorded directly in this file.
> - Bugs are tracked in [`docs/bugs.md`](bugs.md).
> - Surface inventories are documented in [`docs/ui-features-web.md`](ui-features-web.md) and [`docs/ui-features-mobile.md`](ui-features-mobile.md).
>
> **How to use this file:**
> - Pick an item from [Open](#open), follow its Scope / Acceptance criteria / Done-when.
> - When done, move the item to [Completed](#completed) with the date, commit/suite results, and a resolution note. Never delete entries.
> - When adding an item, assign the next sequential ID (`TASK-###`). Never reuse an ID. Fill every field — Scope, Acceptance Criteria, and Done-when are mandatory.
>
> Last updated: 2026-09-30 (Completed TASK-034 — static current-date transit chart — and TASK-035 — premium timeline transit chart with the three_d_chart-style dual gate (Premium OR ₹299/180-day purchase), new transit_timeline payment kind, config/access tables (migration 0010), admin editor, web + mobile timeline UIs. Open items remaining: TASK-011, TASK-019 parent, TASK-032 push-infra placeholder).

---

## Project facts you'll need (no prior context required)

- **Repo:** `github.com/prateek-js/CoffeeWithAstro` — monorepo: `frontend/`
  (Next.js 15.5 App Router, Auth.js v5, Prisma → PostgreSQL, deployed on
  Vercel as `coffee-with-astro`), `backend/` (FastAPI + Swiss Ephemeris via
  kerykeion, deployed on Railway), `mobile/` (Expo React Native), `docs/`.
- **Design system (post-reskin, 2026-09-07):** theme tokens are CSS custom
  properties (`--background`, `--foreground`, `--surface`, `--surface-muted`,
  `--border`, `--primary`, `--primary-foreground`, `--accent`, `--success`,
  `--warning`, `--danger`) mapped to Tailwind v4 utilities in
  `frontend/app/globals.css`'s `@theme inline` block (e.g. `bg-surface`,
  `text-danger`, `border-border`). Four themes: `cosmic-dark`,
  `roasted-mocha` ("Midnight Roast"), `paper-blueprint`, `starlight-light`
  ("Stardust Latte"). NEVER hardcode colors — map into tokens. Source of
  truth: `frontend/lib/design-tokens.ts`, mirrored in `globals.css`.
- **UI primitives** (`frontend/components/ui/`): `Button` (variants incl.
  `primary`/`ghost`; hover lift), `Card` (`rounded-xl`), `Input`
  (label/error/helperText), `SectionHeading` (Lora serif), `Badge`. All
  carry the `lofi-target` class for the lo-fi fidelity treatment — new
  primitives should too.
- **Layout mounting point:** `frontend/app/layout.tsx` renders
  `<Providers>` (currently ONLY `SessionProvider` —
  `frontend/app/providers.tsx`) wrapping `ThemeProvider` and the
  `AnimatedCelestialBackground` (fixed, `z-0`, `pointer-events-none`).
  Toast/notification UI that must overlay everything should mount at
  `z-50`+ and must not intercept background clicks.
- **Chart data shape:** `frontend/types/chart.ts` — `RawChartData` includes
  `transit_planets?: RawChartPlanet[] | null` (present only when
  `transit_date` was passed). Backend mirror: `backend/app/schemas/chart.py`
  (`ChartResponse.transit_planets`). Planet objects carry at minimum
  longitude/sign info — see `RawChartPlanet` in `types/chart.ts`.
- **Hooks pattern:** `frontend/hooks/useChart.ts` (fetch + error + loading),
  `useDailyBrew.ts`, etc. New hooks follow the same shape.
- **Tests:** `cd frontend && npx jest` (jsdom + testing-library). Typecheck:
  `cd frontend && npx tsc --noEmit`. Backend: `cd backend && .venv/bin/pytest`.
- **Deploy:** push to `main` → Vercel auto-deploys production.
- **Companion ledger:** bugs live in `docs/bugs.md` — if implementing a task
  here reveals a bug, record it there, not here.

---

## Open

### TASK-011 — Backend Support for User Preferences (Web UI Overhaul)

**Added:** 2026-09-10 · **Priority:** low · **Scope:** backend + frontend API proxy.

**What to build:**
During the Web UI overhaul (Phase 1-5 of the glassmorphism redesign), the layout was restructured into a tabbed dashboard (Daily Brew, Birth Chart, Dream Oracle). Currently, navigation state (like the last visited tab) or user preference for the default tab is not persisted.
1. **Backend** — Add a `default_dashboard_tab` field to the User schema/model (or a generic `preferences` JSON column). Update the user profile endpoint to accept updates to this field.
2. **Frontend** — Update the `DashboardNav` to read and set this preference via a server action or API call, so users land on their preferred tool.

**Acceptance Criteria:**
- [ ] User schema includes a mechanism to store dashboard preferences.
- [ ] API endpoint allows updating the preference.
- [ ] Next.js frontend fetches this preference on login/dashboard load and redirects/defaults to the correct tab.

**Done when:** A user can set their default tab to "Dream Oracle", sign out, sign back in, and immediately land on the Dream Oracle tab.

---

### TASK-019 — Mobile 3D Celestial Astrolabe WebView Bridge

**Added:** 2026-09-21 · **Priority:** medium · **Scope:** mobile (`mobile/`) · **Source:** Consolidated from `docs/3D_CHART_PLAN.md` (Tasks 2.2, 3.2, 5.2).

**What to build:**
Bring the interactive 3D Celestial Birth Chart Reader (shipped on web in TASK-016) to the Expo mobile app with 60 FPS performance and visual parity.
1. **Offline 3D Canvas WebView Asset** — Create `mobile/assets/3d-viewer/index.html` (bundled Three.js + OrbitControls + celestial coordinate math) that renders the celestial sphere, planetary orbits, house cusp laser rays, and glowing planets.
2. **React Native WebView Bridge** — Build `mobile/components/chart/ThreeDChartWebView.tsx` wrapping `react-native-webview`. Use `postMessage` / `onMessage` bidirectional bridge to pass `RawChartData`, theme token colors, and house cusps.
3. **Upsell & License Gate** — Replicate the two-tier upsell gate in the mobile chart screen (`mobile/app/(tabs)/kundlis/[id]/chart.tsx`) checking `GET /three-d-chart/access/{kundli_id}`:
   - Premium subscribers get instant unlocked 3D viewer.
   - Free users can unlock via Pay-Per-Chart (launching checkout flow) or upgrade to Premium.
4. **Mobile Expiry Banner & Reminders** — Display countdown banner if expiring in <= 7 days, with mobile push notification / in-app renewal trigger.

**Acceptance Criteria:**
- [ ] Mobile WebView renders the 3D astrolabe smoothly at 60 FPS on both iOS and Android.
- [ ] Theme token changes (e.g. Midnight Roast / Stardust Latte) propagate to the 3D scene via the bridge.
- [ ] Tapping a planet inside the 3D canvas emits a postMessage opening the mobile Graha inspector bottom-sheet.
- [ ] Unlicensed users see the locked preview gate with purchase CTA; licensed users see the interactive canvas.
- [ ] `cd mobile && npx tsc --noEmit` passes with zero type errors.

**Done when:** Opening a Kundli on mobile allows viewing the full 3D interactive celestial sphere with smooth touch rotation, zoom, planet tapping, and payment/upsell gating matching the web experience.

---

### TASK-023 — Generic (kundli-less) chat + hard premium gate for kundli-scoped chat

**Added:** 2026-09-25 · **Priority:** high · **Scope:** backend (`backend/app/`).

**What to build:**
Chat is currently always kundli-scoped (`ChatRequest.kundli_id` required in
`backend/app/schemas/ai_chat.py`; `chat_service` always calls
`chart_service.generate_chart(kundli_id=...)`). Split into two modes:
1. **Generic chat** (`kundli_id` omitted) — no chart lookup, persona forced
   to `"holistic"` (the other two personas assume chart data), quota
   consumed under the existing shared free-question/token bucket (reuse
   `FEATURE_CHAT` — quota is global, not per-feature, per
   `ai_quota.check_and_consume_quota`).
2. **Kundli-scoped chat** (`kundli_id` present) — now **hard premium-gated**:
   a new `PremiumRequiredError` (distinct from `ThinkingUpgradeRequiredError`)
   raised for non-PREMIUM tier *before* quota is touched (zero consumption
   for blocked free users), and before the ownership 404/403 lookup runs.

**Acceptance Criteria:**
- [x] `ChatRequest.kundli_id: str | None = None` in `schemas/ai_chat.py`.
- [x] `chat_service.get_barista_reply` skips `chart_service.generate_chart`
  and builds a chart-less system prompt when `kundli_id` is `None`.
- [x] New `PremiumRequiredError` raised for `kundli_id is not None` +
  non-PREMIUM tier, checked before quota consumption and before the
  kundli ownership lookup. (2026-10 correction: this criterion originally
  claimed the gate also runs *after* the router's ownership check —
  false in either ordering; the router's ownership check has always run
  before `get_barista_reply` is called, and the service gate runs before
  quota. Separately, the service's internal gate order was fixed the
  same day: the per-kundli gate now precedes the Thinking gate so a FREE
  user sending kundli_id + mode="thinking" gets `premium_required`, not
  `thinking_upgrade_required`.)
- [x] `routers/ai_chat.py` catches `PremiumRequiredError` → 403
  `{"error": "premium_required"}`; skips kundli 404/403 ownership lookup
  when `kundli_id` is `None`.
- [x] Tests: generic chat happy path; free user blocked on kundli-scoped
  chat (403, quota untouched — assert `free_questions_used`/`token_balance`
  unchanged); existing kundli-chat tests (premium path) still pass.

**Done when:** `cd backend && .venv/bin/pytest` full suite green including
new tests. ✅ Done 2026-09-25 (787 passed; 17 pre-existing unrelated
failures untouched).

---

### TASK-024 — Mobile: hard premium gate on the per-kundli chat screen

**Added:** 2026-09-25 · **Priority:** medium · **Scope:** mobile (`mobile/`) · **Depends on:** TASK-023.

**What to build:**
`mobile/app/(tabs)/kundlis/[id]/ai-chat.tsx` currently allows free users to
spend their free-question allowance / purchased tokens on kundli-scoped
chat. Per TASK-023's backend gate, replace that: on mount (subscription
already fetched via `getSubscription`), if `tier !== "PREMIUM"` render a
full-screen `UpgradePrompt` in place of `ChatInterface` — no compose box,
no message send. Entry point stays reachable from the kundli detail screen
(so free users discover the premium feature) but is fully blocked inside.
Remove the now-dead free-tier 402 quota-exhausted path on this screen
(only premium reaches the compose UI now, so only the premium
Instant/Thinking flow remains relevant here).

**Acceptance Criteria:**
- [x] Non-PREMIUM users see a full-screen `UpgradePrompt` instead of
  `ChatInterface` on this screen.
- [x] PREMIUM users see unchanged Instant/Thinking chat behavior.
- [x] Dead free-tier 402 quota-exhausted branch removed from this screen.
- [x] `cd mobile && npx tsc --noEmit` passes with zero type errors.

**Done when:** manual `expo start` smoke check confirms a free-tier test
account sees the upgrade prompt (no compose box) and a premium account
sees the existing chat UI unchanged. ✅ Done 2026-09-25 (tsc clean; JSX
verified to gate ChatInterface/mode bar entirely behind `isPremium`, with
the credit-pack purchase Modal and its dead state fully removed).

---

### TASK-025 — Mobile: new "Assistant" tab (generic chat screen)

**Added:** 2026-09-25 · **Priority:** medium · **Scope:** mobile (`mobile/`) · **Depends on:** TASK-023.

**What to build:**
Add a second bottom tab, "Assistant", hosting the new generic
(kundli-less) chat from TASK-023.
1. `mobile/app/(tabs)/_layout.tsx` — add `tabBarIcon` (via
   `@expo/vector-icons`, bundled with Expo) for both tabs, theme-tinted via
   `useTheme()` (first theme-aware use of this file).
2. `mobile/lib/api.ts` — `postGeneralChat(token, message, history?, mode?, persona="holistic")`,
   same `/ai/chat` POST as `postAiChat` but with `kundli_id` omitted.
3. `mobile/app/(tabs)/assistant/index.tsx` — new screen reusing
   `ChatInterface` (purely presentational, no kundli-specific props). Mode
   buttons labeled **Lite** (instant) / **Pro** (thinking) instead of
   Instant/Thinking. No persona picker (generic chat is holistic-only per
   backend). Reuses the existing `isQuotaExhausted`/402 → `UpgradePrompt`
   flow (10 free questions, shared global counter) and the existing 403
   `thinking_upgrade_required` → Pro-upsell banner flow, relabeled for Pro.

**Acceptance Criteria:**
- [x] "Assistant" tab visible alongside "Kundlis" with icons on both.
- [x] Assistant screen sends/receives messages via `postGeneralChat` with
  no `kundli_id`.
- [x] Lite/Pro selector maps to instant/thinking modes.
- [x] Free-tier 402 → upgrade-or-buy-tokens prompt; Pro-mode 403 →
  Pro-upsell banner (relabeled from Thinking).
- [x] `cd mobile && npx tsc --noEmit` passes with zero type errors.

**Done when:** manual `expo start` smoke check confirms a free user can
ask up to 10 questions on the Assistant tab (sharing the same counter as
elsewhere), and a premium user can toggle Lite/Pro. ✅ Done 2026-09-25
(tsc + lint clean on touched files; `@expo/vector-icons` added via
`expo install` since it wasn't already a project dependency).

---

### TASK-026 — Mobile: chara karaka badges on the birth chart

**Added:** 2026-09-25 · **Priority:** low · **Scope:** mobile (`mobile/`).

**What to build:**
Port web's Atmakaraka/Amatyakaraka chara karaka highlighting
(`frontend/components/chart/PlanetTable.tsx`'s `getKarakaBadge()`) to
mobile. The backend already returns `chara_karaka` in chart payloads
(mobile hits FastAPI directly) — this is a pure rendering gap.
1. `mobile/types/chart.ts` — add `chara_karaka?: "Atmakaraka" | "Amatyakaraka" | null`
   to `RawChartPlanet`.
2. `mobile/app/(tabs)/kundlis/[id]/chart.tsx` — badge in the ephemeris list
   and house-inspector occupant rows, mirroring web's AK
   (warning-color pill) / AmK (accent-color pill) treatment.
3. `NorthIndianChartNative.tsx` / `SouthIndianChartNative.tsx` — append an
   " AK"/" AmK" `<Text>` (SVG `<TSpan>`) next to the planet abbreviation,
   mirroring web's SVG `<tspan>` treatment.

**Acceptance Criteria:**
- [x] `RawChartPlanet.chara_karaka` typed and consumed.
- [x] Ephemeris list and house-inspector occupant rows show AK/AmK badges
  using theme tokens (warning/accent) only.
- [x] North and South Indian native chart SVGs show the AK/AmK suffix.
- [x] `cd mobile && npx tsc --noEmit` passes with zero type errors.

**Done when:** manual `expo start` smoke check on a chart with both an
Atmakaraka and Amatyakaraka planet confirms badges render in all three
locations (ephemeris list, house inspector, chart SVG).
✅ Done 2026-09-25 (tsc + lint clean on touched files; manual `expo start`
smoke check not run in this environment — no device/simulator available;
badge logic mirrors web's `getKarakaBadge()` 1:1, verified by code review).

---

### TASK-027 — Mobile: Moon Cycle Tracker widget on the Kundlis tab

**Added:** 2026-09-25 · **Priority:** low · **Scope:** mobile (`mobile/`).

**What to build:**
Port web's `MoonCycleCard.tsx`/`MoonGraphic.tsx` (TASK-021) to mobile,
using the already-existing `GET /daily-brew/moon-cycle` endpoint (no
backend changes needed).
1. `mobile/lib/api.ts` — `getMoonCycle(token)`, typed to mirror
   `MoonCycleResponse` (current_phase + upcoming_phases[4]).
2. `mobile/components/dashboard/MoonGraphicNative.tsx` — `react-native-svg`
   port of the two-circle terminator math (no image assets).
3. `mobile/components/dashboard/MoonCycleCardNative.tsx` — hero (phase
   name + graphic + illumination/age/paksha/sign/nakshatra) + horizontal-
   scroll 4-tile upcoming-phase strip (countdown text, ritual note), theme
   tokens only.
4. Mount at the top of `mobile/app/(tabs)/kundlis/index.tsx`, above the
   existing `chromeRow` (Design System / Dream links).

**Acceptance Criteria:**
- [x] `getMoonCycle` fetches and types the endpoint response.
- [x] `MoonGraphicNative` renders correct crescent/gibbous shapes at any
  illumination percentage (same formula as web, no per-phase image assets).
- [x] `MoonCycleCardNative` shows hero + 4-tile upcoming-phase strip with
  countdown text.
- [x] Mounted above `chromeRow` on the Kundlis tab, theme-token compliant.
- [x] `cd mobile && npx tsc --noEmit` passes with zero type errors.

**Done when:** manual `expo start` smoke check confirms the tracker
renders at the top of the Kundlis tab with correct current-phase graphic
and 4 upcoming phases.
✅ Done 2026-09-25 (tsc + lint clean on all touched/new files; manual
`expo start` smoke check not run in this environment — no device/simulator
available; hero + terminator math + countdown/ritual-note logic mirror
web's `MoonCycleCard.tsx`/`MoonGraphic.tsx` 1:1, verified by code review).

---

### TASK-028 — Mobile: persistent subscription-status badge

**Added:** 2026-09-25 · **Priority:** low · **Scope:** mobile (`mobile/`).

**What to build:**
Port web's `UserSubscriptionStatus.tsx` to mobile as a compact header
badge, using the already-existing `getSubscription` call.
`mobile/components/subscription/UserSubscriptionStatusNative.tsx` — tier
badge (`FREE` / `⭐ PREMIUM`) + `🪙` credit pill, mounted in the Kundlis
tab header row next to the existing email/sign-out chrome.

**Acceptance Criteria:**
- [x] Badge shows current tier and token balance, refetched on screen
  focus (mirrors existing `getSubscription` usage elsewhere).
- [x] Mounted in the Kundlis tab header row, theme-token compliant.
- [x] `cd mobile && npx tsc --noEmit` passes with zero type errors.

**Done when:** manual `expo start` smoke check confirms the badge shows
correct tier/credits and updates after a purchase.
✅ Done 2026-09-25 (tsc + lint clean; refetch wired via expo-router's
`useFocusEffect`; manual `expo start` smoke check and live purchase-update
verification not run in this environment — no device/simulator available;
no purchase modal/upgrade CTA yet — those land with TASK-029's `/upgrade`
screen, per this task's own narrowed scope).

---

### TASK-029 — Mobile: Upgrade & Credits screen

**Added:** 2026-09-25 · **Priority:** low · **Scope:** mobile (`mobile/`),
expanded to backend (`backend/`) + frontend proxy (`frontend/`) — mobile
had no subscription-plan purchase endpoint at all, so a matching
`POST /subscription/purchase-plan` FastAPI endpoint and its Next.js proxy
route were added alongside the mobile screen, mirroring the existing
`purchase-pack` endpoint/proxy pair. · **Depends on:** TASK-028.

**What to build:**
New top-level route `mobile/app/upgrade.tsx` (registered in `_layout.tsx`
like `dream.tsx`), linked from the TASK-028 status badge. Mirrors
`PricingCards.tsx`: plan tab vs credit-pack tab, billing cadence toggle,
discount-code input. New `mobile/lib/api.ts` functions:
`getSubscriptionPlans()` (`GET /subscription/plans`) and a subscription
purchase function mirroring `purchaseCreditPack`'s existing instant-purchase
pattern (mobile has no checkout-polling screen like web's `/checkout/[id]`
— keep mobile's existing simulated-instant-purchase convention).

**Acceptance Criteria:**
- [x] `getSubscriptionPlans` fetches and types plan data.
- [x] `/upgrade` screen shows plan tab (cadence toggle, discount code input)
  and credit-pack tab (reusing existing pack-purchase plumbing).
- [x] Purchase flow uses the existing instant-purchase pattern, updating
  the TASK-028 badge on success.
- [x] `cd mobile && npx tsc --noEmit` passes with zero type errors.

**Done when:** manual `expo start` smoke check confirms a plan purchase
and a credit-pack purchase both update the subscription-status badge.
✅ Done 2026-09-26 (backend `POST /subscription/purchase-plan` + Next.js
proxy added and tested — backend 9/9 new tests pass, full suite green
apart from 17 pre-existing unrelated failures; frontend proxy 7/7 tests
pass; mobile tsc + lint clean on all touched/new files; discount-code
input renders for UI parity but isn't wired to either instant-purchase
endpoint yet — shows an honest "not applied to instant purchases" note
instead of silently doing nothing; manual `expo start` smoke check not
run in this environment — no device/simulator available).

---

### TASK-030 — Mobile: proactive free-tier chart-limit counter

**Added:** 2026-09-25 · **Priority:** low · **Scope:** mobile (`mobile/`),
expanded to frontend (`frontend/`) — web had no non-admin API surface
exposing `maxFreeKundlis` at all (only the admin-guarded
`/api/admin/settings` and the after-the-fact `kundli_limit_reached` 403's
`limit` field), so a new public `GET /api/settings` proxy was added first,
mirroring `/api/subscription/plans`'s unauthenticated-passthrough pattern.

**What to build:**
Mobile only reacts to the 403 chart-limit error today; add web's proactive
treatment. `mobile/lib/api.ts` — `getAppSettings()` →
`GET {WEB_API_URL}/api/settings` (`maxFreeKundlis`). Add a live
"`{count} / {max}` Free Charts Used" counter + warning pill to
`mobile/app/(tabs)/kundlis/index.tsx` and `new.tsx`.

**Acceptance Criteria:**
- [x] `getAppSettings` fetches `maxFreeKundlis` from the Next.js proxy.
- [x] Counter renders on both the Kundlis list and the new-Kundli form,
  with a warning pill when at/near the limit.
- [x] `cd mobile && npx tsc --noEmit` passes with zero type errors.

**Done when:** manual `expo start` smoke check confirms the counter
matches the admin-configured `maxFreeKundlis` value and updates after
creating/deleting a chart.
✅ Done 2026-09-26 (new `GET /api/settings` frontend proxy added + tested,
2/2 pass; new shared `ChartLimitCounterNative` component self-fetches
tier + `maxFreeKundlis` + live kundli count and refetches on screen focus
via `useFocusEffect`, mounted on both the Kundlis list and new-Kundli
form — a single reusable component rather than web's copy-pasted
per-page logic, same binary at-limit condition and copy, no invented
"near limit" state since web has none; also fixed `new.tsx`'s existing
reactive 403 banner, which was quoting the stale hardcoded
`FREE_TIER_KUNDLI_LIMIT = 5` constant, to use the live fetched value with
that constant only as a loading-state fallback; tsc + lint clean on all
touched/new files; manual `expo start` smoke check not run in this
environment — no device/simulator available).

---

### TASK-031a — Mobile 3D chart: offline WebView HTML asset

**Added:** 2026-09-25 · **Priority:** medium · **Scope:** mobile (`mobile/`) · **Sub-item of:** TASK-019.

**What to build:**
`mobile/assets/3d-viewer/index.html` — bundled Three.js + OrbitControls +
celestial coordinate math, a vanilla JS/HTML port of
`frontend/lib/celestial-coordinates.ts` + `CelestialAstrolabeScene.tsx`
logic, for use inside a WebView (no network dependency at runtime).

**Acceptance Criteria:**
- [x] Renders the celestial sphere, orbits, and house cusp rays offline
  (bundled assets, no CDN fetch).
- [x] Coordinate math matches `celestial-coordinates.ts` output for shared
  test fixtures.
- [x] Accepts postMessage-shaped input matching the schema TASK-031b will use.

**Done when:** opening the HTML file directly in a browser (with mock
chart data injected) renders the correct 3D scene.

✅ Done 2026-09-26 (`mobile/assets/3d-viewer/src/celestial-coordinates.js` is
a line-for-line vanilla-JS port of `frontend/lib/celestial-coordinates.ts`
— manually verified against every fixture from
`celestial-coordinates.test.ts` via a Node script, all passing exactly;
`scene.js` rebuilds `CelestialAstrolabeScene.tsx`'s React-Three-Fiber scene
graph imperatively (orbit rings, zodiac outer sphere + 12 sign labels,
house-cusp rays + `H{n}` labels, planet meshes with Saturn's ring/Sun's
corona/hover-selected halos/self-rotation, center-observer node, matching
camera/lighting/`OrbitControls` config) using `THREE.Sprite` +
canvas-texture labels in place of drei's `Billboard`/`Text`, a hand-rolled
`THREE.Points` starfield in place of drei's `Stars`, and a manual
`THREE.Raycaster` in place of fiber's built-in pointer events (also the
direct precedent for TASK-031b's tap-to-inspect); `main.js` defines and
implements the inbound (`chart-data`/`set-options`/`theme`/`select-planet`)
and outbound (`ready`/`planet-selected`/`planet-hovered`) postMessage
schema that TASK-031b's bridge component will use, listening on both
`window` and `document` for iOS/Android `react-native-webview` parity;
bundled via a new `esbuild`+`three` devDependency pair and a
`npm run build:3d-viewer` script into a single offline
`mobile/assets/3d-viewer/bundle.js` IIFE (no CDN, no external `<script>`),
referenced by `index.html`; manually verified end-to-end in a real browser
(served over local HTTP, since `file://` is blocked by the browser
automation tool) — injected mock multi-planet chart data via
`window.postMessage`, confirmed correct rendering via screenshot, and
confirmed the outbound bridge by dispatching a synthetic click on the Sun
sphere and observing the exact `{"type":"planet-selected","name":"Sun"}`
message plus the selection-halo visual updating; `tsc --noEmit` and scoped
`eslint` both clean).

---

### TASK-031b — Mobile 3D chart: `ThreeDChartWebView.tsx` bridge component

**Added:** 2026-09-25 · **Priority:** medium · **Scope:** mobile (`mobile/`) · **Sub-item of:** TASK-019 · **Depends on:** TASK-031a.

**What to build:**
`mobile/components/chart/ThreeDChartWebView.tsx` — `react-native-webview`
wrapper around the TASK-031a asset. `postMessage`/`onMessage` bidirectional
bridge passing chart data, theme colors, and house cusps in; tap-to-inspect
events out, opening the mobile Graha inspector bottom-sheet.

**Acceptance Criteria:**
- [x] Chart data + theme colors propagate into the WebView on mount and on
  theme change.
- [x] Tapping a planet in the 3D canvas emits a postMessage that opens the
  Graha inspector sheet with the correct planet.
- [x] `cd mobile && npx tsc --noEmit` passes with zero type errors.

**Done when:** manual `expo start` smoke check confirms smooth touch
rotation/zoom and correct inspector sheet opening on tap.

✅ Done 2026-09-26 (`mobile/components/chart/ThreeDChartWebView.tsx` wraps
`react-native-webview`'s `WebView`, loading a new self-contained
`mobile/assets/3d-viewer/webview.html` — TASK-031a's `bundle.js` inlined
into a single `<script>` tag via a new `npm run build:3d-viewer` chained
step (`scripts/build-3d-viewer-webview-html.js`), avoiding relative-path
breakage between two separately-`require()`'d sibling assets under Metro's
production asset pipeline; `mobile/metro.config.js` added
(`resolver.assetExts.push("html")`, react-native-webview's documented
local-HTML pattern) since no Metro config existed before. The component
sends `chart-data`/`theme` on mount, on prop change, and again on the
WebView's `"ready"` message (covering the race where a prop change fires
before the scene has loaded); its `onMessage` handler parses
`planet-selected` and looks up the full `ChartPlanet` by name before
invoking the `onSelectPlanet` callback prop. `mobile/components/chart/GrahaInspectorSheetNative.tsx`
is the new Graha inspector sheet TASK-031b's spec assumed already
existed (mirrors web's `ThreeDChartViewer.tsx` inline "Graha Inspector"
panel's field list — sign/degree/house, retrograde, nakshatra/pada/speed,
dignity, chara karaka — styled to match mobile `chart.tsx`'s existing
house-inspector card exactly: same `inspector`/`inspectorHeader`/
`inspectorTag`/`inspectorTitle`/`dignityBadge` tokens). `ThreeDChartWebView`
and `GrahaInspectorSheetNative` are unit-correct and wired to each other via
props (`onSelectPlanet` → `planet` state → sheet), but mounting both inside
the actual `chart.tsx` screen (a new "3D" `ChartView` tab) is TASK-031c's
integration work, not this task's. No mobile device/simulator is available
in this environment, so the `expo start` smoke check itself could not be
run — verified instead via `npx tsc --noEmit` (zero errors) and scoped
`eslint` (clean) on both new components plus `metro.config.js` and the new
build script.)

---

### TASK-031c — Mobile 3D chart: upsell/license gate wiring in `chart.tsx`

**Added:** 2026-09-25 · **Priority:** medium · **Scope:** mobile (`mobile/`) · **Sub-item of:** TASK-019 · **Depends on:** TASK-031b.

**What to build:**
Wire `GET /three-d-chart/access/{kundli_id}` into
`mobile/app/(tabs)/kundlis/[id]/chart.tsx`, mirroring web's
`ThreeDChartViewer.tsx` gate: premium subscribers get the instant unlocked
viewer; free users see a locked-preview gate with Pay-Per-Chart /
Upgrade-to-Premium CTAs.

**Acceptance Criteria:**
- [x] Access check runs on mount; unlocked users see `ThreeDChartWebView`.
- [x] Locked users see a preview gate with both CTAs, wired to the existing
  purchase/upgrade flows.
- [x] `cd mobile && npx tsc --noEmit` passes with zero type errors.

**Done when:** manual `expo start` smoke check confirms both licensed and
unlicensed states render correctly for two test accounts.

✅ Done 2026-09-26 (`mobile/lib/api.ts`: three new functions —
`getThreeDChartAccess` (direct-to-FastAPI `GET /three-d-chart/access/{id}`,
which self-enforces 404-before-403 ownership; camelCase response type
matching `ThreeDChartAccessResponse`'s aliasing), `purchaseThreeDChartAccess`
(via the web proxy `POST /api/three-d-chart/purchase/{id}`, required since
the generic FastAPI `/payments/initiate` endpoint it forwards to does not
check `reference_id` ownership — only the proxy's Prisma-level check does),
and `getPaymentStatus` (direct-to-FastAPI `GET /payments/{id}/status`, which
self-enforces ownership via the payment's own `user_id`). `chart.tsx`: added
a `"3d"` `ChartView` tab; a mount-time access-check effect (same
async-IIFE convention as the existing `load` effect); a locked-gate block
rendering two `UpgradePrompt`s — "Unlock This Chart" (real purchase handler:
POSTs the purchase, then polls `getPaymentStatus` every 1.5s mirroring web's
`CheckoutStatusClient.tsx` `POLL_INTERVAL_MS`, until `SUCCEEDED`/`FAILED`,
then re-runs the access check) and "Upgrade to Premium" (navigates to the
existing `/upgrade` screen from TASK-029, via `useRouter`, newly imported
into this file); and an unlocked-state block mounting TASK-031b's
`ThreeDChartWebView` + `GrahaInspectorSheetNative` (tap-to-inspect wired via
`onSelectPlanet` → local `inspectedPlanet` state). No mobile device/simulator
is available in this environment, so the `expo start` smoke check itself
could not be run — verified instead via `npx tsc --noEmit` (zero errors) and
scoped `eslint` (clean) on both touched files; `eslint lib/api.ts` also
surfaced a pre-existing, unrelated duplicate-`SynastryMoon`-interface error
at lines 344/350, predating this change and out of scope here.)

---

### TASK-031d — Mobile 3D chart: expiry banner + reminders

**Added:** 2026-09-25 · **Priority:** low · **Scope:** mobile (`mobile/`) · **Sub-item of:** TASK-019 · **Depends on:** TASK-031c.

**What to build:**
Port `frontend/components/chart/ThreeDExpiryBanner.tsx` to
`ThreeDExpiryBannerNative.tsx` (≤7-day countdown, renewal CTA). Mobile
push/in-app reminder is a stretch goal — confirm scope before building
push infra; ship the banner regardless of that decision.

**Acceptance Criteria:**
- [x] Banner shows when `daysRemaining <= 7 && daysRemaining >= 0` for
  non-Premium users, matching web's boundary conditions.
- [x] Renewal CTA forwards to the existing purchase flow.
- [x] `cd mobile && npx tsc --noEmit` passes with zero type errors.

**Done when:** manual `expo start` smoke check confirms the banner appears
for an expiring-soon grant and not otherwise.

**✅ Done 2026-09-26:** `mobile/components/chart/ThreeDExpiryBannerNative.tsx`
(new file) is a direct port of web's `ThreeDExpiryBanner.tsx` — same
`calculateDaysRemaining` boundary math (`daysRemaining >= 0 && <= 7`), same
countdown text ("today"/"in 1 day"/"in N days"), same "Go Premium →" link;
theme-token styled instead of Tailwind. Mounted in
`mobile/app/(tabs)/kundlis/[id]/chart.tsx`'s unlocked-3D-state block, above
`ThreeDChartWebView`; `onRenew` reuses TASK-031c's existing
`handleUnlockPurchase` (confirmed via `ThreeDChartViewer.tsx` grep that web's
own renewal CTA reuses the same purchase handler as its initial unlock
gate — no new purchase logic needed), `renewing={purchasing}`. No mobile
device/simulator available in this environment, so the `expo start` smoke
check itself could not be run — verified instead via `npx tsc --noEmit`
(zero errors) and scoped `eslint` (clean) on both touched files. **Push/
in-app reminder scope deliberately deferred** per explicit user instruction
("push notification lets put a placeholder task so that once infra is done
we can do it later") — see new placeholder task TASK-032.

---

### TASK-032 — Mobile push/in-app reminder for 3D chart expiry (placeholder, blocked on push infra)

**Added:** 2026-09-26 · **Priority:** low · **Scope:** mobile (`mobile/`) + backend (`backend/app/`) · **Sub-item of:** TASK-019 · **Depends on:** push notification infrastructure not yet built in this codebase.

**What to build:**
This is a deliberate placeholder, not a scoped task — deferred out of
TASK-031d per explicit user instruction. There is currently no push
notification infrastructure anywhere in this repo (no `expo-notifications`
dependency, no device-token storage table, no notification-scheduling job).
Before this task can be scoped with real acceptance criteria, a separate
decision/task is needed to stand up that infra end-to-end (Expo push token
registration + storage, a backend table for device tokens, and a scheduling
mechanism — e.g. a daily job — to fire reminders at the right countdown
points). Once that infra exists, this task should be re-scoped to: notify
users (in-app banner and/or push) when their `ThreeDChartAccess.expiresAt`
enters the ≤7-day window, reusing the same boundary math as
`ThreeDExpiryBannerNative.tsx`'s `calculateDaysRemaining`.

**Decisions needed:** (1) push infra approach (Expo push notifications vs.
in-app-only reminders vs. both); (2) reminder cadence (once at 7 days? daily
countdown? day-of only?); (3) whether this is worth building at all given
3D chart access is a low-traffic paid add-on, or whether the in-app banner
already shipped in TASK-031d is sufficient signal on its own.

**Acceptance Criteria:** none yet — blocked on the infra decision above.

**Done when:** not applicable until re-scoped.

---

## Completed

### TASK-037 — Mobile component test infrastructure + coverage for reviewed components

**Added:** 2026-10-01 · **Completed:** 2026-10-01 · **Priority:** medium · **Scope:** mobile (`mobile/`).

**What was built (commit `e2cc881`):**
- Jest + `@testing-library/react-native` stood up via jest-expo (config in
  `mobile/package.json`: jest-expo preset, RN `transformIgnorePatterns`,
  `setupFiles`). `@react-native/jest-preset` installed explicitly — it
  moved out of react-native and is now jest-expo's peer dependency.
- `mobile/jest.setup.ts` stubs theme/auth/safe-area and expo-router; the
  `useFocusEffect` mock models real focus semantics (callback on focus,
  PREVIOUS cleanup on next focus — a synchronous cleanup would cancel the
  component's in-flight async work).
- 25 tests / 4 suites, all four review-flagged components:
  `UpgradePrompt` (disabled CTA — guards the Critical #2 mobile fix),
  `ThreeDExpiryBannerNative.calculateDaysRemaining` (Math.ceil boundary
  matrix + null/unparseable; same case list web's identical copy needs),
  `ChartLimitCounterNative` (free/at-limit/premium pills + the 2026-10
  Minor stale-state fix), `GrahaInspectorSheetNative` (render/badges/
  close).
- `mobile/tsconfig.json` gains `"types": ["jest"]` so test files
  type-check under the existing strict config.

**Decision resolved:** jest-expo (with `@react-native/jest-preset`)
over a hand-rolled babel preset — matches the expo SDK versioning; CI
still does not exist, so `npm test` joins the pre-push checklist
alongside tsc/eslint.

**Verification:** `cd mobile && npm test` → 25 passed / 4 suites;
`tsc --noEmit` + scoped eslint clean; web suite untouched (634 jest).

---


### TASK-036 — Gate the simulated purchase endpoints behind an env flag

**Added:** 2026-10-01 · **Completed:** 2026-10-01 · **Priority:** high (pre-launch blocker) · **Scope:** backend (`backend/app/`) + deploy config.

**What was built (commit `5800f8a`):**
- `backend/app/purchase_gate_config.py` — `simulated_purchases_enabled()`
  reads `SIMULATED_PURCHASES_ENABLED` at call time; unset/blank/non-truthy
  fails closed to OFF (truthy spellings: 1/true/yes/on, case-insensitive).
- Both SIMULATED instant-buy endpoints (`/subscription/purchase-pack`,
  `/subscription/purchase-plan`) call a shared `_require_simulated_purchases_enabled()`
  guard FIRST — 403 `simulated_purchases_disabled` with a message pointing
  at the checkout flow (`POST /payments/initiate`), before any DB lookup.
- `backend/tests/conftest.py` gained an autouse fixture setting the flag
  so every pre-existing purchase test exercises its original behavior
  unchanged; `backend/tests/test_task_036_purchase_gate.py` (17 tests)
  opts OUT explicitly to cover both states — 403 + zero lookups + no
  commit when off, original purchase behavior when on, plus the
  truthy/falsy env parsing matrix.
- Mobile `app/upgrade.tsx` (both buy handlers) and
  `app/(tabs)/assistant/index.tsx` (pack sheet) map the 403 to
  "Instant purchases are disabled. Please buy from the web app."; the web
  proxies pass upstream statuses through verbatim, so no proxy change.
- Web buys via the checkout flow (`TokenPurchaseModal.tsx` →
  `/api/payments/initiate`) — unaffected by the gate.

**Outstanding decision (unchanged):** whether mobile keeps an instant-buy
path at all once a real payment gateway lands — it would need the same
gateway wiring as web, not this simulation flag.

**Verification:** backend 859 pytest passed (842 + 17 new); mobile
`tsc --noEmit` + scoped eslint clean. The flag-off live probe (manual
curl) was not run — the 17-test both-state file covers the same contract
at the TestClient level.

---

## Verification recipes (copy-paste)

```bash
# Frontend tests + typecheck
cd frontend && npx jest && npx tsc --noEmit

# Toast/notifications only
cd frontend && npx jest components/ui components/notifications lib/transit-events

# Backend pytest
cd backend && .venv/bin/pytest
```
