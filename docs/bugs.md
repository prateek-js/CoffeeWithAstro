# CoffeeWithAstro — Bug & Issue Ledger

> **Purpose:** a portable, self-contained log of known bugs and issues. Any
> agent (or human) on any computer should be able to pick up an item here and
> fix it without prior session context. Feature work goes to `docs/tasks.md`,
> not here. Full doc map: `docs/README.md`.
>
> **How to use this file:**
> - Pick an item from [Open](#open), follow its Repro / Fix hints / Done-when.
> - When fixed, move the item to [Resolved](#resolved) with the date, commit,
>   and a one-line root cause. Never delete entries.
> - When adding an item, fill every field — the Repro and Done-when sections
>   are mandatory. Include real file paths and line numbers.
>
> Last updated: 2026-12-28 (registered open inherited BUG-023 for stored-theme hydration and resolved BUG-022 plus BUG-024 with actual Chromium verification during TASK-076)

---

## Project facts you'll need (no prior context required)

- **Repo:** `github.com/prateek-js/CoffeeWithAstro` — monorepo:
  - `frontend/` — Next.js 15.5 (App Router), Auth.js v5 (Google OAuth), Prisma → PostgreSQL. Deployed on **Vercel** as project `coffee-with-astro`, production domain `https://coffee-with-astro.vercel.app`. Framework preset **must stay** `"nextjs"` (pinned in `frontend/vercel.json` — see RESOLVED-2026-09-03 for why).
  - `backend/` — FastAPI + Swiss Ephemeris (`kerykeion`) + SQLAlchemy async. Deployed on **Railway** as `https://coffeewithastro-production.up.railway.app`. Healthcheck: `GET /health`.
  - `mobile/` — Expo React Native (`com.coffeewithastro.mobile`), Google sign-in via `expo-auth-session/providers/google`. Config in `mobile/.env` (gitignored).
  - `docs/` — runbooks and this ledger.
- **Auth chain (web):** Google OAuth → Auth.js v5 encrypted-JWE session cookie (`auth()` on every server component + every `/api/*` route) → for FastAPI calls, `frontend/lib/backend-token.ts::getBackendToken` mints a short-lived HS256 JWT signed with `AUTH_SECRET` → `backend/app/auth.py::get_current_user` verifies it against `SECRET_KEY`.
- **CRITICAL INVARIANT:** Vercel `AUTH_SECRET` **must be byte-identical** to Railway `SECRET_KEY`. If they diverge, every FastAPI-backed proxy route 401s while pure-Prisma routes keep working (that's the signature of this bug).
- **Free-tier kundli cap:** 5 (enforced atomically in `frontend/app/api/kundli/route.ts`).
- **Tests:** `cd frontend && npx jest` (272 tests, jest). Backend: `cd backend && .venv/bin/pytest`. Typecheck: `npx tsc --noEmit`.
- **Deploy:** push to `main` → Vercel auto-deploys; Railway auto-deploys from `backend/` (Dockerfile). Manual: `vercel --prod` from `frontend/`.

---

## Open

### BUG-023 — Stored light theme hydrates against the dark SSR default (INHERITED)

**Reported:** 2026-12-28 during TASK-076 independent whole-branch review. **Scope:** disclosed inherited work only; ThemeProvider is not authorized to change in this feature wave.

**Files/root cause:** `frontend/lib/theme-provider.tsx:87-108` uses the default theme for server output but synchronously reads local storage for unauthenticated client initialization; `frontend/components/chrome/ThemeToggle.tsx` renders theme-dependent values immediately. This is not a new local-sky API or scene regression.

**Repro:** in actual Chromium persist Stardust Latte/light, then reload `/` where SSR produces Midnight Roast/dark. React reports a ThemeToggle hydration mismatch: client `aria-checked=false`, Switch to Midnight Roast label/title and translated thumb/sun SVG differ from the SSR checked true/Stardust Latte/moon markup. The exact original stack/attribute diff is preserved in `.superpowers/sdd/TASK076-canonical-ledger/task-7-ux-browser-console.txt`.

**Done when:** an approved provider hydration solution keeps the correct stored theme, label, title, thumb position and icon through SSR and client hydration, with a real browser persisted-light regression and no hydration mismatch. `suppressHydrationWarning`, hiding console output, disabling light-theme testing, or merely accepting mismatched attributes is not a fix.

---

### BUG-001 — Location autocomplete (SOLVED, needs verification on prod)

**Reported:** 2026-09-04 (user: "for creating kundli when we enter location, need location dropdown for user to select the location so might be we need to implement some location fetching api")

**Status:** Implemented locally (see RESOLVED-2026-09-04), needs smoke test after deploy.

**What was built:**
- `frontend/components/kundli/LocationAutocomplete.tsx` — debounced (300 ms) dropdown, ≥2 chars, arrow-key/Enter/Escape navigation, `role="combobox"`/`listbox`/`option` a11y.
- `frontend/app/api/places/route.ts` — `GET /api/places?q=`, session-gated proxy to Nominatim (`suggestPlaces` in `frontend/lib/api.ts`, up to 5 results).
- `frontend/components/kundli/KundliForm.tsx` — picked suggestion pins exact coordinates; submit sends optional `latitude`/`longitude`.
- `frontend/app/api/kundli/route.ts` (POST) and `frontend/app/api/kundli/[id]/route.ts` (PATCH) — accept the client coordinates (validated to lat∈[-90,90], lng∈[-180,180]); server re-geocodes only when no coordinates supplied.
- Free-text entry still works: falls back to the original single-result server geocode.

**Done when:** On `https://coffee-with-astro.vercel.app/dashboard/kundlis/new`, typing ≥2 chars shows a dropdown of places; selecting one creates a kundli whose chart matches the picked city.

---

**Reported:** 2026-09-04 (user: "after i created kundli it was saying sign in to view chart and api's were giving 401 un authorized")

**Symptom:** Kundli create (201) and page loads (200) worked, but every FastAPI-backed call returned 401: `GET /api/chart/[id]`, `GET /api/daily-brew/[id]`, `POST /api/evaluate`, `GET /api/subscription`. Error string came from `frontend/hooks/useChart.ts:47`.

**Root cause:** Railway `SECRET_KEY` ≠ Vercel `AUTH_SECRET`. The frontend's minted HS256 backend token was rejected by FastAPI's `get_current_user` (`backend/app/auth.py:67-75` → "Invalid or expired token"). Signature of this failure: **all FastAPI-backed proxies 401 while pure-Prisma routes (kundli CRUD) work.**

**Fix applied 2026-09-09 (final, verified):**
1. New 32-byte secret rotated in on BOTH sides end-to-end via CLIs: Vercel `AUTH_SECRET` (production/preview/development) and Railway `SECRET_KEY` (FastAPI service) — both redeployed.
2. Additional outage found during verification: the Railway backend service had **no `DATABASE_URL` at all** — fixed by setting the reference variable `DATABASE_URL=${{Postgres.DATABASE_URL}}` on the `CoffeeWithAstro` backend service.
3. End-to-end verification: a freshly minted test JWT against `GET /chart/<random-uuid>` on Railway returned **404 "Kundli not found"** — proving signature verification (secret match) AND database connectivity both work. (A secret mismatch would 401; a DB failure would 500.)

**Remaining user step:** sign out and sign back in on prod once — the old browser session cookie was signed with the previous secret.

**Related trap:** values were originally set interactively (`vercel env add` prompts) so they were unrecoverable from transcripts — this is why both were rotated. To avoid recurrence, document secret values in a password manager, not chat/terminal history.

---

### BUG-004 — Mobile UI redesign: Google AI Studio prototype → mobile (WITHDRAWN — see below)

**Reported:** 2026-09-04 (user: "for mobile and web ui we want to implement the designs from prototype generate via google ai studio so either we clone this project into antigravity or we ask antigravity to generate the figma and we do it here")

**Update 2026-09-07:** the WEB side is done — the reskin (see RESOLVED-2026-09-07, commit `98ff4c9`) shipped the "Midnight Roast"/"Stardust Latte" themes, Lora serif, and celestial background per `frontend/DESIGN_PROPOSAL.md`, implemented against the existing token system. Only the MOBILE redesign remains.

**Two options (user to choose):**
1. **Clone the AI-Studio prototype into Antigravity** (Google's agentic IDE) and port components by hand/reference.
2. **Ask Antigravity to export a Figma design**, then implement tokens/components in `mobile/` (theme layer there — do NOT hardcode colors; mirror the web token roles where they exist in Expo).

**Update 2026-09-09 — WITHDRAWN by user decision:** the mobile redesign is deferred ("for now remove the bug-004"); no design spec was chosen and no mobile work was done. The WEB half had already shipped (RESOLVED-2026-09-07, commit `98ff4c9`). If the mobile redesign comes back, revive this entry as a new task.

---

### BUG-008 — Biometric login flow verified only by code-trace (QUALITY)

**Files:** `mobile/lib/auth.tsx`, `mobile/lib/secure-store.ts` (refresh token in `expo-secure-store`).
**Risk:** Task 45's biometric unlock path was never exercised on a real device (Expo Go deferred — modern Google auth needs a dev build).
**Done when:** dev build (`npx expo run:android`) → sign in → enable biometric → kill app → biometric unlock restores session without Google re-auth.

---

## Resolved

### RESOLVED-2026-12-28 — Long global scrubbed-date stamp caused phone document overflow (BUG-024, INHERITED)

**Reported and original repro preserved:** 2026-12-28 during the scoped TASK-076 re-review. On a pristine 375px page, with no selected place, local article or `/api/sky` requests, actual ArrowRight on the global range changed root scroll/client width from **367/367 to 390/367**. The exact inherited full `As of ... at ... · scrubbed` text and its text Range reached **390.3203125px**. Back to today restored the short live clock and **367/367**. This was independent of the new local selected-place pending target and distinct from BUG-022's anchor occlusion. The opened pre-fix image is `.superpowers/sdd/TASK076-canonical-ledger/bug-024-before-no-place-375.png`.

**Root cause:** the original `frontend/components/home/LiveSky.tsx:57-78` combined `flex items-baseline justify-between gap-3` with a non-wrapping `shrink-0` absolute-date stamp. That minimum-content width cannot fit beside the Grahas title at phone width. The earlier provisional GlassCard attribution was incorrect; the pristine reproduction identifies the global Grahas stamp itself. No GlassCard styles, local target/accepted typography or anchor fixes were reopened.

**Fix (uncommitted; not an independent TASK-076 approval):** the row is `flex min-w-0 flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3`. The stamp has `min-w-0 max-w-full break-words` below `sm` and preserves `font-mono text-xs tabular-nums`, with `sm:shrink-0` restoring the historical desktop row. Text and date/live branches are unchanged: nothing is truncated, removed, hidden, reduced in font size, or masked by root/page overflow CSS. Because the original `/60` light stamp measured **4.37:1**, only its existing semantic foreground opacity was considered; the intermediate `/70` dark measurement was **4.434:1**, so final `text-foreground/80` measures **5.233:1 dark / 8.577:1 light** on the actual alpha-composited CSS surfaces. Hue, family, 12px size and tabular numerals remain unchanged.

**Actual Chromium verification after fix:** both themes used the real visible Live Sky Link keyboard Enter and native range ArrowRight; the hash stayed `#live-sky`, target top was **160.09** versus header bottom **154**, and all visible header targets remained at least **44×44**. Fresh no-place cases had zero sky requests and no local article. Root remained **367/367** when scrubbed in both themes; the full stamp row occupied **45–322px** and the complete text Range **45–311.414px** (266.414px wide), inside the 375px viewport/card. The inspected relocated phone captures show the entire complete stamp `As of 28 Jan 2027 at 15:27 · scrubbed` below the sticky header. Back to today restored the complete short live `As of HH:MM` string, with text Range ending **124.203px** and no absolute-date/scrubbed qualifier.

A real candidate selection then used only valid synthetic responses on the two existing `/api/sky` routes, never a geocoder/provider. Actual same-place ArrowRight requests were **2027-01-28T09:54:50.124Z** dark and **2027-01-28T09:54:58.782Z** light. Each pending card kept its previous 28 Dec 2026 local reading and all seven physical rows beside the distinct exact request-derived UTC target; settlement produced `28 Jan 2027, 15:24:50 GMT+5:30` / `28 Jan 2027, 15:24:58 GMT+5:30`, while the global stamp independently formatted the same request ISO as `As of 28 Jan 2027 at 15:24 · scrubbed`. The instrumented real-component tests also prove object-identical `Date` identity across `buildLiveSky`, LocalCosmicSky and the shared state. Local card bounds were **24–343px**, card text Range **40–326px**, target text bounds **41–326px**, with no target overflow. Physical rows are Sun, Moon, Mercury, Venus, Mars, Jupiter, Saturn only; the explanatory Rahu/Ketu orbital-node note is retained rather than treated as a physical row. Eight global Graha rows, including Rahu and Ketu, remain.

At widths **640/767/768/1280**, computed root scroll/client widths are **632/632, 759/759, 760/760, 1272/1272**, and computed row direction is the original `row`; full text Range right edges are **567, 694, 695, 1187px** respectively. At 375 it is `column`. Computed local card and text Range bounds remain within these viewports. No formatters, astronomy data, request DTOs, visibility gates or fallback behavior changed. Back to today's real Today stop was verified before the intermediate-width scrub.

**Automated and integrity evidence:** corrected initial layout RED was **1 failed / 14 passed** against the old non-stacking row (`bug-024-red.txt`); the permitted opacity follow-up also had a dedicated RED (`bug-024-contrast-red.txt`). Final focused LiveSky/local/hook/home verification is **5 suites, 61/61 tests** in 1.803s. Complete `npm --prefix frontend test -- --runInBand` is **171 suites, 1861/1861 tests, 0 snapshots** in 23.025s (`bug-024-full-frontend.txt`), with no surviving React `act` warning. `tsc --noEmit --incremental false -p frontend/tsconfig.json` exits 0. A callback-closure narrowing error and an incorrect initial-clock assumption in the new controlled fixture were corrected test-only; its return-to-today response now settles under `act` and is tied to the exact current shared Date rather than the initial fake clock. All nine scoped pre-check categories passed; `git diff --check` passed and the index was empty. No backend/PostgreSQL rerun was needed for these CSS-only production edits. The deprecated interactive `next lint` setup remains unrelated and no lint pass is claimed.

**Opened evidence and retained boundaries:** all six final images were opened: `.superpowers/sdd/TASK076-canonical-ledger/bug-024-after-no-place-{dark,light}-375.png`, `bug-024-after-selected-pending-{dark,light}-375.png`, and `bug-024-after-selected-{dark,light}-1280.png`. The final screenshot pass rechecked real anchor/hash state and zero no-place sky requests. The runnable MCP probe is `bug024_verify_current.js` in that ignored ledger. The full matrix returned **five copied instances of the existing ThemeToggle hydration error and two existing `THREE.Clock` deprecation warnings**, not a clean-console claim; `bug-024-browser-console.txt` is a latest-navigation extract of that same DOM mismatch. **BUG-023 remains Open**, normal WebGL/device/provider latency was not newly qualified, and TASK-076 Step 7's local review completion now has independent confirmation; production trusted-proxy acceptance remains open. No copy UI was activated and no provider, production database, deployment, commit, staging, push or migration action occurred.

---



### RESOLVED-2026-12-28 — Landing anchor targets sat beneath the mobile sticky header (BUG-022)

**Reported:** 2026-12-28 by independent TASK-076 review; the target-offset omission predates the local sky branch.

**Root cause:** `frontend/app/page.tsx:25` has a sticky two-row mobile header, while the targets for its existing same-page links had no responsive scroll margin. Direct article `scrollIntoView()` in earlier table captures can also put an individual card under the sticky header; that capture behavior is separate from this real-Link defect.

**Original repro:** actual 375px click on the visible **Live Sky** link yielded section top approximately **0.09**, sticky header bottom **154** and section heading y **97.09–169.09**, partially obscuring it. At 1280 the same link worked, with header bottom **77** and heading top **112.84**.

**Fix (uncommitted final TASK-076 review-fix wave):** the existing `#daily-brew`, `#live-sky` and `#philosophy` targets in `frontend/app/page.tsx` now use `scroll-mt-40 md:scroll-mt-24`. A page-scoped wrapper selector, `[&>#get-started]:scroll-mt-40 md:[&>#get-started]:scroll-mt-24`, supplies the same offset to the existing GetStartedBand section without changing that separately owned component. IDs, links, keyboard/click navigation, labels, controls and the mobile nav's intentional horizontal scrolling are unchanged; no global scroll padding or overflow suppression was added.

**Actual Chromium verification after fix:** all four actual mobile link destinations have **160px** scroll margin, target top approximately **160**, header bottom **154**, and visible headings with clearance **31.09 Daily Brew / 103.09 Live Sky / 95.09 Philosophy / 110.84 Get started**. All four desktop destinations have **96px** scroll margin, target top **96.09/95.84/95.84/107.09**, header bottom **77**, and visible headings with clearance **52.09/131.84/115.84/151.09**. The last desktop target is constrained by the page's lower scroll range but remains visible. Live Sky was activated with actual keyboard Enter; other links were clicked. A repeat hash-asserted capture pass returned exactly `#daily-brew`, `#live-sky`, `#philosophy`, `#get-started` for all mobile anchors. Root scroll/client is **375: 367/367**, **767: 759/759**, **768: 760/760**, **1280: 1272/1272**; every visible header target remains at least **44×44**, and the mobile nav computes `overflow-x:auto`.

**Opened screenshots:** `.superpowers/sdd/TASK076-canonical-ledger/task-7-final-anchor-daily-brew-375.png`, `task-7-final-anchor-live-sky-375.png`, `task-7-final-anchor-philosophy-375.png`, and `task-7-final-anchor-get-started-375.png` were actually inspected and show the real destination headings below the sticky header. The first screenshot-only pass lost the Get Started hash due to a dev-server reload; that partial URL result was discarded, not counted as navigation proof, and superseded by the hash-asserted pass above.

**Done when met:** every original landing header destination is visibly reachable at 375 and 1280 without clipped headings or altered IDs, with actual keyboard/pointer navigation, stable root/target dimensions and inspected narrow captures. Production navigation was not contacted, and this does not independently approve TASK-076.

### RESOLVED-2026-12-28 — Landing header overflowed on phone and the `md` breakpoint (BUG-021)

**Reported:** 2026-12-28, during TASK-076's actual Chromium 159 verification. The local-sky integration had changed only explanatory home copy, not the landing-header sizing.

**Root cause and original evidence:** the full 161.86px `whitespace-nowrap` wordmark, `shrink-0` brand/control groups, and non-wrapping primary actions exceeded the available minimum-content width. At 375px the baseline root was **503/367** and Sign In ended at **502.87**; at 768px the desktop nav also activated, producing root **894/760** and Sign In at **893.90**. Wordmark display was `block` and white-space `nowrap` in both cases. The inspected baseline images are `.superpowers/sdd/TASK076-canonical-ledger/task-7-header-before-375-dark.png` and `task-7-header-before-768-dark.png`.

**Fix applied (uncommitted, TASK-076 review scope):** `frontend/app/page.tsx` gives the brand Link `aria-label="CoffeeWithAstro"` and changes only the wordmark to `hidden lg:inline`. The accessible compact icon therefore serves small and `md` widths while full branding restores at `lg`. No navigation/action was removed or hidden to mask root overflow; the existing mobile anchor row and its intentional internal horizontal scrolling are unchanged.

**Verification:** the focused new assertion initially failed while all seven prior `page.test.tsx` cases passed; after the fix, focused **8/8** passed. Full frontend Jest is **170/170 suites, 1849/1849 tests**, TypeScript `--noEmit --incremental false` exits 0, and header pre-check is clean. TypeScript initially rejected four unsupported Testing Library `exact` role options in the new test; removing those test-only options preserved exact string-name behavior and passed cleanly. Backend was deliberately not rerun for this header-only change (the separate TASK-076 result remains 1605 passed + eight opt-in skips).

**Real Chromium DOM measurements after fix:** root scroll/client and Sign In right at each width are **375: 367/367, 343**; **767: 759/759, 719**; **768: 760/760, 722.04**; **1024: 1016/1016, 976**; **1280: 1272/1272, 1232**. The phone wordmark computes to `display:none` with a named 36px brand; at 1024 and 1280 it computes to `block` and is 161.86px wide. Contact/theme/Sign In remain within the viewport; the mobile nav retains `overflow-x:auto` and **380/319** internal scroll/client width at 375. Inspected after images are `.superpowers/sdd/TASK076-canonical-ledger/task-7-header-after-375-dark.png`, `task-7-header-after-375-light.png`, `task-7-header-after-1280-dark.png`, and `task-7-header-after-1280-light.png`.

**Resolved-scope UX annotation (2026-12-28):** the subsequent TASK-076 review-fix round preserved the compact brand and every CTA/nav target while enlarging their hit areas to at least 44px. Final actual root/client and Sign-In-right measurements are **375: 367/367, 343**; **767: 759/759, 719**; **768: 760/760, 732.04**; **1280: 1272/1272, 1232**. Visible measured target widths/heights include compact brand **44×44**, Contact Us **90.70×44**, theme switch **64×44**, Sign In **78.30×44**, mobile links **46.05–90.70×44**, and desktop links **53.73–201.90×44**. The full wordmark restores at desktop with computed weight **600**, 20/28px Lora serif; the visible compact brand glyph is unchanged. This additional audit does not reopen BUG-021.

Keyboard focus rings select the actual nonzero-alpha outer 2px primary ring, not the transparent/inset shadow tail: measured contrast is **6.08:1 dark** and **5.60:1 light**; the switch outer ring shares its measured **5.69:1/6.03:1** primary boundary. Opaque header/switch surfaces have `backdrop-filter:none`. Stable computed dark/light text ratios are wordmark **17.02/15.14**, nav **10.98/8.18**, Sign In **5.69/6.03**, helper **8.48/5.98**, local timezone **7.30/5.14**, and table name/value **15.92/16.30 / 11.70/10.22**. Computed body/helper text is 12–14px; hero headings are 36/41.4px at 375 and 72/82.8px at 1280. Screenshots `task-7-ux-{cosmic-dark,latte-light}-{375,1280}.png`, `task-7-ux-table-{cosmic-dark,latte-light}-{375,1280}.png`, `task-7-ux-table-{cosmic-dark,latte-light}-375-viewport.png`, and the copy/motion images in `.superpowers/sdd/TASK076-canonical-ledger/` were actually inspected. Contrast uses alpha-composited CSS/base surfaces, not per-pixel sampling of the fixed decorative canvas.

**Residual boundaries:** normal R3F/WebGL was not re-qualified by this header fix, and TASK-076's production trusted-proxy verification remains open. No backend production behavior, dependency, other page, global theme rule, commit/staging, push or deploy was involved.

---


### RESOLVED-2026-10-09 — Planetary Positions card grid was bulky and repetitive (BUG-015)
**Reported:** 2026-10-08 (user: "planetary position cards which we show at the bottom takes lot of real estate and looks repitative, some good way to design and show it")
**Decision (user, 2026-10-09):** a single card with the nine classical grahas and a collapsed outer-planets row, plus a toggle between that and the existing card grid. (Interpreted as compact card vs. the original cards; a compact-table-vs-cards reading was not chosen.)
**Fix (commit `915fea6`):** `frontend/components/chart/PlanetTable.tsx` now defaults to one `GlassCard` table (Planet / Sign / Degree / Nakshatra + pada / Status): Ascendant first, then Sun-Ketu, with Uranus/Neptune/Pluto behind an "Outer planets (...)" toggle row (`aria-expanded`, hidden when the chart has none). The Retrograde, Combust, AK/AmK and dignity badges are shared between both layouts. A "Compact | Cards" `Tabs` switch next to the heading restores the original 13-card grid unchanged; the choice is component state only (not persisted). Tests: six new cases in `PlanetTable.test.tsx`; the four existing ones pass unchanged.
**Not done / caveats:** mobile untouched (its ephemeris list in `chart.tsx` is already compact); the toggle choice is not remembered across page loads; not verified in a browser.

### RESOLVED-2026-10-09 — Divisional chart tab: smaller chart and Expand button floating over the chart (BUG-014)
**Reported:** 2026-10-08 (user: "divisional charts are not like main chart in size and expand button there comes inside chart. look and feel should be same like north indian chart")
**Root cause:** the Divisional branch of `ChartTabs.tsx` had no toolbar row: the Expand button was `absolute top-4 right-4` over the chart, and the chart container lacked the `shrink-0` that the North/South container has.
**Fix (commit `b6cef36`):** the Divisional card now has the same `flex w-full flex-wrap items-center justify-between gap-3 pb-4` header row as North/South, with the varga name on the left (where the Lagna selector sits on the other tab) and the Expand button on the right; the chart container is `w-full max-w-[540px] shrink-0 aspect-square` (with `data-testid="divisional-chart-frame"`). `expand-divisional-chart-button` and the modal are unchanged. Tests in `ChartTabs.test.tsx` ("ChartTabs divisional layout"): toolbar placement and size parity fail on the old code; the modal-opens case passes on both.
**Not verified:** the visual match in a browser (sign-in needs Google OAuth). The shrink-0 fix is the likely cause of the smaller chart, inferred from the class difference, not measured.

**Follow-up (2026-10-09, measured in a real browser):** the size half of BUG-014 was NOT the missing `shrink-0` — both tabs' containers were class-identical, yet the divisional SVG measured 300×300 vs the North chart's 441×441 at 1440px (dev-fixture page + Playwright, decrypted AES-GCM fixture payload). Two real causes, both fixed:
1. GlassCard's inner `relative z-10` wrapper is a flex item under the card's `items-center`, so it shrink-wraps to its content; the North tab only looked right because its Lagna selector is wider than the SVG's intrinsic 300px. Fix: `contentClassName="w-full"` on both chart GlassCards.
2. `lg:grid-cols-[1.35fr_1fr]` tracks clamp to min-content, letting the narrow toolbar collapse the chart column. Fix: `lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]` on both grids.
After the fix both tabs measure identically: SVG 540×540, card 706×586 at 1440px (the North chart grew too — it was silently undersized as well). The expand modal already had `w-full`; mobile is unaffected (RN `width:"100%"` doesn't shrink-wrap; divisional uses the same `chartBox` as the main chart). Regression guard added to the size-parity test in `ChartTabs.test.tsx` (content wrapper + minmax tracks; the class-list-only version passed on the broken code).

### RESOLVED-2026-10-09 — Transit tab showed "Chandrashtama" for the 8th house of the active lens, not the 8th from the natal Moon (BUG-019)
**Reported:** 2026-10-08 (found in code review of the TASK-042 dual-lens merge; not user-reported).
**Root cause:** Chandrashtama is the Moon in the 8th from the NATAL MOON, but four Transit-tab surfaces keyed it off the lens-relative house: chart shading and the `H8 ⚠️` label (`houseNum === 8` in the north/south/circular charts), the legend (`"8th house"` in the Lagna lens), the ingress table (`calculateMoonIngressSchedule` was anchored to the lens sign, so its `isChandrashtama`/`gocharQuality` came from the 8th from Lagna), and the "Classical Vedic Transit Interpretation" panel (looked up `MOON_GOCHAR_RULES[house]` with a house counted from the Ascendant). The bug text listed only the first two; the last two were found while writing tests.
**Fix (commit `b13ff73`):** `chandrashtamaHouseFor(viewMode, moon)` in `transit/geometry.ts` (web and mobile) returns 8 in the Moon lens and, in the Lagna lens, the Moon's own Lagna house only while the Moon is 8th from the natal Moon (else null); it is passed to the charts as `chandrashtamaHouse`. The legend entry appears only when a house is marked. The ingress schedule is always anchored to the natal Moon (lens house shown per row, plus "· N from Moon" in the Lagna lens). The interpretation panel maps the inspected house to its house from the natal Moon before choosing the gochar rule and shows both numbers in the Lagna lens; mobile's house inspector got the same mapping. Tests: `transit/geometry.test.ts`, four new cases in `TransitChart.test.tsx` (fixture has the sky Moon 8th from Lagna but 3rd from the natal Moon), `mobile/.../ChandrashtamaNative.test.tsx` and an inspector case in `TransitChartNative.test.tsx`; the new web/mobile cases fail on the old code.
**Not changed:** the green "Shubha" house shading still applies the Moon's favourable-house set in both lenses (the ledger's documented TASK-042 assumption); the mobile app has no ingress table. Not verified in a browser or on a device.

### RESOLVED-2026-10-09 — Client transit engine put Mars, Mercury, Venus, Jupiter and Saturn tens of degrees off and never reported retrograde (BUG-020)
**Reported:** 2026-10-09 (found while verifying BUG-018; engine minus Swiss Ephemeris reached ~37 deg for Mars, ~42 deg Mercury, ~86 deg Venus, 5-11 deg Jupiter/Saturn).
**Root cause:** `calculateTransitingPlanets` modelled the five planets with a mean longitude plus one sine term (Mercury and Venus as the Sun plus a sine), and hardcoded `isRetrograde` false with constant speeds.
**Fix (commit `a5e184b`):** `frontend/lib/moon-transit-engine.ts` now uses JPL's approximate Keplerian elements (Standish, Table 1, valid 1800-2050 AD): solve Kepler's equation, rotate to the ecliptic, subtract Earth's heliocentric position, add general precession, subtract the existing Lahiri ayanamsha. Speed and `isRetrograde` come from a central difference of the longitude over +/-1 day. Sun, Moon and node code unchanged. The mobile copy `mobile/lib/moon-transit-engine.ts` was re-synced (header line kept). No new dependency.
**Result:** max error vs Swiss Ephemeris over 311 dates (2018-2035): Mars 0.024, Mercury 0.021, Venus 0.025, Jupiter 0.087, Saturn 0.081 deg; retrograde flags matched wherever |speed| > 0.05 deg/day. Regression tests (9 fixture dates generated from the backend, tolerance 0.3 deg, a retrograde case per planet): `frontend/lib/moon-transit-engine.test.ts` and `mobile/lib/__tests__/moon-transit-engine.test.ts`; 9 of its 11 tests fail on the old engine.
**Residual / not changed:** the Moon is still up to ~0.16 deg off; Rahu/Ketu use the mean node and differ from Swiss Ephemeris by ~1-2 deg; accuracy is only guaranteed for 1800-2050. The dashboard radar (BUG-018) used to fall back to sign + lord until the snapshot arrived; that fallback was removed in commit `b9bf9e4` now that the engine is accurate.

### RESOLVED-2026-10-09 — Dashboard radar was hardcoded and there were no personalised transit alerts (BUG-018)
**Reported:** 2026-10-08 (user: "cosmic alerts should be shown for selected or default birth chart as well based on transits happening in a short way like moon transited to taurus in 2nd house...")
**Root cause:** `app/dashboard/page.tsx` rendered four literal tiles ("Sun in Leo", "Moon in Taurus", "Jupiter in Taurus", "Saturn in Aquarius") regardless of the sky, and nothing surfaced per-chart transits on the dashboard.
**Fix (commit `506e493`):** new client component `frontend/components/dashboard/CosmicSky.tsx` replaces the static card (same place, bottom of the dashboard). Radar tiles show the real current sign, degree, nakshatra, dignity and retrograde of the Sun/Moon/Jupiter/Saturn from the client engine at first paint, snapping to the backend Swiss Ephemeris snapshot for the active kundli when it arrives (initially, in `506e493`, tiles showed only sign + lord until the snapshot arrived because the engine was inaccurate; commit `b9bf9e4` removed that fallback and its `exact` flag after BUG-020 fixed the engine; before the snapshot the Moon can be up to ~0.16 deg off and the header pill reads "Approximate"). A "Your cosmic alerts" block lists up to five lines from the existing `GET /api/transit-snapshot/[id]` (no new endpoint): Moon sign + house from Lagna and from the natal Moon, Chandrashtama (8th from the natal Moon only), next Moon ingress with countdown (flags Chandrashtama start), Jupiter and Saturn gochara (favourable / blocked by Vedha / retrograde / Sade Sati phase). Pure logic in `frontend/lib/cosmic-alerts.ts`. The alerts block is gated on the `transit_chart` feature being available, so a Premium setting does not leak analysis to free users. Tests: `lib/cosmic-alerts.test.ts`, `components/dashboard/CosmicSky.test.tsx`.
**Mobile port done (2026-10-09, commit `dd33945`):** alert logic extracted to `frontend/lib/cosmic-alerts-core.ts` (byte-identical copy `mobile/lib/cosmic-alerts-core.ts`); new self-fetching `CosmicAlertsCardNative` on the Kundlis list screen (`app/(tabs)/kundlis/index.tsx`, between MoonCycleCardNative and the chrome row) shows the same ≤5 alert lines for the MOST RECENT kundli (mobile has no active-chart cookie), labelled with its name + "Open Transit →" link, gated on `transit_chart` (hidden/pending render nothing; locked/disabled keep the card, per FeatureEntryNative convention), "unavailable" line on snapshot failure, nothing when no kundlis. 7 tests in `components/dashboard/__tests__/CosmicAlertsCardNative.test.tsx`. Deviations: radar tiles web-only (need unported `lib/planet-status.ts`); an earlier draft hit an infinite render loop under the jest focus mock by setting state synchronously in the focus callback — final code sets `now` in a mount effect and only updates state after awaits (real-device focus events are not render-phase, so this was test-contract, not a production bug).
**Not done / caveats:** the web card was left at the bottom of the dashboard rather than moved under the hero; positions are computed once on page load (no live refresh); not verified in a browser or on a device.

### RESOLVED-2026-10-09 — Bhava inspector "Received" drishti arrows pointed outward from the selected house (BUG-013)
**Reported:** 2026-10-08 (user: "...when we click on drishti received the arrow doesnt change to receiving end. it still points from that planet to the houses it is throwing, instead receiving it should point to its own house from different houses")
**Root cause:** the aspect list/highlighted houses flipped with the Cast/Received toggle, but `NorthIndianChart` / `SouthIndianChart` always called `renderAspectArrow(selectedHouse, otherHouse, ...)`, so the tail was always the selected house. Mobile had the same defect: its inspector only shows aspects falling on a house, yet it drew selected house -> aspecting house.
**Fix (commit `79f6714`):** web charts take an `aspectDirection` prop (`"outgoing"` default / `"incoming"`), passed from `ChartTabs`' `aspectMode` at all four chart call sites (incl. the expanded modal); incoming draws aspecting house -> selected house. Mobile `NorthIndianChartNative` / `SouthIndianChartNative` now always draw aspecting house -> selected house (no toggle exists there). Arrow test ids are `*-aspect-arrow-<tail>-<head>`, so received arrows read e.g. `north-aspect-arrow-3-7`. Tests: both web chart tests, `ChartTabs.test.tsx` (toggle flips direction), new `mobile/components/chart/__tests__/AspectArrowsNative.test.tsx`. Not verified in a browser or on a device.

### RESOLVED-2026-10-09 — Daily Brew tab landed on a launchpad and per-kundli pages highlighted "Saved Charts" (BUG-016)
**Reported:** 2026-10-08 (user: "when we click on daily brew it goes to saved charts and the /panchang api throws error")
**Root cause (nav):** the "Daily Brew" tab linked to `/dashboard?stay=1` (the home/launchpad page, not Daily Brew), and `DashboardNav`'s active matcher used `pathname.startsWith("/dashboard/kundlis")`, so `/dashboard/kundlis/[id]/daily-brew` highlighted "Saved Charts".
**Fix (commit `90413e5`):** new server route `frontend/app/dashboard/daily-brew/page.tsx` redirects to the active (else latest) kundli's Daily Brew page (no kundli -> `/dashboard?stay=1` onboarding); the tab links to it (`DAILY_BREW_HREF`) while its stored/validated href stays `/dashboard`. `resolveActiveTabHref` in `frontend/lib/dashboard-tabs.ts` maps per-kundli tool pages explicitly (daily-brew -> Daily Brew; chart/coffee-reader/synastry/run-rules -> Birth Chart; list/new/detail/edit stay Saved Charts). `DailyBrewView` now renders the brew when only the panchang fetch fails, with an inline panchang error. Tests: `dashboard-tabs.test.ts`, `DashboardNav.test.tsx`, `DailyBrewView.test.tsx`. Nav changes not verified in a browser.
**`/panchang` 500 - actual root cause (found 2026-10-09 from Railway logs, fixed in commit `6751d21`):** the reported "null coordinates -> 422" cause was wrong (unreachable: `generate_chart` geocodes first). The real failure was `sqlalchemy.exc.MissingGreenlet` at `kundli.latitude` (`daily_brew.py:101`). TASK-042 bumped `CALC_VERSION` 4 -> 5, making every existing `chart_cache` row stale; `generate_chart` then tried to INSERT a new row for the same `(kundliId, houseSystem, cacheDate)` unique key, hit `UniqueViolationError` on every request (stale rows were never replaced), and its `except` did a full `db.rollback()`, which expired the caller's `kundli` object so the next attribute read tried async IO outside a greenlet. `/daily-brew/{id}` survived only because it re-fetches the kundli afterwards. Fix: stale rows are updated in place, and the cache write runs in a SAVEPOINT (`begin_nested`) so a failed write no longer rolls back the session. Tests in `backend/tests/test_chart_service.py` (`test_stale_cache_row_is_refreshed_in_place`, `test_cache_write_failure_does_not_roll_back_the_session`); `FakeDB` in `tests/conftest.py` gained `begin_nested`/`write_error`. Side effect fixed: `/chart` recomputed stale charts on every request because the refresh never persisted. Not verified against the live DB (the stale-row cause is inferred from the repeated unique violations; INFO logs were not visible).

### RESOLVED-2026-10-09 — Repeated "Buy tokens" on token-funded pages; no inline insufficient-tokens message (BUG-017)
**Reported:** 2026-10-08 (user: "for coffee reader as well it moves to saved charts tab as highlighted and there it shows buy tokens, repitative way of showing buy tokens...")
**Root cause:** `CoffeeReaderView` and `DreamInterpreter` each rendered an always-visible "Buy tokens" link duplicating the header credits pill, and all three token-funded views (Coffee Reader, Dream, Predictions) force-opened `TokenPurchaseModal` on a 402 `quota_exhausted`. The "highlights Saved Charts" part was the BUG-016 matcher.
**Fix (commit `90413e5`):** removed the per-page link; on 402 these views show a shared inline `InsufficientTokensNotice` ("You don't have enough tokens for this request." + a "Get more tokens" link that opens the modal); the notice clears on the next submit. `QuotaCounter` and the header pill are unchanged. Test: `CoffeeReaderView.test.tsx`. Dream and Predictions share the component but have no dedicated tests.

### RESOLVED-2026-09-09 — DB-backed single-use refresh-token rotation (BUG-005)
**Reported:** pre-production hardening residual (stateless 30-day refresh JWTs; no revocation, best-effort rotation).
**Risk closed:** refresh tokens were stateless — a replayed old token stayed valid until natural 30-day expiry, and rotation was not atomic.
**Fix (commit `37df499`):** a `refresh_tokens` table now registers each minted refresh token's `jti`. `POST /api/auth/mobile-refresh` revokes the presented token's row first (row-level atomic single-use rotation: consumed token → 401 with **no side effects**, replay of an already-consumed token also 401s) and prunes expired rows. Migration `0004` adds the table; replay test cases added to `frontend/app/api/auth/mobile-refresh/route.test.ts`.
**Result:** rotation is atomic and revocable; the 30-day JWT expiry remains as an outer bound only.

### RESOLVED-2026-09-09 — Shared DB-backed admin lockout (BUG-006)
**Reported:** pre-production hardening residual (per-process in-memory `failureStore = new Map()`; Vercel serverless instances reset the counter independently, so effective lockout was far weaker than 5 fails / 15 min).
**Fix (commit `37df499`):** an `admin_login_failures` Postgres table replaces the in-memory Map — the 5-fails/15-min counter is now shared across all Vercel instances. `frontend/lib/admin-auth.ts` reads/writes via Prisma; `docs/admin-runbook.md` updated to describe the DB-backed counter. Same migration `0004`; tests in `frontend/lib/admin-auth.test.ts` + `frontend/app/api/admin/login/route.test.ts`.
**Result:** lockout strength no longer depends on instance count; in-process Map removed.

### RESOLVED-2026-09-09 — Birth-time convention switched from LMT to civil time (BUG-012)
**Reported:** 2026-09-09 (follow-up from BUG-009 fix; user decision: "use IST civil time instead of LMT")
**Context:** after the BUG-009 fix, charts assumed the entered birth time was **Local Mean Time** (`UT = LMT − longitude/15`) — the classical purist convention. But users paste times straight off birth certificates, which record **civil (clock) time** in the local political timezone (IST for India). LMT and IST differ by up to ~30 minutes for Indian longitudes — a different chart.
**Decision:** owner picked civil time. `chart_service.py` now resolves the IANA timezone from the birth coordinates via `timezonefinder` + `zoneinfo` (`_civil_to_utc`), which carries the full historical offset record: pre-1955 Indian births correctly resolve to Calcutta Time (+5:53:28), not modern IST (+5:30), and DST-observing countries get the right seasonal offset. LMT remains only as a fallback when the timezone lookup misses (coordinates in international waters etc.). `CALC_VERSION = 3` invalidates all v2 (LMT) cached charts; the response schema now exposes `birth_timezone` so the interpretation is visible to callers.
**Verification:** Nehru 1889-11-14 23:36 civil, Allahabad → 18:14:50 UT (Calcutta Time) → Sun Scorpio 0.29°, Moon Cancer 18.20°, Ascendant Leo 1.55°. 519 backend tests pass.

### RESOLVED-2026-09-09 — Charts computed with wrong timezone: birth time treated as UTC, not LMT (BUG-009)
**Reported:** 2026-09-09 (user: "the kundli chart generated is not correct and divisional charts are not as per vedic astrology")
**Symptom:** Every chart's Ascendant and house placements were shifted (Nehru test kundli showed Libra rising instead of Leo). All planetary signs off by roughly the longitude/timezone difference.
**Root cause:** `backend/app/services/chart_service.py` passed the naive birth datetime straight to `get_julian_day()` as if it were UTC. Birth times are entered in **Local Mean Time** (the classical astrology convention — no political timezone offsets), so UT = LMT − longitude/15. Delhi (77.2°E) births were computed ~5h9m late, shifting the Ascendant by ~2–3 signs.
**Fix:** added `_lmt_to_utc(birth_dt, longitude)` in `chart_service.py`; `generate_chart` now converts before `get_julian_day` and uses the converted `birth_dt_utc` as the Vimshottari dasha seed. Every existing cached chart was computed with the old (wrong) math, so `CALC_VERSION = 2` is stamped into new chart payloads and `generate_chart` + both routers (`GET /chart/{id}`, `GET /divisional/{id}/{name}`) treat cached payloads without `calc_version == 2` as stale and recompute. *(Superseded by BUG-012: the convention is now civil time via IANA timezone lookup, CALC_VERSION 3.)*
**Verification:** Jawaharlal Nehru (1889-11-14 23:30, Allahabad) → Ascendant Leo 0.18°, Sun Scorpio 0.29°, Moon Cancer 18.15° — matches published Vedic sources. 519 backend tests pass.

### RESOLVED-2026-09-09 — Divisional (varga) charts used a generic formula, not classical Parashari rules (BUG-010)
**Reported:** 2026-09-09 (same report as BUG-009)
**Symptom:** D9 Navamsa and every other varga chart disagreed with classical software (Drik Panchang, Jagannatha Hora).
**Root cause:** `backend/app/astro/vedic.py::compute_divisional_charts` mapped every varga with one generic formula `(sign × divisor + floor(deg/(30/divisor))) % 12`. Only D9 matches a classical rule (Parashari); D2, D30, D40, D45 etc. have completely different mappings (Hora Leo/Cancer split, unequal Trimsamsa bounds, movable/fixed/dual starting signs).
**Fix:** replaced the generic formula with 15 classical rule functions in a `_VARGA_RULES` table (D2 Hora odd/even Leo/Cancer; D3 decans +0/+4/+8; D4 +part×3; D7 odd sign+part / even sign+6+part; D10 odd sign+part / even sign+8+part; D12 sign+part; D16 & D45 movable/fixed/dual starts [0,4,8]; D20 starts [0,8,4]; D24 odd from Leo / even from Cancer; D30 unequal Trimsamsa 5/10/18/25/30 (odd) and 5/12/20/25/30 (even) with lord→sign mapping; D40 odd from Aries / even from Libra; D60 sign+part). Hand-computed reference values for Sun/Moon/Neptune locked in `backend/tests/test_vedic.py::TestClassicalVargaReferenceValues` (15 charts × 3 planets). 519 backend tests pass.
**UI:** divisional viewer added — web `frontend/components/chart/ChartTabs.tsx` (new "Divisional" tab, 15-varga picker, `divisionalChartPlanets` helper in `frontend/types/chart.ts`) and mobile `mobile/app/(tabs)/kundlis/[id]/chart.tsx` ("Var" tab, same picker rendered as wrapped chips).

### RESOLVED-2026-09-09 — Stale chart cache after kundli edits (BUG-011)
**Reported:** 2026-09-09 (found while fixing BUG-009)
**Symptom:** After editing a kundli's birth date/time/place, `GET /api/chart/[id]` kept serving the chart computed from the OLD birth data (Prisma `chart_cache` is keyed by kundli id + house system + date only).
**Root cause:** the Next.js PATCH proxy (`frontend/app/api/kundli/[id]/route.ts`) updated Prisma directly without clearing `chart_cache` rows.
**Fix:** PATCH route now deletes all `chartCache` rows for the kundli whenever the update touches birth data (`dateOfBirth`, `timeOfBirth`, `placeOfBirth`, `latitude`, `longitude`). Combined with `CALC_VERSION` (BUG-009) this covers both stale-into-old-math and stale-into-old-birth-data.

### RESOLVED-2026-09-09 — Mobile: divisional chart viewer shipped
`mobile/types/chart.ts` gained `DIVISIONAL_CHART_NAMES` + `divisionalChartPlanets` (mirroring the web copy), and `mobile/app/(tabs)/kundlis/[id]/chart.tsx` gained a "Var" tab with the 15-varga chip picker rendering `NorthIndianChartNative` from `chart.divisional_charts[selected]`. Mobile `tsc --noEmit` clean. Also fixed a pre-existing typed-routes error in `mobile/app/(tabs)/kundlis/[id]/index.tsx` (route strings typed as `Href` instead of `string`).

### RESOLVED-2026-09-03 — Vercel 404 despite successful deploys
**Root cause:** Vercel project Framework Preset was "Other" → `next build` ran but zero routes were packaged (`"output": []` in deployment JSON).
**Fix:** pin `"framework": "nextjs"` in `frontend/vercel.json` (commit `7525b23`). Never change the preset to "Other".

### RESOLVED-2026-09-03 — MIDDLEWARE_INVOCATION_FAILED on all dashboard routes
**Root cause chain:** Next 15.5 edge middleware bundle rejected by Vercel's Edge validator (internal `node:*` externals) → attempted Node-runtime middleware → Vercel's builder shipped it as raw ESM, runtime parsed as CJS → `SyntaxError: Cannot use import statement outside a module`.
**Fix:** removed `frontend/middleware.ts` entirely (commit `ccebc36`) after auditing that every guarded page self-guards via `auth()` + `redirect("/signin")`, and the admin panel enforces session+role+password in its layout. **Do not re-add middleware without re-testing on Vercel.** Guards are intentionally redundant (defense in depth).

### RESOLVED-2026-09-04 — Location autocomplete implemented (BUG-001)
**Commits:** see "fix: location autocomplete" in git log (2026-09-04). 268 frontend tests pass, `tsc` clean, `next build` clean.

### RESOLVED-2026-09-07 — POST /chart ownership check verified implemented (BUG-003)
**Root cause was never present on main at verification time:** the fix had already landed in commit `8a22289` (2026-09-03, "Harden POST /chart with kundli ownership check (BOLA residual)") but the ledger entry was never moved to Resolved. Verified complete 2026-09-07:
- `POST /chart` (`backend/app/routers/chart.py`) now applies the same 404-before-403 ownership gate as GET (Task 38 convention) — nonexistent kundli → 404, foreign-owned → 403.
- Regression tests exist and pass: `backend/tests/test_chart_ownership.py` (11 tests, including POST non-owner → 403, POST nonexistent → 404, POST owner → 200 reaches `generate_chart`, admin-no-exception). Related: `POST /evaluate` got the same gate in commit `341ab43` (2026-09-04).
- Stale docstrings corrected in the same commit: `frontend/app/api/chart/[id]/route.ts`, `mobile/lib/api.ts`, `mobile/app/(tabs)/kundlis/[id]/chart.tsx`.

### RESOLVED-2026-09-07 — UI reskin shipped (partial closure of BUG-004, web side)
Commit `98ff4c9` (2026-09-07) implemented `frontend/DESIGN_PROPOSAL.md`: "Midnight Roast" (dark) and "Stardust Latte" (light) themes (labels changed from Roasted Mocha / Starlight Light; theme **keys** unchanged, so stored preferences still work), Lora serif headings (`--font-serif` in `app/globals.css` `@theme inline`), CSS/SVG animated celestial background (`AnimatedCelestialBackground.tsx`), `Card` rounded-xl, Button hover lift, new `Input` primitive. BUG-004 remains OPEN for the mobile redesign path only.

### RESOLVED-2026-09-09 — Railway SECRET_KEY rotation + DATABASE_URL reconnect (BUG-002)
Secret rotation done via CLIs end-to-end (no interactive prompts, no secrets in history): new 32-byte secret set as Vercel `AUTH_SECRET` (all 3 environments, `vercel env add` + production redeploy) and Railway `SECRET_KEY` (`railway variables --service CoffeeWithAstro --set`, Railway auto-redeployed). During verification a second outage surfaced: the backend service had **no `DATABASE_URL`** — reconnected with the reference variable `DATABASE_URL=${{Postgres.DATABASE_URL}}`. Verification: minted test JWT → `GET /chart/<uuid>` on Railway returned 404 "Kundli not found" (= auth + DB both proven; mismatch would be 401, DB failure would be 500). Residual user step: one sign-out/sign-in on prod for a fresh session cookie.

### RESOLVED-2026-09-07 — Dedicated ADMIN_UI_SESSION_SECRET set (BUG-007)
Config-only fix, no code change. `openssl rand -base64 32` piped directly into `vercel env add ADMIN_UI_SESSION_SECRET` for production, preview, and development (separate random value per environment; value never appeared in terminal output or chat). Production redeployed via `vercel redeploy` (Ready in 1m). Verified post-deploy:
- `POST /api/admin/login` with invalid credentials returns 401 as designed (Layer 1 session gate intact, no runtime errors in Vercel logs).
- Existing admin-UI session cookies signed with the old secret are simply invalidated — admins re-authenticate on next visit (30-min TTL made this a non-issue).
- Fallback in `frontend/lib/admin-ui-session.ts:21` remains as a code path but is now unused in deployed environments.

---

## Verification recipes (copy-paste)

```bash
# Frontend tests + typecheck + build
cd frontend && npx jest && npx tsc --noEmit && npx next build

# Backend health
curl -s https://coffeewithastro-production.up.railway.app/health   # expect 200

# Chart proxy unauthenticated (expect 401 {"error":"unauthorized"})
curl -s https://coffee-with-astro.vercel.app/api/chart/00000000-0000-0000-0000-000000000000

# FastAPI rejects garbage token (expect 401 "Invalid or expired token")
curl -s https://coffeewithastro-production.up.railway.app/chart/00000000-0000-0000-0000-000000000000 \
  -H "Authorization: Bearer garbage.token.here"

# Places proxy requires session (expect 401)
curl -s "https://coffee-with-astro.vercel.app/api/places?q=delhi"
```

**Prove/disprove SECRET_KEY mismatch (BUG-002 class) without reading secrets:**
mint a test JWT in Python with a candidate secret and POST it to the backend —
200/404 means the secret matches (request passed auth), 401 "Invalid or expired token" means mismatch.
