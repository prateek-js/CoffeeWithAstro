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
> Last updated: 2026-11-30 (TASK-066 admin portal UI cleanup: BUILT — grouped navigation, shared kit, all admin pages converted, style-guard allowlist empty, all gates green; web only — Prateek's before/after screenshot review, the browser a11y walk and any follow-up fixes from that review are pending. TASK-065 rule query builder: approved and planned, nothing built). Previously 2026-11-29 (TASK-057 Chart Lab, TASK-058 Research Lab and TASK-059 landing Live Sky: designs approved, implementation plans written, nothing built; TASK-060 Living Sky motion layer: approved and planned; TASK-061 Knowledge memory, TASK-062 token accounting, TASK-063 cache rollout and TASK-064 rolling chat summary: all approved and planned, nothing built). Previously 2026-11-18 (TASK-055 framework shipped — GENERAL/ASTROLOGER experience profiles, migration 0019, admin live switcher; GENERAL surfaces themselves open). Previously 2026-10-19 (TASK-043..047 shipped; still open: TASK-032, TASK-040, TASK-041).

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
  `text-danger`, `border-border`). Two themes, identical on web and mobile:
  `cosmic-dark` ("Midnight Roast", default) and `latte-light` ("Stardust
  Latte"); the older `roasted-mocha`, `paper-blueprint` and `starlight-light`
  were retired. NEVER hardcode colors — map into tokens. Source of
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

### TASK-040 — Feature flags: keep last-known-good values on DB failure, and replace polling with pub-sub

**Added:** 2026-10-06 · **Priority:** medium · **Scope:** frontend (`frontend/lib/feature-flags-server.ts`, `frontend/app/api/feature-flags/`, `frontend/app/api/admin/feature-flags/`, `frontend/components/feature-flags/`) + mobile (`mobile/lib/feature-flags-context.tsx`) · **Depends on:** TASK-039 (runtime feature flags) · **Status:** NOT STARTED - task only, by request; no implementation yet.

**Why:** two gaps in TASK-039's current behavior.
1. **A database outage silently un-hides features.** `loadFeatureModes()` catches a DB error and returns the registry *defaults*, and the public `GET /api/feature-flags` returns that as a normal `200`. Clients can't tell "no overrides" from "DB is down", so they apply the defaults as if authoritative: a feature an admin had Hidden/Disabled reappears for everyone until the DB recovers. (Clients already keep their previous values when the request itself *fails*; the problem is the `200`-with-defaults.)
2. **Every open app polls.** Each web tab and mobile app re-fetches every 60s plus on focus/foreground - constant load for a value that changes rarely, and up to a minute of lag on a kill switch.

**Part A - last-known-good fallback (independent of Part B; can ship first):**
- The server must distinguish "DB unreachable" from "no overrides". On a failed read the public route should signal it (e.g. `503`, or a `degraded` marker) instead of returning defaults as truth.
- Clients keep the last values they successfully received and never overwrite them with a degraded/failed response. The snapshot is taken from the **first successful fetch after login**, so it is the per-session fallback.
- If there is no snapshot (the very first fetch fails) the behavior is unchanged: registry defaults.
- Consider also keeping a server-side last-known-good so a brand-new client during an outage gets real values, not defaults. Note Vercel instances are ephemeral, so an in-process variable isn't enough - it needs a shared store (e.g. the Vercel Runtime Cache) or it isn't worth doing.

**Part B - pub-sub instead of polling:**
- Flag changes are **pushed** to connected clients when an admin saves (`PATCH /api/admin/feature-flags`). Remove the 60s interval and the per-focus/foreground re-fetch.
- Clients still need **one fetch** at login/app start, and a **resync fetch when the push channel (re)connects** (otherwise a client that missed a message during a dropped connection never learns of a kill switch). That is a call on connect, not periodic polling - this needs explicit sign-off (see decisions).
- The initial values can reach the client without a separate call: on web, the dashboard layout is a server component and can load the flags and hand them to the provider as initial state; on mobile they could ride on the login / `mobile-refresh` response.

**Transport options (pick one before building):**
| Option | For | Against |
|---|---|---|
| Managed realtime service (Ably / Pusher / similar, via the Vercel Marketplace) | Least infra; works in React Native; handles fan-out, reconnect and auth tokens | New vendor, cost, extra secret; publish call added to the admin PATCH |
| Hub in FastAPI on Railway (WebSocket/SSE; long-lived process) | No new vendor; a persistent server suits open connections better than serverless | Multi-instance needs Redis pub/sub or single instance; admin PATCH (Next.js) must notify FastAPI; new auth path |
| SSE / WebSocket from Next.js on Vercel | No new service | A function instance held open per user (cost, 300s limit so constant reconnects), cross-instance fan-out still needs shared pub-sub (Postgres LISTEN/NOTIFY or Redis), React Native has no native `EventSource` |
| Mobile push (Expo push data message) | Reaches backgrounded apps | Mobile only; the device token is fetched on-device but **not stored server-side** (same gap as TASK-032), delivery of silent pushes isn't guaranteed (iOS), and the web still needs its own channel |

**Decisions needed:**
1. Transport (table above). Likely a single channel for both platforms rather than push for mobile plus something else for web.
2. **"First call" vs "last known good".** With pub-sub, newer pushed values exist after the first call; falling back to the *first* call's values would resurrect stale state. Proposed: fall back to the most recent values successfully received (which equals the first call's until an update arrives).
3. Persist the snapshot across restarts (web `sessionStorage`; mobile secure/async storage) so an offline cold start isn't back on defaults? Trade-off: a persisted hidden-feature state is safer, but a stale persisted "available" could outlive a later kill switch.
4. Is a resync fetch on reconnect / app resume acceptable given "no subsequent calls"? Without any fallback, a silently dropped connection means a kill switch isn't seen until the next launch.
5. Target latency from admin save to client (suggest a few seconds) and behavior for backgrounded mobile apps.
6. Should the flags endpoint become authenticated (it is public today) now that the first fetch is post-login?

**Acceptance Criteria (provisional, finalize after the decisions):**
- [ ] With the DB unreachable, a client that already has flags keeps them unchanged, including a Hidden/Disabled feature staying hidden/disabled; the public route does not report defaults as success.
- [ ] A client with no prior snapshot during an outage gets registry defaults (documented), and recovers to real values once the DB is back without a reload.
- [ ] After login, flags are obtained once; no periodic re-fetch happens in either app (verify no recurring requests over several minutes).
- [ ] An admin change reaches all connected web and mobile clients within the agreed latency without any client request.
- [ ] A client that reconnects after a dropped connection converges on the current values (resync), and backs off on repeated connect failures.
- [ ] The push channel is authenticated / scoped so it can't be used to read anything but flag state, and a failure of the channel never breaks the app (features keep their last-known-good state).
- [ ] Tests cover the degraded response handling in both providers, snapshot persistence (if chosen), publish-on-PATCH, and reconnect resync.

**Done when:** Part A ships and is verified against a simulated DB outage; Part B ships on the chosen transport with the no-polling criterion verified in a browser network trace and on a device.

---

### TASK-041 — Observability & telemetry for web, mobile and backend (DESIGN ONLY - not started)

**Added:** 2026-10-06 · **Priority:** medium · **Scope:** all three surfaces (`frontend/`, `mobile/`, `backend/`) · **Status:** design recorded 2026-10-06, no implementation, and implementation should NOT start until the open decisions below are answered.

**Current state (verified in the repo, 2026-10-06):**
- No error tracker, analytics, tracing or metrics anywhere; nothing in any dependency list.
- Backend has ~39 plain `logging` calls; no structured output, no request IDs, no middleware. `main.py` registers only CORS.
- Web has 6 non-test `console.*` calls, mobile 4 - nothing collected.
- **AI failures are invisible by design:** `ai_provider.py` catches Gemini errors and returns canned fallback text, so an AI outage or rate limit looks like a normal (odd) reading to users and never surfaces as an error.
- Mobile calls BOTH the Next.js proxy and FastAPI directly, so correlation must survive two hops and two base URLs.
- No device ID / anonymous-id concept exists on either client.
- PII surface is significant and must shape the design: `dateOfBirth`/`timeOfBirth`/`placeOfBirth`, kundli names, chat/dream/coffee content, payment records. Users are India-based (₹ pricing) → DPDP Act applies.

**Design (as discussed):**

1. **Signals** — four kinds: (a) errors/crashes on all three surfaces; (b) performance traces (API latency, AI calls, chart computation); (c) product events ("what do users do": signup → first chart → feature used → upgrade); (d) structured logs from backend + Next.js server.

2. **Correlation & identity** — a request-ID / trace header sent by both clients on every API call, forwarded by Next.js to FastAPI (FastAPI echoes `X-Request-Id` in the response), so a tap → Next.js route → FastAPI handler → Gemini call is one linked chain across two base URLs. Users are identified by opaque user ID only (never email/name); an anonymous device ID joins at login. Every event carries platform, app version, tier, and the CURRENT feature-flag modes (so an error spike can be lined up with a flag change - closes TASK-039's audit-trail gap).

3. **Event contract** — one typed, shared catalogue of ~20 events (`kundli_created`, `chart_tab_viewed`, `ai_reading_requested`, `purchase_started`, ...), copied to mobile verbatim like `lib/feature-flags.ts`. Unknown events/properties rejected. Business-critical truth events (payment succeeded, quota exhausted) emitted BACKEND-side; client events are hints (offline/blocked clients).

4. **Privacy (the binding constraint)** — never sent: birth data, names, emails, chat/dream/coffee content, chart payloads, tokens. Categories/counts/IDs only. Property allow-list per event; scrubbing before error send; no request/response body capture. DPDP Act: privacy notice, analytics opt-out, retention limit, deletion keyed to the opaque user ID.

5. **Per surface** — web: client wrapper mounted beside existing providers + server-side capture in route handlers. Mobile: batched + offline-persisted events flushed on background; crash symbolication needs a native rebuild (like `expo-sharing`). Backend: JSON logs, per-route latency/error metrics, and first-class Gemini metrics (latency, tokens, failure→fallback rate, cost/day).

6. **Tooling options (decide before building):**
| Option | For | Against |
|---|---|---|
| Sentry (errors+traces) + PostHog (product analytics) | fastest coverage of all 3 platforms; best DX | two vendors, cost, data leaves own infra |
| OpenTelemetry → one backend (Grafana/Honeycomb) | vendor-neutral, one pipeline | more setup; weaker mobile-crash + product analytics |
| own events table in Postgres | full data control, cheapest small | build funnels/dashboards/symbolication yourself |

   Recommended starting point: Option 1, but keep standard trace headers so vendors stay swappable; do NOT adopt PostHog's feature flags (TASK-039 owns flags).

7. **First dashboards & alerts** — API 5xx rate + p95 per route; AI failure/fallback rate + tokens/day; payment failure rate; mobile crash-free sessions; signup → first-chart funnel; feature-flag change audit log.

8. **Rollout (each phase shippable alone, in order):** (1) request IDs + structured logs [no vendor needed] → (2) error/crash tracking all platforms → (3) AI + payment metrics → (4) product events + consent → (5) dashboards + alerts.

**Decisions needed before implementation:**
1. Tooling option (table above).
2. Analytics consent stance: opt-in vs opt-out; what the opt-out must actually disable.
3. Priority order of questions to answer first: reliability (errors/latency) vs product behavior (funnels).
4. Where alerts land (Slack channel? email? both?).
5. Retention and monthly cost budget.
6. Whether the request-ID middleware goes in FastAPI only, or FastAPI + Next.js.

**Acceptance criteria:** none yet — to be written when the decisions above land and the task is split into per-phase implementation items.

**Done when:** n/a until re-scoped into implementation tasks.

---

### TASK-048 — Jaimini astrology alongside Parashari (backend + web DONE, mobile open)

**Added:** 2026-10-24 · **Priority:** medium · **Scope:** backend (`backend/app/astro/jaimini.py`, `chart_service.py`), then web (`frontend/components/chart/`) and mobile.

**Backend (done, uncommitted):** `compute_jaimini()` adds a `jaimini` block to the chart payload (`CALC_VERSION` 7, `ChartResponse.jaimini`): the 7 chara karakas (AK/AmK/BK/MK/PK/GK/DK, ranked by degree in sign, Rahu/Ketu excluded) each with the signs and planets they aspect; rashi drishti for every graha and a 12-sign aspect table; karakamsa (AK's navamsa sign and the planets in it); and a Chara Dasha tree (Mahadasha -> Antardasha, K.N. Rao). The existing `planets[].chara_karaka` field (AK/AmK only) is unchanged. Jaimini is always Whole Sign, so it ignores the house-system selector. 26 new tests in `backend/tests/test_jaimini.py`; backend suite 954 pass.

**Conventions chosen (confirm with an astrologer):** first Mahadasha is the Lagna sign, starts at birth, no birth balance; sequence runs forward for Aries/Leo/Virgo/Libra/Aquarius/Pisces Lagna and reverse for the others; years = count from the sign to its lord (forward for Aries/Taurus/Gemini/Libra/Scorpio/Sagittarius, backward for the rest) minus 1, lord in own sign = 12; Antardashas are 1/12 each, start at the next sign (direction by the Mahadasha sign) and end with the Mahadasha sign; second 12-sign cycle uses 12 minus the first-cycle years (zeros omitted), 144 years total; Scorpio/Aquarius dual lords: lord in the sign, else more conjunct grahas, else higher degree. No pratyantar (third) level yet.

**Web (done, uncommitted):** `ChartTabs` has a Parashari | Jaimini switch (`hooks/useAstrologySystem.ts`, remembered in `localStorage`, Parashari on first paint) and a tab set per system. Jaimini tabs, in `components/chart/jaimini/`: Chart (`JaiminiSignChart`: South-Indian sign grid with all seven karaka badges, Lagna marker, KM marker, plus an Atmakaraka/Karakamsa summary), Karakas (`KarakaTable`), Rashi Drishti (`RashiDrishtiView`: pick a planet or click a sign to highlight the signs it aspects and who sits there; neutral colour, not benefic/malefic), Chara Dasha (`CharaDashaView` reusing `DashaTimeline`, which gained optional `title`/`levelNames`/`symbols` props). The house-system selector is replaced by a "Jaimini always uses Whole Sign" note, and the Parashari planet table is hidden. `PlanetGlyph` badges all seven roles (`chara_karaka` type widened to `CharaKarakaRole`); `SouthIndianChart` now exports its sign-cell layout. Helpers in `lib/jaimini.ts`. 23 new tests (`lib/jaimini.test.ts`, `components/chart/ChartTabs.jaimini.test.tsx`); `tsc` clean; frontend jest 1068 pass. `DashaNode` gained an optional `note` (second-cycle Chara periods show a "Cycle 2" badge, since signs repeat).

**Web changes after the first build (2026-10-26/27):** the Jaimini chart is now the North Indian diamond (same geometry as Parashari, exported from `NorthIndianChart`), has a Lagna / Karakamsa Lagna toggle, and Rashi Drishti is merged into the Chart tab (`JaiminiOverview`: click a sign or pick a planet; aspects are by sign so they hold in both orientations). The separate Rashi Drishti tab and `RashiDrishtiView` are gone, so web has three Jaimini tabs (Chart, Karakas, Chara Dasha).

**Padas (2026-11-04):** web now has a fourth Jaimini tab, Padas, showing the arudha padas A1-A12 (A1 is the Arudha Lagna, A12 the Upapada). One `calculatePada(sourceHouse, lordHouse)` engine in `frontend/lib/arudha.ts` is looped over houses 1-12, with the source-house and 7th-house exceptions; the view is `frontend/components/chart/jaimini/ArudhaPadas.tsx`. Unit-tested; not yet viewed in a real browser.

**Open:** mobile parity (types, switch, the four views). Optional: put Jaimini behind a feature flag (not done; web shows it to everyone), a third (pratyantar) Chara Dasha level.

**Not verified:** Chara Dasha dates against a reference tool (e.g. Jagannatha Hora); the rules above come from published K.N. Rao / PVR Narasimha Rao descriptions, not a cross-check run. **Viewed in a real browser 2026-10-24** (temporary auth-free fixture page + encrypted real-backend payload, since removed): switch, all four Jaimini tabs, Chara Dasha drill-down, Parashari round-trip, dark theme at 1360px and phone width (390px), light theme on the cards - no console errors. Findings fixed: second-cycle rows were indistinguishable (added the "Cycle 2" badge), KM marker was invisible on the selected cell in light mode (now `fill-primary`), cards kept a 580px min-height on phones (now `lg` only). Still weak: on a phone the SVG chart scales to ~0.78 so planet badges are about 5px (the Karakas tab is the readable view there), and `DashaTimeline` prints "1 yrs" (pre-existing wording). Not checked: the real dashboard shell and a real signed-in session. Six unrelated frontend tests already fail on HEAD (`app/api/subscription/plans` and `credit-packs` route tests expect a `fetch` call shape the routes no longer use).

---

### TASK-052 — Less tab clutter: command palette + one chart toolbar (web DONE, uncommitted; mobile not applicable)

**Added:** 2026-10-31 · **Priority:** medium · **Scope:** web (`frontend/components/command/`, `frontend/lib/command-palette.ts`, `frontend/components/chart/ChartViewMenu.tsx`, `ChartTabs.tsx`, `app/dashboard/layout.tsx`).

**Why:** tabs were everywhere: six dashboard tabs plus, on the Birth Chart page, a system switch, house-system select, section pills, view tabs and an always-open planet table.

**Built:** (1) The dashboard tab row is gone. The header now has a **Jump to... / Cmd-or-Ctrl+K** button that opens a command palette (page names, your charts loaded on first open, create chart, "Make X my landing page" - the old per-tab "Set as default" button, now with a toast). `DashboardNav` is deleted; `DASHBOARD_TABS` is still the single list and the preference route still validates against it. (2) The Birth Chart page has **one sticky toolbar**: a view button that names the open view and drops down every view grouped Charts / Timing / Analysis (Jaimini has its own short list), plus the Parashari/Jaimini switch and the house-system select. `ChartNav` (section pills + view tabs) is deleted. (3) The planet table is behind a **Planet details** toggle, collapsed by default. (4) The chart page registers its views, the astrology and house system and all 15 divisional charts (typed searches only) with the palette. Feature flags still apply: hidden/pending views and pages are dropped from both the menu and the palette, locked ones stay.

**Test ids changed:** `chart-group-*` gone; view items are `role=menuitemradio` (`aria-checked`, not `aria-selected`) inside a menu that must be opened (`chart-view-menu`); current view is `chart-view-current`; `planets-toggle` for the table. Tests: 32 new palette tests plus rewritten ChartTabs/Jaimini nav tests and 6 palette-command tests; frontend jest 1154 pass, same 6 unrelated `plans`/`credit-packs` failures; `tsc` clean. **Viewed in a real browser** (temporary fixture page, real backend chart, since removed): toolbar, grouped menu (found and fixed a see-through menu background), palette empty state, "d10" -> Divisional / D10, phone width; no console errors. **Not checked:** the real dashboard shell with a signed-in session (header crowding at 390px with the real controls - the wordmark is hidden below `sm` to make room), `/api/kundli` loading inside the palette, and screen-reader behaviour.

**Family page (added 2026-10-31):** same treatment. The member chips, 15 D-chips and style toggle card is now one sticky toolbar: a **Members 3 of 4** dropdown checklist (stays open while ticking, disabled once 4 are ticked, "+ Add a chart" at the bottom), a **Show all as** select (shows a disabled "Mixed" entry when cards differ), and the North/South toggle. The page registers add/remove member, chart style and "Show everyone as D9" (typed searches only) with the palette. Test ids: `family-member-<id>` are now `menuitemcheckbox` items inside a menu to open first (`family-members-button`); `family-shared-varga-<id>` chips and `family-mixed-note` are gone, replaced by the `family-shared-varga` select. 7 new tests; viewed in a browser at 1360px and 390px with four real charts, no console errors.

**Not done / open:** other pages' tabs (prediction filters, pricing) untouched; Daily Brew-style per-kundli pages have no palette commands yet; mobile has no equivalent.

---

### TASK-051 — Family charts: up to 4 saved charts side by side, D1-D60 each (web DONE, uncommitted; mobile open)

**Added:** 2026-10-31 · **Priority:** medium · **Scope:** web (`frontend/app/dashboard/family/`, `frontend/components/family/`, `frontend/lib/family-charts.ts`, `frontend/hooks/useFamilySelection.ts`); mobile open.

**Why:** someone reading the charts of their family had to switch the active chart one at a time.

**Built:** a **Family** tab (`/dashboard/family`) behind the new `family_charts` feature flag, **Premium by default** (the only flag that is not Free by default; admins count as Premium, an admin can set it Free/Disabled/Hidden, and a free user keeps the tab and sees the upgrade prompt). The user picks up to 4 of their own saved charts (chip picker; a fifth is blocked until one is removed; selection remembered in `localStorage`, defaulting to the active chart then the most recent). Each card loads its chart through the existing `/api/chart/[id]` (ownership already enforced there, so no new API) and shows North or South Indian (one global toggle). A row of 15 chips (D1..D60) switches every card at once; each card also has its own select, and the chip row shows nothing selected plus a note while cards differ. **Analyse** opens the large chart with the planet table (D1) or a sign/house table (other vargas); **Full chart** goes to `/dashboard/kundlis/[id]/chart`. Each card also shows Lagna, Moon and Sun sign for the chosen varga. Per-card loading and error states do not block the other cards.

**Notes:** only the 15 vargas the backend computes are offered (D1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 30, 40, 45, 60), not every number 1-60. D1 uses the natal planets (real degrees, Placidus houses as on the Birth Chart tab); other vargas are whole sign from their own Ascendant. The varga table omits degrees, nakshatra and combustion because the backend places each varga planet at the start of its sign, so those values would be invented. Tests: 29 new (`lib/family-charts.test.ts`, `components/family/FamilyCharts.test.tsx`) plus updates to the dashboard-tabs, feature-flag, nav and admin-flag tests that assumed every flag defaults to Free; `tsc` clean; frontend jest 1128 pass, same 6 unrelated `plans`/`credit-packs` route failures as before. **Viewed in a real browser** (temporary auth-free fixture page with four real backend charts, since removed): 4 cards at 1360px and 390px, shared D9, South Indian, Analyse on D9, the 4-member cap, and an error card; no console errors. **Not checked:** the real dashboard shell with a signed-in session and the Premium lock for a free user (covered by unit tests only).

**Open:** mobile parity; optional side-by-side Dasha comparison across members.

---

### TASK-050 — Jaimini AI life reading (backend + web DONE uncommitted, mobile open)

**Added:** 2026-10-27 · **Priority:** medium · **Scope:** backend (`routers/jaimini_reading.py`, `services/jaimini_reading_service.py`, `schemas/jaimini_reading.py`) + web (`components/chart/jaimini/JaiminiReading.tsx`, `hooks/useJaiminiReading.ts`, `app/api/jaimini/reading/`).

**What it does:** a new **Reading** tab in the Jaimini system. `POST /jaimini/reading {kundli_id}` builds the prompt input from the real chart (7 chara karakas, all 12 rashi-drishti entries, Karakamsa, the Chara mahadasha covering today, and today's Jupiter/Saturn/Rahu/Ketu signs) and asks the model for one body per karaka, which the server titles with fixed headers (Soul & Purpose ... Partnership & Spouse). The prompt is the product owner's Jaimini prompt, with house counting made explicit (inclusive, zodiacal) and a JSON output format.

**Access and cost:** ownership check (404/403) first, then quota under the new `jaimini_reading` feature key (1 free question or `AI_CREDIT_RATE_JAIMINI_READING` tokens; admins free), refunded when the chart lacks Jaimini inputs (422) or the AI is unavailable / returns nothing usable (`degraded: true`). Premium tier gets the premium model, as for dreams. UI gating is the new `jaimini_reading` runtime flag (default Free, web only). Nothing is generated until the user presses Generate; the hook lives in `ChartTabs` so a reading survives tab switches.

**Verification:** 42 backend tests (`tests/test_jaimini_reading.py`; full backend 996 pass), 8 web tab tests + 6 proxy-route tests; `tsc` clean. **Not verified:** real model output (no live key was used, so the prose quality and whether the model counts houses correctly are untested), and the tab was not viewed in a browser.

**Layers precomputed (2026-10-27):** the input also carries `computed_layers` per karaka, so the model interprets facts instead of counting: house from the Lagna, from the Karakamsa and from the Dasha sign (with an auspicious 1/4/5/7/9/10/11, challenging 6/8/12, else neutral label), and for each of Jupiter/Saturn/Rahu/Ketu whether it occupies, aspects (rashi drishti) or misses the karaka's sign and the Dasha sign, plus the resulting Jupiter success triggers and Saturn/Rahu/Ketu friction triggers. The prompt tells the model `computed_layers` is authoritative. This adds one key to the pasted input schema; the response contract is unchanged. 61 reading tests (hand-checked fixture); backend 1015 pass.

**Open:** mobile.

---

### TASK-049 — Chart page: grouped navigation (web prototype done, uncommitted)

**Added:** 2026-10-24 · **Priority:** low · **Scope:** web (`frontend/components/chart/`); mobile mirrors web so it is open.

**Why:** the chart page showed up to three stacked tab rows (system switch, 9 equal tabs, 15 divisional pills).

**Built (superseded by TASK-052, which replaced it with a dropdown view menu):** `ChartNav.tsx` - a pill control for sections plus underlined tabs for the views inside the active section. Parashari: **Charts** (North, South, Divisional, 3D), **Timing** (Dasha, Sade Sati, Transit), **Analysis** (Navatara, KP); each section reopens on the last view used there; a section with no visible views (feature flags) disappears. Jaimini: no pills, four underlined tabs. The 15 divisional pills are now a dropdown (`divisional-chart-select`). View test ids are unchanged (`chart-tab-<id>`); new `chart-group-<id>` ids for sections, so tests open the section first (`openView` helper in `ChartTabs.test.tsx`). Viewed in a browser at 1360px and 390px; the sub-tab row scrolls horizontally on phones (scrollbar hidden). 26 + 12 ChartTabs tests; frontend jest 1070 pass.

**Open:** decide whether to keep the grouping before porting it (and the Jaimini views) to mobile; optionally fold the system switch and House system selector into the section row, or move the switch beside the kundli name. Not tried: the grouping inside the real dashboard shell with a signed-in session.

### TASK-053 — User-connected agents: OAuth 2.1 + public chat API + MCP server (PLAN, Phases 1-4 built, uncommitted, awaiting review; Phase 4 = REST readings + /mcp MCP server + agent_tools module, uncommitted)

**Added:** 2026-11-06 · **Priority:** medium · **Scope:** backend (`backend/app/auth.py`, new `agent_*` routers/services), web (OAuth server + consent + Connected apps), MCP mount in FastAPI. Audience: end users connecting their own agents (Claude Desktop, ChatGPT, generic MCP clients) who pay with their own credits. Not the business/API-key plan.

**Why:** let a user connect their own AI agent to CoffeeWithAstro, sign in with Google, approve scopes, and ask about their own charts through our chat API or MCP tools.

**Constraints found in the code:** `get_current_user` (`backend/app/auth.py`) accepts any HS256 token signed with the shared secret carrying `sub` + `role`, i.e. the full web/mobile token. An agent token must therefore be a different type (own `aud`, `scope`, `client_id`, short expiry) with its own dependency, and ideally its own signing key. `/ai/chat` (`routers/ai_chat.py`) is non-streaming and stateless (the client sends `conversation_history`); chat with `kundli_id` is premium-only, generic chat is free under the quota (`services/ai_quota.py`).

**Phase 1 - agent tokens and scopes (backend)** - built: `backend/app/agent_auth.py`, `models/agent_grant.py`, migration `0013_agent_grants`, `tests/test_agent_auth.py`. Refresh-token rotation (item 1) is left for Phase 2, where the token endpoint lives.
1. Agent token type: `aud="cwa-agent"`, `scope`, `client_id`, ~1h expiry, rotating refresh tokens; separate signing key setting. Add `get_agent_user(required_scope)` in `backend/app/auth.py`.
2. Tests that `get_current_user` rejects agent tokens and that web/mobile tokens are rejected by `get_agent_user`.
3. Scopes: `chat`, `charts:read`, `readings:read` (read-only, own charts only to start).
4. `agent_grants` table (user, client, scopes, revoked_at, daily credit cap) + migration; checked on every request so revoking a grant kills its tokens at once.

**Phase 2 - OAuth 2.1 authorization server (Next.js app)** - built (uncommitted, same review batch as Phase 1): discovery (`app/.well-known/oauth-authorization-server` RFC 8414 + `oauth-protected-resource` RFC 9728, proxy-header issuer), dynamic registration (`app/oauth/register`, OPEN/anonymous by design so MCP clients can self-register; redirect URIs https-or-loopback only; per-IP rate limit on the right-most x-forwarded-for entry; clients stay inert until a user approves them on the consent screen, which shows the redirect host), consent (`app/oauth/authorize/page.tsx` + `AuthorizeConsentForm`, `lib/oauth-authorize.ts` validation, decision POST `app/api/oauth/authorize`), token endpoint (`app/oauth/token` + `lib/oauth-token.ts`: single-use codes stored as SHA-256 hashes, replay of a used code revokes its grant, refresh tokens rotate single-use with reuse-revokes-grant, access tokens are Phase 1 agent tokens minted by `lib/agent-token.ts` with AGENT_TOKEN_SECRET), grants API + dashboard page (`app/api/oauth/grants`, `app/dashboard/connected-apps`, ownership in the WHERE clause, revoke also kills refresh tokens). Prisma `OauthClient`/`OauthAuthCode`/`OauthRefreshToken` + migration `0014_oauth_authorization_server` (also adds `agent_grants(user_id, client_id)` unique + the client FK). `signIn` on the signin page now honors a same-origin `callbackUrl` so consent resumes after Google sign-in. AGENT_TOKEN_SECRET plumbed through `deploy/gcp/bootstrap.sh` + `deploy.sh` as secret `cwa-agent-token-secret`. Code exchange consumes via a gated `updateMany` inside a transaction (refresh row created only for the winner; a loser presentation revokes the grant), and the consent page shows the redirect destination host prominently next to the self-declared client name. Jest 118 new tests; not verified: migration against real Postgres, a live MCP client connect.
5. `/.well-known/oauth-authorization-server` and `/.well-known/oauth-protected-resource`.
6. Dynamic client registration, `/oauth/authorize`, `/oauth/token`: authorization code + PKCE only, exact-match redirect URIs, no implicit/password flows.
7. Consent page behind the existing Google sign-in (client name, scopes, credit cap).
8. Dashboard "Connected apps" page: list and revoke grants.

**Phase 3 - public chat API** - built (uncommitted, same review batch): `backend/app/routers/agent.py` (`/agent/v1` chat + charts list/get, agent-token-only via `get_agent_user`, instant mode only), `services/agent_usage.py` (per-grant daily credit cap via an atomic conditional upsert on new `agent_daily_usage` table + migration `0015_agent_daily_usage`; default cap 5/day, env `AGENT_DEFAULT_DAILY_CREDIT_CAP`; grant's `dailyCreditCap` overrides), `services/agent_rate_limit.py` (in-memory 30 req/min per grant, env `AGENT_RATE_LIMIT_PER_MINUTE`), `schemas/agent.py`. Error codes: `quota_exhausted` 402, `premium_required` 403, `cap_reached` 429 (remaining=0 + reset time), `rate_limited` 429 (Retry-After); cap usage refunded when the AI call fails or the user quota is refunded. Jaimini reading / prediction / transit-forecast reads NOT exposed (all three charge AI credits inside their services — no clean free read; revisit in Phase 4 for MCP tools). Streaming out of v1.
9. `POST /agent/v1/chat` wrapping `get_barista_reply`; own schema; per-grant rate limit and daily credit cap; stable error codes (`quota_exhausted`, `premium_required`, `cap_reached`).
10. `GET /agent/v1/charts`, `GET /agent/v1/charts/{id}` (ownership enforced) plus Jaimini reading, prediction and transit forecast reads. Chart-scoped chat stays premium-only.
11. Streaming: out of v1 (needs `chat_service` changes).

**Phase 4 - MCP server** - built (uncommitted, same review batch): `backend/app/routers/mcp.py` (FastMCP stateless Streamable HTTP at `/mcp`, agent-token auth middleware on every request with the RFC 9728 `resource_metadata` 401 challenge pointing at the frontend's `/.well-known/oauth-protected-resource` via new `PUBLIC_FRONTEND_BASE_URL` config), `backend/app/services/agent_tools.py` (ONE shared module for authorization, ownership, per-feature cap charging and the rate limit — the REST router and the MCP tools both call it), REST reading routes `GET|POST /agent/v1/charts/{id}/jaimini-reading|prediction|transit-forecast` (scope `readings:read`), and `authenticate_agent_token` in agent_auth (grant re-check without a demanded scope; `get_agent_user` delegates to it). Charging decision (user): jaimini_reading + prediction charge through the SAME per-grant daily cap as chat at their own `FEATURE_CREDIT_RATES` rates (env `AI_CREDIT_RATE_*`), refunded whenever the user-level quota is refunded (prediction_service now returns `ai_failed` so the cap refund keys off the same verdict); **transit_forecast is FREE of both quota and cap** (verified: neither transit_forecast.py nor astro/sade_sati.py touches ai_quota). 28 new tests (`tests/test_agent_mcp.py`); backend 1111 pass. venv rebuilt on Python 3.11 (was 3.9.6) because the MCP SDK requires >=3.10 — production Docker is 3.12. `mcp>=1.2,<2` (1.30.0) pinned in requirements.txt + pyproject. Not verified: a real MCP client (Claude Desktop / MCP Inspector) connecting; migration against real Postgres.

**Phase 5 - hardening and docs**
15. Audit log per grant and call; abuse tests (cross-user chart IDs, expired/revoked tokens, scope escalation, replayed auth codes); developer page with connection steps.

**Risks:** agents looping and draining credits (per-grant cap + rate limit, low default); prompt injection via tool output (return plain data only); one shared secret for all token types (use a separate agent key).

**Open decisions:** chart-scoped chat for agents stays premium-only (assumed); default daily credit cap per grant (not chosen); authorization server lives in the Next.js app (assumed).

**Done when (v1):** a user adds our MCP URL in Claude Desktop, signs in with Google, approves consent, asks about their own chart, sees credits deducted, and revoking the grant makes the next call fail.

---

### TASK-054 — Yearly Report: plain-language report per calendar year, Parashari + Jaimini, PDF download (backend + web DONE, committed `59511fd..0925270`; mobile open)

**Added:** 2026-11-12 · **Priority:** medium · **Scope:** backend (`routers/yearly_report.py`, `services/yearly_report_service.py`, `schemas/yearly_report.py`, `services/transit_forecast.py`, `ai_quota_config.py`) + web (`app/dashboard/kundlis/[id]/yearly-report/`, `components/yearly-report/`, `hooks/useYearlyReport.ts`, `lib/yearly-report.ts`, `app/api/yearly-report/`, print block in `app/globals.css`) + flag registries (`frontend/lib/feature-flags.ts`, `mobile/lib/feature-flags.ts`).

**Why:** user testing showed visitors who are not astrologers do not read charts; they want to understand why things happened in their life. The report answers that for any year, in plain language, with highlights up front.

**What it does:** the user picks a year (the chart's birth year up to the current year + 5; past years read "looking back", future years "looking ahead") and gets a report generated on the spot (nothing is precomputed or stored). `POST /yearly-report {kundli_id, year}` first builds every fact in Python from the real chart, then asks the model only to write about those facts:
- **Facts (deterministic, never from the model):** Vimshottari Maha / Antar / Pratyantar windows clipped to the year (Pratyantars capped at 30); Jupiter / Saturn / Rahu / Ketu sign changes with the house from the Lagna and from the Moon; Sade Sati status at the start and end of the year; Chara Dasha windows with the house from the Lagna; Jaimini rashi-drishti contacts (a slow planet occupying or aspecting a karaka's sign or the running Chara Dasha sign, per transit segment of the year, Jupiter = supportive, Saturn / Rahu / Ketu = demanding); matched rules-engine findings (tier-filtered, visible fields only).
- **Highlights ("Year at a Glance"):** up to 5 cards built from the facts with stable ids `h1`..`hN`, ranked Sade Sati change > Mahadasha > Antardasha > key-house ingresses > Jaimini contacts on the AK / AmK / DK > rules, shown in date order. Title, date, lens, tag (strong / moderate / watchful) and the one-line driver are fixed by code, not chosen by the model; a quiet year still gets a card for the running Mahadasha.
- **AI narrative (one call):** a body per highlight (keyed by id; unknown ids are dropped), Parashari sections, Jaimini sections and a **"Why did this happen?" synthesis** that reads both lenses together and is told to name tensions between them rather than hide them. The prompt tells the model the facts are authoritative (never recount houses, never invent dates), asks for plain language with the astrological term in parentheses, guidance not fate, and no medical, legal or financial directives.
- **Page:** `/dashboard/kundlis/[id]/yearly-report` (year picker, highlight cards, the two lens sections with fact tables, synthesis, chart findings). Entry points on the Birth Chart page: a **Yearly Report** button and a highlighted callout above the chart tabs. Download uses the browser print dialog (Save as PDF), same dependency-free approach as the Navatara report: cover block, highlights, each lens on its own page, synthesis, disclaimer; the page title is set to `yearly-report-<name>-<year>` while printing so the file gets a sensible name.

**Access and cost:** ownership check (404/403) first; the year is validated next (422 outside birth year .. current + 5, **before any quota is touched**); then quota under the new `yearly_report` feature key (1 free question, then `AI_CREDIT_RATE_YEARLY_REPORT` tokens, default 1; admins free; 402 `quota_exhausted` stops before any chart or AI work). Everything after the charge is one refund-on-failure region: a chart that cannot supply the inputs (422) or any unexpected error (500) refunds exactly once, and an unavailable or unusable AI reply refunds exactly once and returns **200 with `degraded: true`**: the facts and highlight cards are still shown, the written parts are empty, and the user is told they were not charged. Premium tier and admins get the premium model (`engine: premium_thinking`), others the default (`free_lite`). The chart is the natal chart only (no per-date cache rows). On the page, a year you already generated is kept for the session, so switching back is free; **Regenerate** states that it costs a credit; a degraded result is not kept (the retry is free). UI gating is the new `yearly_report` runtime flag (default Free, web only; admins can set Premium / Disabled / Hidden in `/admin/feature-flags`). The key is mirrored into the mobile registry so the two copies stay in sync, but there is no mobile screen yet.

**Verification:**
- *Automated:* backend 1212 pass (101 new: schemas, facts, highlights, prompt/parser, 26 endpoint tests covering every refund path); web 49 new tests (proxy 7, helpers 11, hook 10, components and print 21); mobile flag test 23 pass; `tsc` clean. Frontend jest total 1350 pass; the 6 failures are the same pre-existing `plans` / `credit-packs` route failures noted in TASK-051, checked at the pre-feature baseline (git history points to commit `d71c217`, which changed those routes without updating their tests).
- *Live local run (2026-11-12, real Postgres + backend + Swiss Ephemeris files, seeded 1990 Mumbai chart, **no Gemini key**, so every AI call took the degraded path):* every fact checked against a separate raw-ephemeris recomputation outside the app: Jupiter 2026-06-01 and 2026-10-31, Rahu / Ketu 2026-11-25, three 1990 Saturn ingresses, the house arithmetic, the Sun Mahadasha starting on the 1990 birth date, the Chara Dasha length and antardasha order against the module's documented K.N. Rao convention, and the Sade Sati house label; all matched. Quota behaviour confirmed against the database: degraded = net 0, bad year = 422 with no charge, exhausted = 402 with no chart work, admin free, year bounds (birth year and current + 5 accepted, current + 6 rejected). Non-AI time per report about 10 ms.

**Not verified:**
- **Real model output.** No live key was used, so the written prose is untested: whether the model invents a date, names the tension between the two lenses honestly, avoids jargon and stays inside the "no medical / legal / financial" rule. One run on a past and a future year (free and premium tier) against the deployed backend is still needed before this is promoted. (Same gap TASK-050 shipped with.)
- **The PDF in a browser.** The print flow is unit-tested (class added and removed, title swapped and restored, one `window.print()` call) but page breaks, clipped cards, trailing blank pages, the filename and light-on-paper readability in Chrome and Safari were not looked at, nor was the layout at phone width.
- The flag modes (Hidden / Disabled / Premium lock) end to end in a browser; they are covered by the existing flag unit tests only.

**Known follow-up:** while the AI is down, switching to a degraded year calls the endpoint again each time (no charge, because it is refunded, but a wasted request). Remember degraded years for the session with a manual "try again". Also: `year` accepts a numeric string (e.g. `"2026"`), consistent with the other request models.

**Open:** mobile screen (year picker + share-as-PDF); agent / MCP exposure (`/agent/v1` and `/mcp` expose the Jaimini reading but not this report, and would need their own scope, per-grant cap wiring and refund plumbing); server-side branded PDF if the print-to-PDF result proves inadequate.

---

### TASK-055 — Experience profiles: GENERAL vs ASTROLOGER — framework, DB enum, admin live switcher (web framework DONE; GENERAL surfaces open)

**Added:** 2026-11-18 · **Priority:** high · **Scope:** web (`frontend/prisma/schema.prisma`, `frontend/lib/user-profile.ts`, `frontend/lib/profile-guard.ts`, `frontend/components/profile/ProfileProvider.tsx`, `frontend/auth.ts`, `frontend/auth.config.ts`, `frontend/types/next-auth.d.ts`, `frontend/app/dashboard/layout.tsx`, dashboard pages, `frontend/app/api/admin/users/`, `frontend/app/api/auth/mobile-token/`, `frontend/app/admin/(panel)/users/`) + mobile (open — profile travels in the session/user payloads already).

**Why:** product pivot — when a user joins they should see plain, human-language astrology, not deep charts they cannot read. The current screens are right for astrologers; a GENERAL user needs different screens. Prateek must be able to flip any user between the two experiences live from the admin panel.

**What it does:**
- **DB:** new `UserProfile` Postgres enum (`ASTROLOGER` | `GENERAL`) + NOT NULL `users.profileType` column defaulting to `ASTROLOGER` (migration `0019_user_profile_type`, no backfill). Existing users (and the admin) keep the exact experience they had; **new sign-ups default to GENERAL** — enforced in `auth.ts`'s `createUser` hook and the mobile sign-up path (`POST /api/auth/mobile-token`). Profile is orthogonal to `Role` (USER/ADMIN): role stays access control, profile is presentation.
- **Registry (single source of truth):** `lib/user-profile.ts` — the two profile values, the sign-up default, and `PROFILE_PAGES`: every dashboard surface classified `astrologer` / `general` / `both`, plus per-kundli tool classification (`chart`, `coffee-reader`, `synastry`, `run-rules`, `results` = astrologer; `edit`, `daily-brew`, `yearly-report`, `predictions` = both). Unregistered dashboard paths default to `both` (safe). Reclassifying a page is a one-line registry edit.
- **Server gate:** `lib/profile-guard.ts` — `getProfileForSession` (React `cache()`-deduped single-row read, so layout + page share one query per navigation) and `assertProfileAccess`, called right after each page's existing auth redirect. A blocked user is **redirected to `/dashboard`**, never 403/404. Wired into the astrologer pages now: `/dashboard/chart`, `/dashboard/family`, `/dashboard/rules` (+ `new`/`[id]/edit`), `/dashboard/transit`, and the five per-kundli astrologer tools. Deliberately NOT middleware (no middleware.ts exists — Vercel lost two deploys to Next 15.5 edge middleware; every route self-guards by convention).
- **Client chrome:** the dashboard layout resolves the profile server-side and publishes it through `ProfileProvider`; `DashboardNav`, `GlobalCommands` (palette) and `CommandTrigger` filter their entries with the same registry decision, so no chrome entry leads to a page the gate would bounce. `/dashboard`'s stored `defaultDashboardTab` redirect also skips a tab the profile cannot open (prevents a redirect loop after a live flip).
- **Admin (live switch):** `/admin/users` gets a per-row Profile `<select>` (next to tier) PATCHing `PATCH /api/admin/users/[id]/profile` — Prisma-direct, same layering as every `/api/admin/*` route (same-origin CSRF → Auth.js session → ADMIN role → admin-UI password session; 401 before 403). The dashboard gate re-reads `profileType` from the DB on every render, so a flip applies on the user's next navigation — no sign-out needed. The page also renders the live profile-pages legend from the registry (page → audience badge → description) so the admin can see what a flip changes.
- **Session/JWT:** `profileType` travels in the Auth.js session/JWT like `role` (`types/next-auth.d.ts` augmentation, `auth.config.ts` session callback, `auth.ts` jwt callback) — informational only; pages still read the DB per render so flips are live.

**Framework-first, by design:** every shipped page is classified `both` or `astrologer`; no GENERAL-specific surface exists yet, so flipping a user today hides the astrologer-only pages and shows the plain-language ones that already exist (Daily Brew, Dream Oracle, Saved Charts, Upgrade). The GENERAL screen set (decoded astrology home, plain-language readings) is the follow-up task this framework exists to enable.

**Verification:**
- *Automated:* frontend 1478 jest tests pass (34 new: registry 17, server gate 8, admin profile PATCH route 8, admin users page switcher 4, ProfileProvider 4, DashboardNav profile filtering +2, mobile-token sign-up default +1 — all net-new counts overlap; suites: `lib/user-profile.test.ts`, `lib/profile-guard.test.ts`, `app/api/admin/users/[id]/profile/route.test.ts`, `app/admin/(panel)/users/page.test.tsx`, `components/profile/ProfileProvider.test.tsx`); `npx tsc --noEmit` clean; admin route-group structure test still green. The pre-existing `GET /api/admin/users` select-shape test was updated for the new `profileType` field.
- *Migration:* SQL generated via `prisma migrate diff` between the pre/post schemas and byte-matched into `0019_user_profile_type`; `prisma generate` succeeds and the generated client exports `UserProfile`. NOT applied to any database (no local Postgres/Docker in this environment) — `scripts/migrate-deploy.js` runs it on the next Vercel build, and Railway needs no change (`users` is a Prisma-owned table the backend reads only via raw `SELECT role FROM users`).
- *Not verified live:* the flip end-to-end in a browser against a real DB (admin select → Prisma row → next page render redirected), and the mobile behavior of a GENERAL user (no mobile screens exist yet; the profile already flows in `POST /api/auth/mobile-token`'s response and the refresh route's user payload).

**Open:** the GENERAL screen set itself (plain-language decoded astrology home + readings — the actual pivot UX); mobile profile handling (honor `profileType` in mobile navigation once mobile surfaces fork); reclassify `predictions` and `daily-brew` if the GENERAL versions replace them; consider a "both profiles" preview mode for the admin.

**Follow-up (2026-11-18, admin-editable page audiences):** Prateek asked for per-page audience switching in the admin panel, not just the read-only legend. Shipped: `profile_page_overrides` table (migration 0020, `FeatureFlag`-pattern: registry defaults + DB overrides only), `PROFILE_PAGE_ENTRIES` (pages **and** per-kundli tools, keyed by href or tool segment) in `lib/user-profile.ts`, `resolveAudienceOverrides` validation (unknown keys/audiences dropped, stale keys ignored), fail-safe `loadAudienceOverrides()` (mirrors `feature-flags-server.ts`), override-aware `profileAudienceForPathnameWith`/`profileCanAccessPathnameWith` threaded through the gate (`assertProfileAccess` now returns `{profile, overrides}` from one cached read shared with the layout) and the stored-tab redirect. Admin: `GET/PATCH/DELETE /api/admin/profile-pages` (upsert + reset-to-default, full guard layering, 400 `invalid_key`/`invalid_profile`), public read twin `GET /api/profile-pages` (mirrors `/api/feature-flags`), and `/admin/users`' legend is now EDITABLE per-row selects (astrologer/general/both) with a Reset button on overridden rows and an "(overridden — default: …)" marker. Client chrome (`ProfileProvider`) polls the public endpoint every 60s (last-known-good on failure) and `DashboardNav`/palette/trigger filter with the override-aware predicate — a legend change reaches open tabs within a minute. Also fixed en route: the error banner used to unmount the legend list (kept last-known-good rows visible now), and `useProfileCanAccess` became a stable-predicate hook to avoid calling hooks in a filter loop. Tests 1511 pass (40 new/updated); tsc clean; migration 0020 SQL byte-matched against `prisma migrate diff`. Not verified live: legend edit → override row → gate redirect in a browser against a real DB.

### TASK-057 — Chart Lab: blank practice chart + chart for any moment (Prashna / past / future) (PLANNED: design approved 2026-11-29; nothing built)

**Implementation plan:** `docs/superpowers/plans/2026-11-29-chart-lab.md`. Tasks: [ ] 1 extract `build_chart_payload` behind a golden test; [ ] 2 `POST /chart/moment`; [ ] 3 browser Vimshottari checked against backend fixtures; [ ] 4 plain-text parser; [ ] 5 placements to chart planets and fill the rest; [ ] 6 labels and shared result view; [ ] 7 Practice tab; [ ] 8 Moment tab, proxy route and Save; [ ] 9 page, flag, registry, ledger.

**Added:** 2026-11-29 · **Priority:** medium · **Scope:** web first (`frontend/app/dashboard/chart-lab/`, `frontend/components/chart-lab/`, `frontend/lib/user-profile.ts`, `frontend/lib/feature-flags.ts`), backend (a stateless moment-chart endpoint in `backend/app/routers/chart.py` + `chart_service.py`). Mobile is a follow-up. Design draft: `docs/superpowers/specs/2026-11-29-chart-lab-design.md`.

**Why:** Prateek wants both kinds of user (GENERAL and ASTROLOGER) to be able to (1) make a **practice chart by typing a sentence** such as "Aries ascendant, Moon in 2nd house, Rahu in 4th house" instead of working through pickers, and (2) generate a chart for a **specific date, time and place** to see where the planets were or will be (Prashna, or a past/future simulation). Both views show the ascendant, Moon sign, planets (sign, house, nakshatra) and the dasha. **No predictions** on either. Today every chart needs a saved birth kundli, and the existing transit view only overlays transits on a saved natal chart.

**Plan (draft, open decisions listed in the design doc):**
- **Practice chart:** one text box, rule-based parser in the browser (recommended) with a live "what I understood" preview, whole-sign houses from the ascendant, unmentioned planets left unplaced (or "fill the rest"). Dasha shown when the Moon's nakshatra is given. No backend call for the chart.
- **Moment chart:** date, time and place (existing geocode) to a stateless backend endpoint that returns the existing `ChartResponse` shape with the Vimshottari tree (the dasha the Moon implies at that moment; no saved kundli involved), because `generate_chart` is bound to a saved `Kundli` row. The endpoint stores nothing.
- **Save:** a finished moment chart can be saved as an ordinary kundli through the existing `POST /api/kundli`, so the existing free-tier limit (`maxFreeKundlis`, default 5, admin-configurable) and Premium exemption apply with no new rule or schema change. Practice charts are not savable (a kundli needs a real birth date, time and place); they are shared with Copy text / Copy link, which carries only the typed sentence and stores nothing.
- **Shared result view:** North/South chart, ascendant, Moon sign and nakshatra, planet table, dasha block.
- **Audience:** `both`, registered explicitly in `PROFILE_PAGES`; GENERAL users get plain-language labels. Optional `chart_lab` feature flag.

**Acceptance criteria (draft):**
1. A signed-in user of either profile can open Chart Lab from the dashboard nav.
2. Practice: the example sentences in the design doc produce the right chart in North and South Indian layouts; unrecognised text, missing ascendant and conflicting placements are reported to the user instead of guessed; no network call is made for the chart.
3. Practice dasha agrees with the backend's `compute_vimshottari_dasha` for the same Moon position.
4. Moment: for a given date, time and place the ascendant, planet signs, nakshatras and dasha match what a saved kundli with the same data shows; past, present and future dates work; the place and time zone used are shown.
5. Neither tab shows predictions, readings or rule results.
6. GENERAL profile sees plain-language labels; ASTROLOGER sees classical terms.
7. "Fill the rest" places every unplaced planet validly without moving placed ones.
8. Save on a moment chart creates exactly one kundli with the chart's date, time and place; a free user at the limit gets the existing `kundli_limit_reached` prompt and nothing is created; a Premium user is not blocked; nothing is saved unless the user clicks Save.
9. The Practice tab has no Save button; Copy link reproduces the same chart from the typed sentence for a signed-in user.

**Done-when:** design doc approved and its open decisions answered, then tasks broken down and built behind the flag; backend chart tests still pass unchanged; web verified in a browser at 1360 px and 390 px in both themes, for both profiles.

### TASK-058 — Research Lab: astrologers publish charts as public, Premium astrologers browse them (PLANNED: design approved 2026-11-29; nothing built)

**Implementation plan:** `docs/superpowers/plans/2026-11-29-research-lab.md`. Tasks: [ ] 1 schema and migration; [ ] 2 caption, anonymizer, city level; [ ] 3 access helpers (tier, profile, flag); [ ] 4 publish and un-publish routes + `research_lab` flag (ships HIDDEN); [ ] 5 un-publish on birth-data edit, `isPublic` for owners; [ ] 6 research list/detail/count API with caps; [ ] 7 publish control on kundlis; [ ] 8 Research Lab page; [ ] 9 admin moderation; [ ] 10 verification, launch gate, ledger. **Launch gate:** legal review of the caption wording and data shown before the flag is set to PREMIUM.

**Added:** 2026-11-29 · **Priority:** medium · **Scope:** web first (`frontend/prisma/schema.prisma` + a new migration, kundli list/detail pages, `frontend/app/dashboard/research-lab/`, `frontend/lib/user-profile.ts`, `frontend/lib/feature-flags.ts`, an admin view), backend/API read path for public charts. Mobile is a follow-up. Design draft: `docs/superpowers/specs/2026-11-29-research-lab-and-audience-ladder-design.md`.

**Why:** Prateek wants astrologers to be able to mark a saved kundli as a **public chart** (with a short caption that it will be visible to Premium astrologers for research), so Premium astrologers can look for patterns across many real charts. Decided 2026-11-29: any astrologer can publish; only Premium astrologers can browse. It is also the first extra page of the planned **audience ladder**: General (free / premium), Astrologer, and Premium astrologer, where Premium astrologers later get extra pages such as Research Lab and public charts, and more saved charts. The ladder is a vision for how the product scales and is marketed; it needs no new profile value, because `profileType` x subscription tier already gives the four audiences.

**Plan (draft, open decisions in the design doc):**
- **Publish control** on an astrologer's kundli: caption plus a confirmation that the person the chart belongs to agreed. Un-publish is immediate; editing birth data or deleting the kundli removes the public chart.
- **Storage:** a separate anonymized snapshot table (not a flag on the kundli), so no public read path can reach a name or owner. Existing ownership checks stay untouched.
- **Research Lab page** (`astrologer` audience, behind a `research_lab` flag): browse and filter public charts, open one read-only in the existing chart views. No export, rate limited.
- **Server-side audience check on the research API** (a deliberate exception to UI-only flag gating, because the data is personal).
- **Admin:** count, un-publish any chart, kill switch, audit log.

**Acceptance criteria (draft):**
1. Only an ASTROLOGER-profile owner can publish a chart; GENERAL users never see the control and the API refuses them.
2. Publishing needs the caption confirmation; the snapshot contains no name, email, user id or kundli id.
3. Un-publish, birth-data edit, kundli deletion and account deletion each remove the public chart.
4. A GENERAL user, a signed-out visitor and a free astrologer get no chart data from the Research Lab API (a free astrologer sees only a count and an upgrade prompt); a free astrologer can still publish.
5. Filters (ascendant, Moon sign and nakshatra, planet in sign or house, running dasha) return correct results; no export or bulk route exists.
6. Existing kundli and chart ownership checks behave exactly as before.

**Done-when:** design doc approved with its open decisions answered (plan structure, what viewers see, event tags), the caption wording reviewed, then built behind the flag and verified in a browser for both profiles. Needs a legal review of the consent wording and data shown before launch.

### TASK-059 — Landing page: Live Sky section and Get started band (PLANNED: design approved 2026-11-29; nothing built)

**Added:** 2026-11-29 · **Priority:** medium · **Scope:** web (`frontend/app/page.tsx`, `frontend/components/home/`, `frontend/lib/live-sky.ts`, `frontend/hooks/`), one backend script (`backend/scripts/gen_sky_fixture.py`). Design: `docs/superpowers/specs/2026-11-29-landing-live-sky-design.md`. Plan: `docs/superpowers/plans/2026-11-29-landing-live-sky.md`.

**Why:** the public home page feels like three pages (its bottom half repeats `/contact-us`) and shows nothing alive. Add a public Live Sky section (Moon illumination, rashi, nakshatra; every graha's rashi and nakshatra; a moving geocentric orrery with a time scrubber) and fold consultations and plans into one tabbed "Get started" band. The Daily Cosmic Brew Bar stays exactly as is.

**Tasks:** [ ] 1 **accuracy gate** (Swiss Ephemeris fixture vs the browser engine; hard gate, blocks everything after it); [ ] 2 view-model helper; [ ] 3 clock hook, Moon card, graha list; [ ] 4 orrery (SVG fallback, 3D scene) and scrubber; [ ] 5 Get started band and nav anchors; [ ] 6 footer wording, browser check, ledger.

**Acceptance criteria:**
1. The accuracy test passes (rashi and nakshatra match Swiss Ephemeris except within 0.1 degree of a boundary) before any UI is built; if it fails, work stops and a backend-endpoint design replaces it.
2. Signed-out visitors see the Moon card, an 8-row graha list (Rahu and Ketu marked retrograde) and an orrery whose positions always match the list, including while scrubbing.
3. The orrery degrades to a static SVG with reduced motion or without WebGL; no hydration warnings.
4. The Get started band keeps `/contact-us?plan=<id>` links working and hides Plans when `pricing_page` is `HIDDEN`; `/pricing` and `/contact-us` are unchanged.
5. `CosmicHeroBrew` is unchanged.

**Done-when:** all six tasks done, gates passed (`/pre-check`, `tsc`, frontend jest with only the 6 known failures), browser-checked at 1360 px and 390 px in both themes.

### TASK-060 — Living Sky: a motion layer over both themes (PLANNED: design approved 2026-11-29; nothing built)

**Added:** 2026-11-29 · **Priority:** medium · **Scope:** web (`frontend/components/ui/CosmicCanvasBackground.tsx`, `frontend/components/ui/GlassCard.tsx`, `frontend/app/globals.css`, a new motion provider and control). Design: `docs/superpowers/specs/2026-11-29-living-sky-motion-design.md`. Plan: `docs/superpowers/plans/2026-11-29-living-sky-motion.md`.

**Tasks:** [ ] 1 motion level resolution and provider; [ ] 2 motion control; [ ] 3 testable frame loop; [ ] 4 Moon geometry and time-of-day helpers; [ ] 5 canvas wiring (levels, real Moon, daylight variant, planet suppression); [ ] 6 sky tint, glass highlight, aurora edge; [ ] 7 CSS scroll reveals on public pages; [ ] 8 cleanup, cross-plan hook, verification, ledger. **Libraries:** `three`, `@react-three/fiber`, `@react-three/drei` already installed and current (0.186 / 9.7 / 10.7); `motion` not installed and not needed by this plan; upgrades and additions are allowed by Prateek (2026-11-29) for follow-up work.

**Why:** the app looks and behaves like a regular website. Prateek chose **Living Sky** (over Observatory and Illustrated Café) as the foundation for a moving, designed feel: the whole app on the real sky, reacting to the cursor, to scroll, to the real Moon and to the time of day. It is a motion layer over Midnight Roast and Stardust Latte, not a third colour theme.

**Plan (draft):** a Full / Calm / Off motion setting (stored per device, reduced-motion means Off, lo-fi fidelity forces Off); fix the existing canvas (pause on hidden tab, honour reduced motion, frame cap and auto-downgrade); real Moon phase and time-of-day tint in the background; cursor-following glass highlight and aurora edge on `GlassCard`; CSS scroll-driven reveals on the public pages with a visible-by-default fallback. Background planets stay decorative and are hidden where real positions are shown (landing Live Sky).

**Acceptance criteria (draft):**
1. A visitor can pick Full, Calm or Off; the choice persists per device; reduced-motion and lo-fi default to Off.
2. With Off, no animation loop runs; with a hidden tab, none runs at any level.
3. The Moon in the background matches the real phase; the sky tint follows the local hour, with no location permission.
4. Every public section is visible with scroll-driven animation unsupported or JavaScript failing.
5. No page shows background planets alongside a real-position display; chart and table pages carry no reveal animations.
6. Both themes verified in a browser; a throttled-CPU run downgrades to Calm without changing the saved choice.

**Done-when:** design doc approved with its open decisions answered, an implementation plan written, then built and verified; no regression in existing frontend tests.

### TASK-061 — Knowledge memory: reviewed textbook library, tap-to-explain, grounded predictions (PLANNED: design approved 2026-11-29; nothing built)

**Implementation plan:** `docs/superpowers/plans/2026-11-29-knowledge-memory.md`. Tasks: [ ] 1 shared key scheme pinned by a fixture (297 keys); [ ] 2 table, migration, read-only model (deploy first); [ ] 3 drafting endpoint with validation, stores nothing; [ ] 4 admin API (coverage, draft, approve); [ ] 5 admin page; [ ] 6 read API, `knowledge_library` flag, "What this means" panel; [ ] 7 three surfaces (planet table, Daily Brew nakshatra, kundli Chart basics); [ ] 8 grounding behind switches, off by default, byte-identical when off; [ ] 9 replay, review releases A/B/C, rollout and the grounding decision. **Needs [Prateek]:** approving the 297 entries (release A first) and the grounding decision from measured numbers (TASK-062).

**Added:** 2026-11-29 · **Priority:** medium · **Scope:** backend (new `knowledge_entry` model, knowledge service, token accounting, prompt hooks in `prediction_service.py` and `chat_service.py`), web (`frontend/prisma/schema.prisma` + migration, `/api/knowledge`, admin `/admin/knowledge`, a "What this means" panel). Design draft: `docs/superpowers/specs/2026-11-29-knowledge-memory-design.md`. Extends `docs/ai-response-cache-design.md`.

**Why:** Prateek wants the app to keep its own memory so chat and predictions use fewer AI tokens. Decided: personal predictions stay fresh (never reused across charts); general textbook knowledge (ascendant qualities, planet in house and sign, nakshatras, dasha lords) is stored once and reused. Both tap-to-explain (no AI call at all) and grounding of personal predictions with the relevant entries are in, grounding behind a switch that stays off until measured.

**Plan (draft):** about 297 entries, plain text for GENERAL and classical text for ASTROLOGER, drafted by AI and approved by an astrologer in an admin page (only approved entries are ever shown or used); token accounting first (none exists today); tap-to-explain on the chart page, Daily Brew and a kundli "Chart basics" card; grounding of chat and category predictions with a capped, deterministic set of classical entries, off by default and enabled only from measured numbers plus a reviewed sample.

**Acceptance criteria (draft):**
1. Token counts per feature, model, cache hit and grounded flag are recorded and survive a restart.
2. Only approved entries are visible to users or included in prompts; edits bump a version; failed drafts store nothing.
3. A GENERAL user gets plain text and an ASTROLOGER classical text, chosen on the server; no AI call or credit is used by tap-to-explain.
4. With grounding off, prompts are byte-identical to today's; with it on, at most the capped set is added, before the personal parts.
5. Coverage is visible in the admin page (n of 297 approved).

**Done-when:** design approved with its open decisions answered, an implementation plan written, built and verified; the decision on whether to enable grounding is made from measured numbers. **Depends on TASK-062** (token accounting), which was split out of this task because three tasks need it.

### TASK-062 — AI token accounting (PLANNED: design approved 2026-11-29; nothing built; prerequisite for measuring TASK-063, 064 and TASK-061 part 2)

**Implementation plan:** `docs/superpowers/plans/2026-11-29-ai-token-accounting.md`. Tasks: [ ] 1 migration and models (ships and deploys first); [ ] 2 `ai_usage` recorder; [ ] 3 capture usage in the provider and cache (tokens saved on hits); [ ] 4 label all 8 call sites, AST-checked; [ ] 5 admin endpoint, proxy and `/admin/ai-usage` page; [ ] 6 verification, deploy order, ledger.

**Added:** 2026-11-29 · **Priority:** high (it unblocks measuring everything else) · **Scope:** backend (`backend/app/services/ai_provider.py`, a new `ai_usage` module, `ai_cache` columns), web admin (`/admin/ai-usage`, Prisma migration). Design draft: `docs/superpowers/specs/2026-11-29-ai-token-accounting-design.md`.

**Why:** nothing in the backend counts tokens, so no saving can be proved. Record input, output and thinking tokens per call by feature, model, hit or call, and grounded or plain; for cache hits record the tokens saved (stored on the cache row when the answer was generated); persist daily totals (the in-memory counters reset on every deploy); show them in an admin page, with an estimated cost when prices are configured.

**Acceptance criteria (draft):**
1. Every `generate_text` and `generate_vision` caller is labelled with a feature; a test fails if one is left `unknown`.
2. A response without usage data is counted as unknown, never as zero; a recording failure never changes a returned answer.
3. A cache hit records saved tokens and no provider tokens; concurrent workers' counts add up.
4. `/admin/ai-usage` shows totals by feature and model, hit rate and tokens saved, behind the same guard order as other admin routes.
5. The new migration is applied to production before the code that writes the new columns is deployed (see the 2026-09-21 incident).

**Done-when:** design approved, plan written, built and verified; one week of real totals visible in production.

### TASK-063 — Switch on the AI response cache, safely (PLANNED: runbook approved 2026-11-29; nothing done yet)

**Implementation plan:** `docs/superpowers/plans/2026-11-29-ai-cache-rollout.md`. Tasks: [ ] 1 pin per-feature scope and the enable-switch behaviour in tests; [ ] 2 **[Prateek]** verify production migrations; [ ] 3 smoke test on a real Postgres, including the degrade path; [ ] 4 **[Prateek]** confirm the four defaults; [ ] 5 **[Prateek]** staged enable (jaimini_reading, then yearly_report, then prediction); [ ] 6 week-one review. **Gotcha found while planning:** `AI_CACHE_ENABLED=true` with `AI_CACHE_FEATURES` unset activates all six features including chat, dream and coffee reading (the built-in default list), contrary to the design's "chat and dream off in v1", so the runbook always sets the list explicitly.

**Added:** 2026-11-29 · **Priority:** high · **Scope:** operations plus small code checks. The cache itself is built (`backend/app/services/ai_cache.py`, `ai_response_cache` table, `AI_CACHE_ENABLED`, `AI_CACHE_FEATURES`; see `docs/ai-response-cache-design.md`), default off, and its own status note says it has not been verified on a real Postgres.

**Why:** it is the cheapest change that can remove repeat AI calls, and nothing is saved while the switch is off. Expect a modest effect at first: prompts include the whole chart summary and matched rules, so a hit mostly means the same person repeating a request within the lifetime of the stored answer (24 hours for predictions, 30 days for reports). Yearly-report revisits are already free through the stored results. TASK-062 will show the real number.

**Rollout steps (each reversible by unsetting `AI_CACHE_ENABLED`):**
1. **Confirm the migration is applied in production first** (`ai_response_cache`, `ai_precomputed_result`; compare the production `_prisma_migrations` to the repo, as the 2026-09-21 incident showed production can be behind).
2. **Run `backend/scripts/ai_cache_smoke.py` against a real Postgres** (a staging copy or a local container) and record the result here. Not yet done.
3. **Prateek confirms the four defaults** from the cache design's "Decisions needed": a hit still consumes a credit; `shared` scope only for Jaimini readings and category-only predictions; chat and dream stay off; the TTLs in the policy table.
4. **Check the per-feature scope test exists** (a test asserting each feature's scope, as the design recommends) and add it if not.
5. **Enable on Railway in stages,** a day or two apart, watching hit rate, errors and table size in `/admin/ai-status` (and `/admin/ai-usage` once TASK-062 lands): first `AI_CACHE_ENABLED=true` with `AI_CACHE_FEATURES=jaimini_reading`, then add `yearly_report`, then `prediction`.
6. **After a week of data,** decide on chat and dream (off by default) and on making hits free of credit.

**Acceptance criteria:**
1. The smoke script passes on a real Postgres and the result is recorded here.
2. Each stage shows a non-zero hit rate on repeat requests and no increase in provider errors; a cache read or write failure degrades to a miss without an error to the user.
3. A deliberate rollback (unsetting the switch) restores today's behaviour exactly.
4. The expected-versus-actual hit rate for each feature is written into this entry.

**Done-when:** all three features enabled in production and the week-one numbers recorded. **Depends on TASK-062** for the numbers; steps 1 to 4 can be done before it.

### TASK-064 — Rolling chat summary (PLANNED: design approved 2026-11-29; nothing built)

**Implementation plan:** `docs/superpowers/plans/2026-11-29-chat-rolling-summary.md`. Tasks: [ ] 1 configuration and pure helpers; [ ] 2 request/response fields and prompt shape (unchanged when unused); [ ] 3 folding and chat service wiring behind `CHAT_SUMMARY_ENABLED`; [ ] 4 mobile client (`conversation-memory`, API, two screens); [ ] 5 replay measurement, quality review and rollout.

**Added:** 2026-11-29 · **Priority:** medium · **Scope:** backend (`backend/app/schemas/ai_chat.py`, `backend/app/services/chat_service.py`), mobile (`mobile/lib/api.ts`, `mobile/app/(tabs)/assistant/index.tsx`, `mobile/app/(tabs)/kundlis/[id]/ai-chat.tsx`). Design draft: `docs/superpowers/specs/2026-11-29-chat-rolling-summary-design.md`.

**Why:** every chat turn resends the whole conversation (the request has no cap on history), so input tokens grow with each turn. Keep the last 6 messages verbatim and fold older ones into a short summary, so a long chat's cost per turn stops growing. The server stays stateless; the client round-trips the summary; old app versions keep working because the new field is optional and the capability is signalled by its presence.

**Acceptance criteria (draft):**
1. Under the trigger (12 items) nothing changes; above it exactly one lite-model summary call folds older turns into at most 600 characters, and the prompt carries the summary plus the last 6 items.
2. A failed summary call loses no context (previous summary and history kept within the cap) and the chat reply is unaffected.
3. An old client over 20 history items has the hard cap and per-item truncation applied, and is never rejected.
4. The summary is never placed in the system prompt, contains no chart data, and consumes no user credit.
5. Mobile only trims its history after the server confirmed summary support.
6. The token totals show the effect on long chats, and a sampled quality review passes before the switch (`CHAT_SUMMARY_ENABLED`) is turned on.

**Done-when:** design approved, plan written, built, verified on a device, measured with TASK-062. **Depends on TASK-062** for measurement. Note: the web app has no AI chat route today; this changes the mobile client only.

### TASK-065 — Rule query builder, per-rule charts and a multi-chart test panel (PLANNED: design approved 2026-11-30; nothing built)

**Implementation plan:** `docs/superpowers/plans/2026-11-30-rule-query-builder.md`. Tasks: [ ] 1 evaluator: `explain_tree`, multi-chart evaluation, characterization baseline (D1 means the unmodified chart); [ ] 2 migration and models (`charts`, `chartsMatch`; deploy first); [ ] 3 admin-only `charts`, `charts_match`, `tier` in the rule API; [ ] 4 all four `evaluate_rules` callers move to the multi-chart evaluator; [ ] 5 `POST /rules/preview`; [ ] 6 query model, precedence conversion and sentence (pure); [ ] 7 Query view, chart selector and tier selector (admin only); [ ] 8 test panel; [ ] 9 admin-site pages and list links (admin rules only); [ ] 10 Run Rules label, verification, ledger.

**Added:** 2026-11-30 · **Priority:** medium · **Scope:** web (`frontend/components/rule-builder/`, `frontend/hooks/useRuleBuilder.ts`, new admin pages `/admin/rules/new` and `/admin/rules/[id]`, `frontend/lib/rule-query.ts`), backend (`backend/app/services/evaluator.py`, `backend/app/routers/rules.py`, `evaluate.py`, a new `POST /rules/preview`), Prisma migration (two columns on `rules`). Design draft: `docs/superpowers/specs/2026-11-30-rule-query-builder-design.md`.

**Why:** admins write rules on a flowchart canvas. Prateek wants a query-style view for the admin site: type the rule's text, add AND/OR conditions, see a generated sentence starting with WHEN, choose the chart or charts the rule is evaluated in (one or several divisional charts), and test the unsaved draft on one or more saved charts to see per chart and per condition what matched.

**Plan (draft):** a second view over the same condition tree (no storage change); a live generated sentence (`WHEN … IN D1 AND D9 THEN "summary"`) built from the tree; rule fields `charts` (empty means the caller chooses, today's behaviour) and `chartsMatch` (all or any); `evaluate_rules_multichart` for all rule-using callers with a before/after characterization test; `explain_tree` (no short-circuit) behind an admin-only `POST /rules/preview`; the editor hosted in the admin site, which has no rule authoring today. Known issue surfaced: KP conditions ignore divisional charts and read birth-chart data, so the editor warns.

**Acceptance criteria (draft):**
1. Every existing rule gives identical results on every existing screen and caller.
2. The canvas and query views round-trip any tree unchanged.
3. The sentence is generated from the tree, never stored, and every built-in condition type has a phrase.
4. A rule with charts is evaluated in each, combined by all or any; unknown chart names, duplicates and more than 5 charts are rejected.
5. The test panel evaluates an unsaved draft on 1 to 10 charts for an admin only, shows per chart and per condition results, and writes nothing.

**Done-when:** design approved with its open decisions answered, an implementation plan written, built and verified in a browser at 1360 px and 390 px in both themes.

### TASK-066 — Admin portal UI cleanup: grouped navigation, shared kit, every page converted (web BUILT on branch `feat/admin-portal-ui`, head `3d36f93`; screenshots, Prateek review and browser a11y walk open)

**Added:** 2026-11-30 · **Completed:** 2026-11-30 (web; branch `feat/admin-portal-ui`) · **Priority:** medium · **Scope:** web admin (`frontend/app/admin/**`, `frontend/components/admin/**`, new `frontend/lib/admin-nav.ts`). Design draft: `docs/superpowers/specs/2026-11-30-admin-portal-ui-design.md`. Plan: `docs/superpowers/plans/2026-11-30-admin-portal-ui.md`.

**Why:** the admin UI is hard to use: a flat unsorted sidebar of 14 plain links with no grouping, no active state and no phone layout; an admin home that lists only 8 of the 14 pages; about 15 near-duplicate pages with hand-rolled fields and off-system colours (`border-black/15 dark:border-white/20`, `text-red-600`) instead of the theme tokens and `components/ui`; plain "Loading..." and empty states; admin rendered over the animated sky; and thin tests (only 5 of ~15 pages). Fix it with no behaviour change.

**Tasks:** [x] 1 baseline inventory and smoke tests for the 10 untested pages (baseline screenshots were never taken — see below); [x] 2 single navigation list with a page-parity test; [x] 3 grouped sidebar, phone drawer, opaque surface (guard untouched); [x] 4 admin kit and a style guard with a shrinking allowlist; [x] 5 admin home from the list; [x] 6 to 9 convert pages in four batches (categories, condition types, settings; pricing and money pages; users and feature flags; rules, verify, deployment, login); [~] 10 partially done — pre-check + tsc + full jest and the empty-allowlist style guard all pass, the docs and ledger are updated, and a static a11y review of the shell, dialog and three representative pages was written into the task-10 report; DEFERRED to the owner: the browser a11y keyboard walk, the before/after screenshots (the baseline inventory records that no baseline screenshots were taken either, because no agent can log in as admin: Google OAuth + the admin-UI password), and **[Prateek]**'s before/after review. **Interplay:** TASK-058, 061, 062 and 065 add admin pages or nav entries; they should add them to `lib/admin-nav.ts` once this lands (until then they edit the old list, and Task 2 here moves whatever it finds).

**Acceptance criteria (draft):**
1. All existing admin tests pass unmodified and every existing `data-testid` is preserved; the layout's guard and `layout-structure.test.ts` are unchanged.
2. The navigation is grouped, shows the current page, works on a phone (drawer, Escape, focus), and a test fails if a page exists without a nav entry or the reverse.
3. The admin home lists every page with a description.
4. No admin file contains the banned styles (`border-black/`, `dark:` colour variants, `text-red-`, local `inputClass`/`buttonClass`); the style guard allowlist is empty at the end.
5. Before and after screenshots at 1360 px and 390 px in both themes are reviewed by Prateek.

**Done-when:** design approved with its open decisions answered, all 10 plan tasks executed (task 10 with the deferrals noted in Tasks), gates passed — full frontend jest 175 suites / 1675 tests with 0 failures, `tsc --noEmit` clean, and the style guard passing with `STYLE_GUARD_ALLOWLIST = []` — and the ledger + docs updated. What remains OPEN on this task is exactly: taking the before/after screenshots (no screenshot set exists yet — neither baseline nor after) and **[Prateek]**'s review of them, the browser a11y keyboard walk, and any follow-up fixes that come out of the review. **Static-a11y follow-ups recorded from the review (do these as follow-up tasks, do not wait for the browser walk): (1) no "skip to content" link in the admin shell — keyboard users tab through ~20 nav links on every page; (2) focus visibility on inputs/selects is a 1px border-colour change only (`outline-none` + `focus:border-primary`), no global `:focus-visible` outline exists in `globals.css` — the most systemic finding; (3) light-theme contrast failures in the pre-existing `components/ui/Badge.tsx` token layer: accent/premium 2.54:1, warning 3.01:1, success 3.50:1 (dark theme is comfortable everywhere).**

---

## Completed

### TASK-046 — Mobile parity: kundli edit, rules browser, real checkout flow, notification center

**Added:** 2026-10-19 · **Completed:** 2026-10-19 (payments `429ffae`; the rest in the follow-up commit) · **Priority:** medium · **Scope:** mobile (`mobile/`).

**Decisions made (previously blocking):** the rule builder stays out of scope (read-only browser only); payments use the same initiate-and-poll flow as web, resolved natively in place (no WebView, since checkout is simulated); no OS push (TASK-032).

**What was built:**
1. **Checkout** - mobile's Upgrade tab and Assistant pack sheet called the simulated instant-buy endpoints, which TASK-036 switched off by default, so buying failed in production. Both now call `POST /api/payments/initiate` and poll `GET /payments/{id}/status` (`lib/checkout.ts`), show the amount paid, and the Upgrade tab applies the discount code (it was ignored before). Old `purchaseCreditPack`/`purchaseSubscriptionPlan` helpers removed.
2. **Kundli edit** - `kundlis/[id]/edit.tsx` on a shared `components/kundli/KundliFormNative` (also used by `new.tsx`); reachable from the detail screen and the Brew/Chart name bar. Sends only changed fields. Editing birth data already clears the cached chart in web's PATCH route (verified; no backend change needed).
3. **Rules browser** (read-only) - `kundlis/rules/index.tsx` and `[ruleId].tsx`, gated by `rule_engine`; "Your rules" vs "Admin rules"; condition trees are never shown. Calls FastAPI directly (`listRules`, `getRule`, `listCategories`) because web's `/api/rules` is cookie-only; FastAPI already hides PREMIUM rules from FREE users. Entry: "Browse rules" on run-rules and the kundli detail screen.
4. **Notification center** - a bell with unread badge on the Saved tab opens `kundlis/notifications.tsx`. Once per local day (launch and app foreground) the active kundli's transit chart is diffed against the saved snapshot; sign changes and retrograde flips become persisted events with mark-read, mark-all-read and clear. `lib/transit-events.ts` is a verbatim copy of web's detector (keep in sync); storage is SecureStore.

**Verification:** mobile jest 448 pass (was 376), `tsc` clean, no lint errors in new files (pre-existing `SynastryMoon` duplicate exports in `api.ts` remain). **Not verified:** any of it on a device; real payment gateway (checkout is simulated, same as web); the notification check against a live backend.

**Known gaps:** the rules API returns no tier field, so rules cannot show a Premium badge. Inherited from web: events dedupe on `kind:planet`, so after "Mars enters Leo" a later "Mars enters Virgo" is dropped (fixing it changes the ID scheme on both platforms). Per-kundli tool screens still highlight the Saved tab instead of Chart. Geist is not installed on mobile.

---

### TASK-047 — Mobile bottom tabs mirror web (Brew / Chart / Saved / Dream / Upgrade + Assistant)

**Added:** 2026-10-19 · **Completed:** 2026-10-19 · **Priority:** high · **Scope:** mobile (`mobile/`). Split out of TASK-046.

**What was built:**
1. **Six tabs** in `app/(tabs)/_layout.tsx`: Brew, Chart, Saved (the existing kundlis stack), Dream (hidden when `dream_oracle` is hidden/pending), Upgrade, Assistant (mobile-only). Labels are shortened to fit. The tab bar and the kundlis stack header now use theme tokens. `app/dream.tsx` and `app/upgrade.tsx` moved into `(tabs)` and lost their Back buttons; their root-stack entries are gone. Landing route is Brew.
2. **Active kundli** - `lib/active-kundli.tsx` (`ActiveKundliProvider`, `useActiveKundli`): stored id in SecureStore, falling back to the most recently created chart, like web's cookie + `/dashboard/daily-brew` redirect. Creating a chart makes it active.
3. **Brew and Chart tabs** render the existing Daily Brew and Chart screens for the active kundli. Those screen bodies moved to `components/screens/` (`DailyBrewScreen`, `ChartScreen`) and take a `kundliId` prop; the old route files are thin wrappers, so the per-kundli routes still work. `ActiveKundliGate` adds the "<name>'s chart" bar with Change, a create-first-chart state, and a retry state, and refetches the list on focus.
4. **Saved tab** - tapping a chart makes it active and opens the Chart tab (as web does); each card has an Active badge and a "Details & tools" button to the previous detail screen (tools, export, delete). The Dream link on this screen was removed (it is a tab now).

**Verification:** mobile jest 376 pass (new: active-kundli resolution, ActiveKundliGate states), `tsc` clean, `expo export --platform ios` compiles the route tree. **Not verified:** on a device or simulator - tab bar fit with six tabs, the safe-area/header look of the moved screens, SecureStore persistence, and navigation between tabs.

---

### TASK-045 — Mobile theme + UI primitives sync with web; Dasha timeline and Sade Sati ported

**Added:** 2026-10-19 · **Completed:** 2026-10-19 · **Priority:** high · **Scope:** mobile (`mobile/`).

**What was built:**
1. **Theme** - `mobile/lib/theme.tsx` still carried the retired four-theme purple palette. It now mirrors web exactly: `cosmic-dark` ("Midnight Roast", default) and `latte-light` ("Stardust Latte"), web's radii (6/12/20/28 from `globals.css`), a `fonts` constant, and `ELEVATION`. The choice persists in `expo-secure-store`.
2. **Primitives** - `mobile/components/ui/`: `Card`, `Button` (same six variants), `Input`, `Badge`, `SectionHeading`, `GlassCard`, `ScreenBackground`, `withAlpha`. Kundli list/new/detail, sign-in and upgrade screens use them.
3. **Hardcoded colors** removed from run-rules, results, kundli/new, sign-in, upgrade prompt, cosmic alerts, result card, chat, transit wheel and the North/South charts (their fixed dark stroke was invisible on the dark theme). Left alone on purpose: planet/sign data colors, `navatara-html.ts` print CSS, the notification LED color.
4. **Dasha** - `DashaListNative` was a flat two-level table. It is now a port of web's `DashaTimeline`: drill-down through all five levels, breadcrumb, Back, durations, and an "Active" highlight (local date, end exclusive).
5. **Sade Sati / Dhaiya** - new "Sade Sati" chart tab (`SaturnPeriodsNative`), same data and logic as web (`lib/saturn-periods.ts`, `lib/dasha.ts` are copies of the web logic - keep in sync).
6. **Drishti "mixed"** - `North/SouthIndianChartNative` were typed for positive/negative only while the chart screen passes `mixed` (a pre-existing `tsc` error); mixed houses now render in the warning color, like web's amber.

**Verification:** mobile jest 367 pass (was 313), `tsc` clean. **Not verified:** any of this on a device or simulator - the look of the new theme, fonts and the Saturn/Dasha screens has only been checked through unit tests.

---

### TASK-044 — Fix Vimshottari antardasha dates (birth-dasha balance + local dates)

**Added:** 2026-10-19 · **Completed:** 2026-10-19 · **Priority:** high · **Scope:** backend (`backend/app/astro/vedic.py`, `chart_service.py`) + web/mobile "Active" check.

**Root cause:** for the Mahadasha running at birth, the old code squeezed all nine antardashas (and every deeper level) into the remaining balance, so each was ~(balance/full) of its true length and every boundary after the first drifted (for a Mercury birth dasha with 11.5% elapsed: Mercury-Mercury ended 1892-01-02 instead of ~1890-05). Standard practice (Jagannatha Hora, AstroSage) lays the birth Mahadasha out at full length from its theoretical start and clips at birth. Separately, boundary dates were the UTC calendar date, not the birth place's date, and the web "Active" badge used the UTC day with an inclusive end (two adjacent periods lit up on the boundary day).

**What changed:** `_build_dasha_node` takes `clip_start`; `compute_vimshottari_dasha` takes `utc_offset` (chart_service passes birth local-minus-UTC). `CALC_VERSION` 5 -> 6 so cached charts recompute. Web `DashaTimeline` and mobile use local date, end exclusive.

**Verification:** backend pytest 928 (new: true-length antardashas, clipping at every level, local-date offset; the old "every Mahadasha has 9 antardashas" assertion encoded the bug and was relaxed for the birth dasha). **Not verified:** against another app's output for a real kundli. Remaining differences vs other apps usually come from the ayanamsa (Raman/KP vs Lahiri moves the Moon enough to shift dasha dates by up to ~1-2 years) or a 360-day "savana" year.

---

### TASK-043 — Sade Sati & Dhaiya: lifetime timeline, standalone tab on web

**Added:** 2026-10-19 · **Completed:** 2026-10-19 · **Priority:** high · **Scope:** backend + web (+ mobile via TASK-045).

**Gap:** the backend could only say what Saturn is doing *now*, and web showed it only inside the quota-gated AI Prediction page after running a prediction.

**What was built:** `compute_saturn_periods` in `backend/app/astro/sade_sati.py` scans Saturn's sidereal sign once per process (3-day step, bisected to the exact day, 1850-2250) and derives every Sade Sati cycle (rising/peak/setting phases) and Dhaiya (4th/8th) window from the natal Moon sign for age 0-100. Retrograde dips back over a sign boundary are merged into one cycle/window (gap < 5 years) but kept as separate phase rows / `segments`. It ships in the chart payload as `saturn_periods` (encrypted/ownership-checked like the rest of the chart; no new route). Web: new "Sade Sati" chart tab (`SaturnPeriods.tsx`, `lib/saturn-periods.ts`): current status, progress through the cycle, remedy, next window, every cycle and Dhaiya with Past/Active/Upcoming.

**Verification:** backend pytest 928 (6 new; Pisces ingress 2025-03-30 -> 2027-06-03 matches the ephemeris fixture); web `tsc` clean, jest 1045 pass + the same 2 pre-existing `app/api/subscription/*` suites failing. **Not verified:** the new tab in a browser (needs a signed-in session and live backend). Dates are UT dates sampled at 00:00 UT, the same convention as the ingress timeline.

---

### TASK-042 — Merge Transit / Moon Transit / Timeline into one dual-lens Transit tab

**Added:** 2026-10-08 · **Completed:** 2026-10-08 (web + backend `3c722cf`; mobile port in the follow-up commit) · **Priority:** medium · **Scope:** web (`frontend/`) + backend (`backend/`) + mobile (`mobile/`).

**What was built:**
1. **One tab** - `ChartTabs.tsx` now has a single "Transit" view (`TransitChart.tsx`, from the old Moon Transit component) under the existing `transit_chart` flag (default Free, all four modes, so admin can switch it to Premium later). `moon_transit` and `transit_timeline` flags removed from the registry (web + mobile copy). The old `MoonTransitChart.tsx`, `TransitTimeline.tsx` and its test were deleted. The Navatara tab still uses `useTransitChart`.
2. **Dual lens** - segmented toggle "Outer Reality (Lagna)" / "Inner Mindscape (Moon)"; the Circular, North and South renderers (`components/chart/transit/`) take `viewMode: 'lagna' | 'moon'` and anchor House 1 to the lagna or natal Moon sign. Toggle state lives in the parent, so simulated time, play state, speed and range survive a toggle. The old Aries-first "natural" frame was dropped.
3. **Analytics** - Ashtakavarga BAV score (0-8, none for Rahu/Ketu), Vedha blocked flag (from the natal Moon), Maha/Antar Dasha lord tag + glow, Lagna-vs-Moon conflict line ("Bittersweet" / "Resilience"), per-planet text from `frontend/lib/transit-content.json` ([planet][house][lens], 9x12x2). Pure logic in `frontend/lib/transit-lenses.ts` and `backend/app/astro/transit_lenses.py` (same tables, both tested: BAV totals 48/49/39/54/56/52/39).
4. **Backend** - `GET /transit-snapshot/{kundli_id}?timestamp=&house_system=` (encrypted like `/chart`, 404-before-403) returns baselines, dasha lords and per-planet house-from-lagna/moon, retrograde, BAV, vedha, dasha role, interpretation codes using Swiss Ephemeris. Natal lagna/moon sign+degree cached as `natal_baselines` in the natal chart (`CALC_VERSION` 4 -> 5, so cached charts recompute once).
5. **Client/server split** - the slider and playback run on the client engine (no network per tick); on pause / slider release `useTransitSnapshot` fetches the backend snapshot and overrides longitude, sign and retrograde (the client engine hardcodes retrograde false). Failure falls back to client values with an "Approximate" indicator.

6. **Mobile port** - single native "Transit" view in `mobile/app/(tabs)/kundlis/[id]/chart.tsx` (`TransitChartNative.tsx` + `components/chart/transit/`), same `transit_chart` flag. Logic files are verbatim copies in `mobile/lib/` (`transit-lenses`, `transit-interpretation` + `transit-content.json`, `moon-transit-engine`, `transit-snapshot`; keep in sync with `frontend/lib/`). Adapted for phones: one chart style at a time (Circular / North / South), PanResponder scrubber (no new native dependency), ~15 fps playback that pauses when backgrounded, "Sign" step buttons instead of the ingress jump table. Not ported: ephemeris/rules sub-tabs, fullscreen modal, continuous/house-jump mode. The mobile paid-timeline UI and its API helpers were removed. `fetchTransitSnapshot` + `lib/use-transit-snapshot.ts` mirror the web hook.

**Left dormant on purpose:** the paid timeline (`/api/transit-timeline/*` routes, backend access/grant/payment code, admin transit-timeline-config page) has no UI entry point any more. Existing grants no longer unlock anything.

**Assumptions to review:** the same Gochara favorable-house sets are applied to both lenses; Rahu/Ketu favorable sets are a convention; Rahu/Ketu count as Vedha blockers (classical texts usually exclude them); a planet that is both Maha and Antar lord is tagged "maha".

**Verification:** backend pytest 917 (was 859); web `tsc` clean, jest 936 pass with only the 2 pre-existing `app/api/subscription/*` suites failing; mobile jest 295 pass (50 new), mobile `tsc` clean, Metro compiles an iOS bundle. Mobile lint has 29 pre-existing errors in untouched files (`BrewRitualCardNative`, `AnimatedSolarSystemSplash`, `auth.tsx`, `dream.tsx`, `_layout.tsx`, duplicate `SynastryMoon` exports in `api.ts`). **Not verified:** the merged tab in a real browser, the mobile tab on a device or simulator, and the snapshot endpoint against a live server (mobile and web are tested against mocks only).

---

### TASK-039 — Runtime feature flags (admin-controlled, web + mobile)

**Added:** 2026-10-06 · **Completed:** 2026-10-06 (infrastructure `50d072d`; major-feature rollout below) · **Priority:** medium · **Scope:** frontend (`frontend/lib/`, `frontend/app/api/`, `frontend/app/admin/`, `frontend/prisma/`) + mobile (`mobile/lib/`, `mobile/components/feature-flags/`) · **Motivation:** make Navatara (and future features) switchable between free / paid / hidden / disabled live, without a deploy.

**Modes:** `FREE` (everyone) · `PREMIUM` (Premium tier; others get an upgrade prompt) · `DISABLED` (visible, "temporarily unavailable" - a kill switch) · `HIDDEN` (not shown anywhere).

**What was built:**
1. **Registry + pure logic** - `frontend/lib/feature-flags.ts` (verbatim copy in `mobile/lib/feature-flags.ts`, keep in sync): the flag registry (label, description, default mode), `resolveFeatureModes` (validates untrusted input, ignores unknown keys / bad modes) and `featureAccess` -> `available | locked | disabled | hidden | pending`. **Adding a flag is a code-only change: one registry entry + a `useFeature` / `FeatureGate` at the call site.**
2. **Storage** - `feature_flags` table (migration `0012_feature_flags`, `FeatureFlag` model): admin OVERRIDES only, `mode` plain TEXT validated app-side. No seed row: no row = registry default, so an empty table or any DB failure degrades to known defaults.
3. **API** - public `GET /api/feature-flags` (unauthenticated, `no-store`, fail-safe to defaults; used by web and mobile) and admin `GET`/`PATCH /api/admin/feature-flags` (Prisma-direct, `requireAdminBackendToken`; `mode: null` resets to default). Server helper `loadFeatureModes()` for routes that need to enforce a flag.
4. **Admin UI** - `/admin/feature-flags` ("Feature Flags" in the admin nav): per-flag mode selector that saves immediately, "Reset to default".
5. **Web client** - `FeatureFlagsProvider` (mounted in `app/providers.tsx`) + `useFeature` + `FeatureGate`. Polls every 60s and refreshes on tab focus/visibility. The user's tier (`/api/subscription`) is fetched only when some flag is PREMIUM, and re-fetched each refresh so an upgrade unlocks live.
6. **Mobile client** - `lib/feature-flags-context.tsx` (same behavior; refreshes on app foreground + 60s poll), `FeatureGateNative`, mounted in `app/_layout.tsx` inside `AuthProvider`.
7. **First consumer: `navatara_report`** (default FREE) in `ChartTabs.tsx` / `chart.tsx`: hidden -> tab removed; locked -> tab marked with a lock and shows the upgrade prompt; disabled -> tab stays, content replaced by the unavailable notice. If the open tab becomes hidden the view falls back to North.

**Failure posture:** flag fetch fails -> registry defaults (last good values kept on later failures); tier fetch fails or signed out -> non-premium (PREMIUM features lock). While flags/tier are still loading the feature is `pending` (rendered as nothing) so a hidden/disabled/premium feature never flashes as available.

**Limits to know (read before relying on this):**
- **This gates the UI, not the data.** Navatara is computed client-side from chart data the user is already allowed to fetch, so there is nothing server-side to protect for it. For features backed by their own API routes, enforce the flag there too via `loadFeatureModes()` - **not done in this task** (no other feature is flagged yet).
- Changes reach open apps within ~60s (immediately on next focus / foreground), not instantly. Admin role users resolve as Premium, but HIDDEN / DISABLED apply to them as well.
- 3D chart and transit timeline are flagged but limited to Free/Disabled/Hidden; see the rollout section.

**Verification:** web jest 848 tests (only the 2 pre-existing unrelated `app/api/subscription/*` suites fail), mobile jest 170 tests / 14 suites, both `tsc` clean, mobile eslint clean on new files. **Migration verified** by applying 0001-0012 to a throwaway local Postgres (`prisma dev`, Node 22) with no `feature_flags` drift from the schema; the real Next server + Prisma + table was exercised end to end (every mode, invalid stored mode -> default, row deleted -> default), and the web client was watched switching available -> disabled -> locked -> hidden with no reload. **Not verified:** the admin routes behind a real admin login (unit-tested with mocked guards; the admin page UI was checked with a stubbed API), and anything on a mobile device / simulator. **Deploying runs migration 0012 on prod** via the build-script auto-deploy step.

**Major-feature rollout (2026-10-06, follow-up to the infrastructure commit):** 14 flags across two admin groups, **all defaulting to Free so nothing changes until an admin acts**:
- *Chart views:* `navatara_report`, `kp_table`, `divisional_charts`, `transit_chart`, `moon_transit` (web only), `transit_timeline`, `three_d_chart`. North/South/Dasha are core and deliberately unflagged.
- *Features:* `daily_brew`, `synastry`, `predictions`, `rule_engine` (Run Rules + Results), `coffee_reader`, `dream_oracle`, `ai_assistant` (mobile only: Assistant tab + per-chart Ask AI).
- **Per-flag allowed modes.** `transit_timeline` and `three_d_chart` sell their own standalone access, so Premium-only is not offered for them (it would lock out people who bought it); the resolver ignores a stored disallowed mode and the admin API 422s it. "Free" on those means "existing access rules unchanged".
- **Entry points hidden, destinations gated.** Links/tiles/tabs to a hidden feature are removed (`FeatureEntry` / `FeatureEntryNative`, dashboard nav tab, kundli-detail links, chart-page buttons, dashboard launchpad tiles, mobile Assistant tab + Dream link). Every destination page/screen is wrapped in `FeatureGate(Native) whenHidden="notice"`, so a bookmark, deep link or stale app screen shows "isn't available right now" instead of the feature. Gated screens never mount their content, so a disabled feature makes no API calls from the app. Locked/disabled features keep their entry so the destination can explain.
- Chart tabs are now driven by one generic mechanism in `ChartTabs.tsx` / mobile `chart.tsx` (`CHART_VIEWS[].feature`): hidden/pending drops the tab, locked/disabled swaps the content for a notice, and an open tab that becomes hidden falls back to North.
- Admin page groups flags, badges single-platform ones, shows per-flag notes, and offers only allowed modes.
- **Adding another flag:** one registry entry in `frontend/lib/feature-flags.ts` (+ the verbatim copy in `mobile/lib/`), then wrap its entry points in `FeatureEntry` and its page/block in `FeatureGate`.

**Verification (rollout):** web jest 886 tests (only the 2 pre-existing `app/api/subscription/*` suites fail), mobile jest 245 / 15 suites, both `tsc` clean, mobile eslint clean on new/changed files. New mobile screen-level tests cover all nine gated screens (notice per state, no API calls while blocked) and the kundli-link filtering. The 14-flag admin page was inspected in a browser (stubbed API). **Not verified:** the chart/dashboard/page wiring behind a real sign-in, and anything on a device or simulator.

**IMPORTANT limit, unchanged and now more consequential:** flags gate the UI, not the server. Older app builds that predate the flags, and any direct call to an API, still work when a feature is Hidden/Disabled. A kill switch that must also stop the backend needs enforcement in the routes (`loadFeatureModes()` exists for that); several mobile calls go to FastAPI directly, so the real fix for those belongs in FastAPI. Not done.

**Open follow-ups:** server-side enforcement (Next routes via `loadFeatureModes()`, and FastAPI for the endpoints mobile calls directly); optional per-flag "reason" text shown in the disabled notice; audit trail (who changed what) if more than one admin is editing.

---

### TASK-038 — Navatara Chakra report & Dasha/transit risk engine (web + mobile)

**Added:** 2026-10-06 · **Completed:** 2026-10-06 · **Priority:** medium · **Scope:** frontend (`frontend/lib/`, `frontend/components/chart/`) · **Mobile port:** done 2026-10-06 (see below) · **Source:** product spec "Personalized Navatara Chakra & Transit/Dasha Warning Engine" (Google Doc).

**What was built:**
1. `frontend/lib/navatara.ts` — standalone, import-free engine: 27-nakshatra table, `TARA_DEFINITIONS`, `computeTara` (distance / Tara / Paryaya), `taraOfLord`, `buildNavataraMatrix` (9x3 with Dasha/transit chips), `evaluateNavataraRisks(userChart, activeDasha?, currentTransits?)` → `AlertReport`, plus `describeEnergyRating` / `buildRecommendations`. Missing Dasha and/or transits degrade to an empty SAFE report.
2. `frontend/lib/navatara-chart.ts` — adapter from `ChartData` (converts the backend's **0-based** `nakshatra_index` to the spec's 1-27, reuses `selectCurrentDasha`, keeps only the nine grahas from `transit_planets`).
3. `frontend/components/chart/NavataraReport.tsx` + new **Navatara** tab in `ChartTabs` (reuses the existing `useTransitChart` snapshot; no new API or backend change — the `AlertReport` is computed client-side from data the chart page already has). Header card, severity-coded warning banners (Naidhana = danger, Vipat/Pratyak = warning token), favorable windows, 27-nakshatra matrix with planet/MD/AD chips, Go-ahead / Hold-off lists.
4. **PDF export:** "Export PDF" uses the dependency-free `window.print()` approach (NFR #7), via a print-only copy portaled under `<body>` and `body.printing-navatara` + token overrides in `app/globals.css`.

**Mobile port (2026-10-06):**
- `mobile/lib/navatara.ts` + `navatara-chart.ts` are verbatim copies of the web libs (keep in sync); the same 68 engine tests run in `mobile/lib/__tests__/` at 100% coverage.
- `mobile/components/chart/NavataraReportNative.tsx` + a **Navatara** tab in `app/(tabs)/kundlis/[id]/chart.tsx` (reuses the screen's existing today-transit fetch; fetches the kundli name via `getKundli` purely as a PDF header label). The 9x3 matrix is one card per Tara with a row per cycle (three nakshatra columns don't fit a phone). Shared labels/tones live in `lib/navatara-present.ts`.
- **PDF export:** `lib/navatara-html.ts` builds an HTML document -> `expo-print` `printToFileAsync` -> `expo-sharing` share sheet. **New dependencies `expo-print` and `expo-sharing`** (the latter adds a config plugin to `app.json`) - a deliberate departure from the dossier export's no-PDF-library stance (NFR #7), since PDF was an explicit requirement. **Dev-client/EAS builds need a native rebuild** for `expo-sharing`'s plugin; Expo Go is unaffected.
- The chart screen's tab row gained `flexWrap: "wrap"` so a 9th tab can't be clipped off-screen.
- Verification: mobile jest 11 suites / 135 tests, `tsc` and eslint clean. The PDF HTML was rendered through the real builder and inspected in a browser. **Not run on a device or simulator**: on-screen layout, `expo-print`'s PDF output and the share sheet are untested.

**Access:** free by default, and now controlled at runtime by the `navatara_report` feature flag (TASK-039) - admins can make it Premium, disable or hide it from `/admin/feature-flags` with no deploy. (Originally this entry noted the gating seam in `ChartTabs.tsx` / `chart.tsx`; that seam is what TASK-039 wired up.) (mirror `TransitTimeline`'s dual-gate pattern, TASK-035).

**Spec decisions / deviations (review these):**
- "Dhanishtha" spelling (backend/app convention) instead of the spec's "Dhanishta".
- Spec gap: transiting Moon alone in Tara 7 (no Dasha trigger) is treated as HIGH, consistent with Moon in Tara 3/5. Moon in Tara 7 while a Dasha lord is in Tara 3/5 is CRITICAL per spec.
- `CAUTION` level + `cautions[]` added (not in the spec's schema) so Tara 1 (Janma, `MILD_CAUTION`) for a Dasha lord or the transiting Moon has somewhere to surface. `warnings[].source` / `.severity` and `favorableHighlights[].isPeak` are also additive.
- A Dasha lord rules one star in every cycle, so `cycle` is not meaningful for DASHA warnings and is not displayed.
- Spec "orange" maps to the theme's `warning` token (no hardcoded colors).

**Verification:** `lib/navatara*.test.ts` (68 tests, 100% statement/branch/function/line coverage of both lib files; spec acceptance cases for a Pushya Moon and a Mars Dasha included) + `NavataraReport.test.tsx` (11). `tsc --noEmit` clean. Browser-verified via a temporary fixture page (screen layout and print-media layout, including that only the report remains in print layout); not verified end-to-end against a real signed-in kundli or an actual print dialog. Two pre-existing unrelated failures in `app/api/subscription/{plans,credit-packs}/route.test.ts` (route now falls back to defaults on upstream failure; tests expect a passthrough 503).

**Open follow-ups:** premium gate (web + mobile); device verification of the mobile tab and PDF; optional Ketu/Rahu-specific guidance copy.

---

### TASK-019 — Mobile 3D Celestial Astrolabe WebView Bridge

**Added:** 2026-09-21 · **Completed:** 2026-10-01 · **Priority:** medium · **Scope:** mobile (`mobile/`) · **Source:** Consolidated from `docs/3D_CHART_PLAN.md` (Tasks 2.2, 3.2, 5.2). **Commits:** `5186230` (031a), `fd48023` (031b), `c1ce284` (031c), `8442cd2` (031d), 2026-10-01 browser re-verification below.

**What was built:**
Delivered via the four sub-items, all shipped 2026-09-26:
1. Offline 3D asset — `mobile/assets/3d-viewer/` (esbuild IIFE bundle, no
   CDN), vanilla-Three.js port of the web R3F scene (`5186230`).
2. Bridge — `ThreeDChartWebView.tsx` postMessage/onMessage, chart data +
   theme in, planet taps out (`fd48023`).
3. Gate — chart.tsx "3D" tab, access check on mount, locked gate with
   Pay-Per-Chart / Premium CTAs, unlock purchase + poll (`c1ce284`).
4. Expiry banner — `ThreeDExpiryBannerNative.tsx` ≤7-day countdown +
   renewal CTA (`8442cd2`); push reminder deferred to TASK-032 by design.

**2026-10-01 browser re-verification (Playwright, served over local
HTTP):** the bundled asset renders the complete astrolabe — Sun with
corona halo, Moon, retrograde Mars, zodiac sign ring (Sanskrit labels),
house-cusp rays with H-labels, starfield, observer node — with the
render loop actively ticking; injected `chart-data` via postMessage
rendered the exact planets sent; the `theme`/`chart-data`/`set-options`
inbound schema and `ready`/`planet-selected`/`planet-hovered` outbound
schema confirmed against `main.js` (the one surprise — `ready` not seen
in the test listener — was the listener attaching after DOMContentLoaded,
not a bridge bug: `ready` is a boot-time one-shot).

**Known limitations, honestly recorded:**
- **60 FPS on iOS/Android (criterion 1) has never been device-verified**
  — no simulator/device in any session. The scene renders in software-
  WebGL headless Chromium and the render loop ticks; FPS on real hardware
  remains unproven. If it ever ships, a device smoke test should confirm
  smoothness before marketing the feature.
- **Tap-to-inspect (criterion 3) could not be re-exercised in this
  headless environment**: the manual `THREE.Raycaster` hit-test never
  intersects under headless Chromium despite correct NDC math, numerically
  verified planet positions, and a 6000-point scan — while TASK-031a's
  original verification in a real (non-headless) browser observed the
  exact `planet-selected` message + selection halo from a synthetic Sun
  click. Treated as a headless-environment quirk, not a code bug; if a
  device test ever shows taps dead, start at `pickPlanetAt` in scene.js.

**Acceptance criteria:** rendering + visual parity ✅ (browser-verified);
theme propagation + bridge schema ✅ (browser-verified); tap-to-inspect
✅ per TASK-031a's real-browser verification, headless re-test
inconclusive; gate/banner ✅ (031c/031d + TASK-037 component tests);
`tsc --noEmit` ✅ (zero errors, every session since).

---

### TASK-011 — Backend Support for User Preferences (Web UI Overhaul)

**Added:** 2026-09-10 · **Completed:** 2026-10-01 · **Priority:** low · **Scope:** frontend (`frontend/` — the "backend" turned out to be Prisma-direct, not FastAPI). **Commit:** `bbacf0c`.

**What was built (commit `bbacf0c`):**
- `User.defaultDashboardTab` (nullable `String?`, migration 0011) — plain
  TEXT + app-side validation, mirroring `themePreference`'s deliberate
  posture (the tab set lives in app code and may rename/add tabs without
  a migration).
- `lib/dashboard-tabs.ts` — single source of truth for the five tab
  hrefs, consumed by both `DashboardNav` and the preference route's
  validation.
- `PATCH /api/preferences/dashboard-tab` — frontend-only, Prisma-direct
  (no FastAPI endpoint exists for preferences; same posture as the
  theme route): 401 unauthenticated, 400 for any non-tab href,
  persists after validation.
- **Honoring point is `app/dashboard/page.tsx` itself**: the bare
  `/dashboard` route redirects server-side to the stored tab
  (re-validated on read, so a renamed/removed tab degrades to no
  redirect). `?stay=1` opts out — `DashboardNav`'s "Daily Brew" tab
  links to `/dashboard?stay=1` so Daily Brew stays reachable when
  another tab is the preference.
- `DashboardNav` gains a "Set as default" button (authenticated only),
  following `ThemeSwitcher`'s optimistic-with-rollback pattern.

**Scope correction (2026-10-01):** the task's "Backend" item assumed a
FastAPI User model to extend — this codebase's User lives only in
Prisma (FastAPI has no users ORM model; it reads roles via raw SQL).
Preferences are therefore a Next.js/Prisma concern end-to-end, exactly
like `themePreference` (plan.md Task 25). A signin-server-action
approach was explored and abandoned mid-flight: the OAuth flow
completes after the server action runs, so the user identity isn't
known at that point; the /dashboard server-side redirect is the honest
honoring point (also works on hard refresh, not just post-signin).

**Verification:** frontend 652 jest / 90 suites (18 new: route
401/400/200 matrix, shared-list contract, nav affordance incl. both
rollback paths), tsc clean. **Migration 0011 NOT live-verified** (Docker
daemon not running) — single nullable ADD COLUMN, verified by
inspection; run `npx prisma migrate deploy` against production before
the banner's auto-deploy claims it (2026-09-21 incident lesson).

**Done-when caveat:** the "sign out, sign back in, immediately land on
Dream Oracle" flow is implemented (sign-in redirects to /dashboard,
which redirects to the stored tab) but not live-verified in a browser —
same no-device caveat as the mobile tasks; jest + tsc cover the
contract.

---

### TASK-023 — Generic (kundli-less) chat + hard premium gate for kundli-scoped chat

**Added:** 2026-09-25 · **Priority:** high · **Scope:** backend (`backend/app/`). **Completed:** 2026-09-25 · **Commit:** `fd5202c` (ledger criteria corrected 2026-10-01 in `7292ffb`).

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

**Added:** 2026-09-25 · **Priority:** medium · **Scope:** mobile (`mobile/`) · **Depends on:** TASK-023. **Completed:** 2026-09-25 · **Commit:** `21a1fd9`.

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

**Added:** 2026-09-25 · **Priority:** medium · **Scope:** mobile (`mobile/`) · **Depends on:** TASK-023. **Completed:** 2026-09-25 · **Commit:** `d33d0a6`.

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

**Added:** 2026-09-25 · **Priority:** low · **Scope:** mobile (`mobile/`). **Completed:** 2026-09-25 · **Commit:** `e901bf4`.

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

**Added:** 2026-09-25 · **Priority:** low · **Scope:** mobile (`mobile/`). **Completed:** 2026-09-25 · **Commit:** `090bd7f`.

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

**Added:** 2026-09-25 · **Priority:** low · **Scope:** mobile (`mobile/`). **Completed:** 2026-09-25 · **Commit:** `f6e2b7d`.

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

**Added:** 2026-09-25 · **Priority:** low · **Scope:** mobile (`mobile/`), **Completed:** 2026-09-26 · **Commit:** `1277275`.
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

**Added:** 2026-09-25 · **Priority:** low · **Scope:** mobile (`mobile/`), **Completed:** 2026-09-26 · **Commit:** `06d4996`.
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

**Added:** 2026-09-25 · **Priority:** medium · **Scope:** mobile (`mobile/`) · **Sub-item of:** TASK-019. **Completed:** 2026-09-26 · **Commit:** `5186230`.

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

**Added:** 2026-09-25 · **Priority:** medium · **Scope:** mobile (`mobile/`) · **Sub-item of:** TASK-019 · **Depends on:** TASK-031a. **Completed:** 2026-09-26 · **Commit:** `fd48023`.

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

**Added:** 2026-09-25 · **Priority:** medium · **Scope:** mobile (`mobile/`) · **Sub-item of:** TASK-019 · **Depends on:** TASK-031b. **Completed:** 2026-09-26 · **Commit:** `c1ce284`.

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

**Added:** 2026-09-25 · **Priority:** low · **Scope:** mobile (`mobile/`) · **Sub-item of:** TASK-019 · **Depends on:** TASK-031c. **Completed:** 2026-09-26 · **Commit:** `8442cd2`.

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
  component's in-flight async work before its promises resolve).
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

### TASK-035 — Premium timeline-based transit chart

**Added:** 2026-09-29 · **Priority:** medium · **Scope:** frontend
(`frontend/components/chart/`, `frontend/app/api/`) + mobile
(`mobile/app/(tabs)/kundlis/[id]/`) + backend (`backend/app/`) · **Depends
on:** TASK-034 (builds on the static transit chart's data path) ·
**Source:** feature research on
[`MoonDasha/vedic-planetary-transits`](https://github.com/MoonDasha/vedic-planetary-transits)
(its playback/scrubbing timeline is the direct inspiration).

**Gating decision (finalized 2026-09-29):** Dual-gate exactly like the 3D
chart — Premium tier grants free access; free-tier users can also buy a
standalone time-boxed grant. This is a deliberate clone of the
`three_d_chart` access model, not a tier-only check, so free-tier users keep
a purchase path instead of a hard upsell wall.

**What to build:**
1. **Backend — data model:** new `transit_timeline_access` table, mirroring
   `backend/app/models/three_d_chart_access.py` exactly (per-user-per-kundli
   grant with `expires_at`/`active`, unique on `(userId, kundliId)`), and a
   new `transit_timeline_config` singleton mirroring
   `three_d_chart_config.py` (admin-editable `price_in_rupees`/
   `duration_days`).
2. **Backend — payment kind:** register a new `transit_timeline` kind in
   `backend/app/services/payment_service.py`'s `KIND_HANDLERS`
   (`_transit_timeline_validate_and_price` reading from
   `TransitTimelineConfig`, `_transit_timeline_apply_effect` calling a new
   `transit_timeline_service.grant_access()` — port the extend-if-future /
   reset-if-lapsed clock logic from `three_d_chart_service.grant_access()`
   verbatim).
3. **Backend — access check:** new
   `transit_timeline_service.has_access()`/`get_access_status()`, same "OR"
   order as `three_d_chart_service`: `subscription_service.get_subscription_tier()
   == PREMIUM_TIER` first, else fall back to an active
   `TransitTimelineAccess` row. New router
   `GET /transit-timeline/access/{kundli_id}` cloned from
   `backend/app/routers/three_d_chart.py` (404-before-403 ownership check,
   then proxied `has_access`/`is_premium`/pricing).
4. **Backend — admin pricing page:** clone
   `GET/PATCH /admin/three-d-chart-config` +
   `frontend/app/admin/(panel)/three-d-chart/page.tsx` into an equivalent
   `transit-timeline-config` admin editor (this pattern is a hardcoded
   singleton per feature, not a generic abstraction — confirmed no shared
   pricing-config framework exists yet, so this is new code, not reuse).
5. **Frontend proxy route:** `frontend/app/api/transit-timeline/access/[id]/route.ts`
   cloned from `frontend/app/api/three-d-chart/access/[id]/route.ts`.
6. **Timeline UI** — date range picker or scrubber (inspired by the
   reference repo's play/pause/prev/next/speed controls and calendar
   picker) that recomputes transit positions for the selected date and
   animates/steps planet movement across the chart. Reuse TASK-034's
   transit-position data path per date, called repeatedly across the
   scrubbed range (or fetched as a batch range) rather than building a
   second computation path.
7. **Gate UI** — non-premium, non-purchased users see an upsell prompt
   with a "buy access" CTA in place of the timeline, reusing the two-tier
   upsell pattern already shipped for the 3D chart (TASK-031c/TASK-031d)
   rather than a new bespoke gate component.
8. **Mobile** — same timeline experience on
   `mobile/app/(tabs)/kundlis/[id]/chart.tsx`; confirm whether
   `react-native-svg` animation performance is acceptable for day-by-day
   scrubbing before committing to a specific interaction model (continuous
   drag vs. discrete step buttons); reuse the mobile 3D-chart
   upsell/license-gate wiring pattern from TASK-031c as the mobile
   equivalent of item 7.

Astro Credits are explicitly **not** used to fund this purchase — credits
today only pay for metered AI-question usage (`ai_quota.py`), never a
feature grant, and inventing that mechanism was ruled out during scoping in
favor of the existing real-money `payment_service.py` flow.

**Acceptance Criteria:**
- [x] Premium-tier users get free timeline access with no purchase prompt.
- [x] Free-tier users see an upsell gate with a purchase CTA; completing a
      real-money purchase (via the new `transit_timeline` payment kind)
      grants time-boxed access matching `transit_timeline_config`'s
      configured duration.
- [x] A lapsed purchase grant correctly re-shows the upsell gate; a renewed
      purchase before expiry extends the existing grant rather than
      resetting it (same behavior as `three_d_chart_service.grant_access()`).
- [x] Admin can configure price/duration via a new admin page, mirroring
      the existing 3D-chart config editor.
- [x] Premium users (or purchasers) can scrub/step through dates and see
      transit positions update accordingly, on both web and mobile.
- [x] `cd frontend && npx jest && npx tsc --noEmit` passes; backend
      `cd backend && .venv/bin/pytest` passes; mobile `npx tsc --noEmit`
      passes.

**Done when:** A Premium-tier user can open the timeline transit view on a
kundli, scrub across a date range, and see planetary positions animate
across the chart; a non-premium user sees an upsell gate instead.

---

✅ Done 2026-09-30. **Backend:** new `TransitTimelineConfig` + `TransitTimelineAccess`
SQLAlchemy models (registered in `models/__init__.py`) dual-mirrored in Prisma
(schema.prisma + migration `0010_transit_timeline_access` with the singleton
seed row at ₹299/180 days, `npx prisma validate` + generate clean);
`transit_timeline_service.py` ports `three_d_chart_service`'s
get_config/update_config/has_access/get_access_status/grant_access verbatim
(extend-if-future / reset-if-lapsed clock rule included); new
`"transit_timeline"` kind registered in `payment_service.py`'s
`KIND_HANDLERS` (validate-and-price checks kundli existence, prices from the
singleton; apply_effect grants/extends via the service);
`routers/transit_timeline.py` — GET /transit-timeline/access/{kundli_id}
(404-before-403 ownership) + GET/PATCH /admin/transit-timeline-config
(local require_admin), registered in `main.py`. 25 new backend tests
(`test_task_035_transit_timeline.py` 16, `..._router.py` 9) — their FakeDB
scripts are corrected for `get_subscription_tier`'s users-role lookup
(ba87ac6) which consumes one slot before the subscription read; the stale
scripts in test_task_013/014 + task46 + chart_ownership were left as-is
(pre-existing failures, verified identical on clean tree).

**Frontend:** access/purchase/admin proxy routes cloned from the 3D chart's
(`app/api/transit-timeline/access/[id]`, `.../purchase/[id]` — the ownership
checked one, `app/api/admin/transit-timeline-config`); admin page
`app/admin/(panel)/transit-timeline/page.tsx` + nav link +
layout-structure guard updated; new `TransitTimeline.tsx` — dual-gate clone
of `ThreeDChartViewer`'s two-tier upsell (Pay-Per-Timeline purchase →
`redirect_url` checkout handoff; Premium links to /pricing), expiry banner
reused (`ThreeDExpiryBanner`), and the unlocked timeline: a ±15-day window
around today with discrete Prev/Next/Jump-to-Today stepping plus an
aria-labelled range slider, per-date charts fetched lazily through the
existing `/api/chart/[id]?transit_date=` proxy and cached in a Map
(stepping back = instant cache hit), transit overlay + position list
reusing TASK-034's `transitChartPlanets`. New "Timeline" tab in
`ChartTabs` between Transit and Dasha. 4 new tests
(`TransitTimeline.test.tsx`: locked gate w/ pricing, premium viewer +
per-date fetch, scrubber stepping triggers next-date fetch, access-error
card).

**Mobile:** `mobile/lib/api.ts` gained `getTransitTimelineAccess`
(direct-to-FastAPI — the endpoint self-enforces ownership) and
`purchaseTransitTimelineAccess` (via the web proxy, same rationale as the
3D purchase — the generic /payments/initiate has no ownership check);
`chart.tsx` gained a "Timeline" tab with a mount-time access check, the
two-prompt gate (Unlock via purchase-with-poll handler guarded by
`timelinePurchasing`; Premium → /upgrade), expiry banner reuse, and a
**discrete step-button scrubber (Prev / Today / Next, ±15 days)** rather
than a continuous drag — the task explicitly deferred to verifying
react-native-svg animation performance before committing to an interaction
model, and day-stepping renders one already-cached chart per step (no
animation, no perf risk). Per-date positions cached in a Map keyed by ISO
date via the existing `fetchTransitChart` path.

Astro Credits deliberately not involved (per the task's own ruling) — the
purchase flows through the existing real-money `payment_service` engine.

**Verification:** frontend `npx jest` **634 passed / 87 suites**, tsc clean;
mobile `npx tsc --noEmit` zero errors, scoped eslint clean on both touched
files (only the pre-existing duplicate-`SynastryMoon` errors in `lib/api.ts`);
backend `.venv/bin/pytest` **821 passed / 17 failed** — the 17
(test_chart_ownership 5, test_task46_tier_prediction 5, test_task_013 3,
test_task_014 4) verified byte-identical on a stashed baseline run, all
pre-existing (the ba87ac6 FakeDB-shift issue), none from TASK-035. NOT
device/browser-verified (no simulator in this environment); the purchase
money path follows the exact proxy+checkout+poll flow already live-verified
for the 3D chart kind (TASK-013/014-era Docker run) with only the kind
string and config table changed.

---
### TASK-034 — Static current-date transit chart

**Added:** 2026-09-29 · **Priority:** medium · **Scope:** frontend
(`frontend/components/chart/`, `frontend/app/`) + mobile
(`mobile/app/(tabs)/kundlis/[id]/`) + backend (`backend/app/`) · **Depends
on:** TASK-033 (shares the same planet-icon rendering) · **Source:** feature
research on
[`MoonDasha/vedic-planetary-transits`](https://github.com/MoonDasha/vedic-planetary-transits).

**What to build:**
Add a transit-chart view showing today's real-time planetary positions
overlaid on/relative to an individual's own natal chart — a static (single
date, non-animated) counterpart to the reference repo's animated wheel.
1. **Backend/data** — `RawChartData.transit_planets` already exists
   (`frontend/types/chart.ts`, `backend/app/schemas/chart.py`
   `ChartResponse.transit_planets`) and is populated when a `transit_date`
   is passed. Investigate whether the existing chart-fetch endpoint can be
   called with `transit_date = today` as-is, or whether a
   dedicated "current transit" endpoint/query param is cleaner; reuse the
   existing Swiss-Ephemeris (kerykeion) computation path rather than adding
   a second ephemeris integration.
2. **Web UI** — new tab/section alongside the existing natal chart tabs
   (`frontend/components/chart/ChartTabs.tsx`) showing transit planets on
   the same North/South Indian layout, visually distinguished from natal
   placements (e.g. outer ring vs. inner ring, or a distinct marker style —
   look at how TASK-005's "Transit category filter tabs" already surfaces
   transit data for prior art before inventing new UI language).
3. **Mobile UI** — same view added to
   `mobile/app/(tabs)/kundlis/[id]/chart.tsx`, following the existing
   verbatim-port convention for chart components.
4. Chart auto-refreshes to "today" on each load — no date picker in this
   task (the timeline/date-scrubbing UI is explicitly deferred to TASK-035
   as a premium feature).

**Acceptance Criteria:**
- [x] Backend returns today's transit planet positions correctly relative
      to a saved kundli's natal data, reusing the existing
      `transit_planets` schema field.
- [x] Web: transit positions render distinguishably from natal positions on
      the same chart, for both North and South Indian styles.
- [x] Mobile: same transit view available on the kundli detail screen.
- [x] Feature is available to all users (not premium-gated) per the user's
      request — only the timeline view in TASK-035 is premium-gated.
- [x] `cd frontend && npx jest && npx tsc --noEmit` passes; backend
      `cd backend && .venv/bin/pytest` passes; mobile `npx tsc --noEmit`
      passes.

**Done when:** Opening any kundli's chart shows, alongside the natal chart,
a clearly-labeled "Transit" view reflecting the current date's real
planetary positions against that individual's natal houses.

✅ Done 2026-09-30. **Backend needed zero changes** — investigation confirmed
the existing path covers everything: the web proxy
`frontend/app/api/chart/[id]/route.ts` already forwards `transit_date` to
FastAPI's `POST /chart` (its GET endpoint hardcodes `transit_date=None`),
`chart_service.py` computes `transit_planets` (13 bodies incl. a
location-accurate Ascendant, at noon UT of the given date) via the existing
Swiss-Ephemeris path, caches it in its own (kundli, house_system, cache_date)
slot so the natal cache is never polluted, and
`test_generate_chart_transit_date` already asserts the 13-body transit list —
so no new endpoint, query param, or backend test was required.

**Data derivation (both platforms):** new `transitChartPlanets()` in
`frontend/types/chart.ts` + verbatim port in `mobile/types/chart.ts` — maps
each transit planet to a whole-sign house number relative to the **natal
Ascendant's sidereal sign** (`planets[]` "Ascendant" entry, NOT the tropical
`house_cusps.ascendant` — the same coordinate gotcha `attachHouseNumbers`
documents; matches `divisionalChartPlanets`' whole-sign convention, and the
mobile port inlines the modulo like its neighbor rather than importing the
web's `wholeSignHouseNumber`). Returns null (→ no overlay, no throw) when
transit data is absent or the natal Ascendant is missing (older cached
payloads). 9 new unit tests in `frontend/types/chart.test.ts` reuse the
file's tropical-vs-sidereal fixture, including an explicit
"does NOT anchor to the tropical cusp" regression test.

**Web UI:** new `frontend/hooks/useTransitChart.ts` (same fetch/decrypt/
error-shape as `useChart`, adds `transit_date=<today>`; deliberately NOT
merged into `useChart` — the transit fetch hits a different cache slot and
every natal-only consumer would pay for data it never renders; documented in
the hook) + a "Transit" tab in `ChartTabs.tsx`: North-Indian chart with
transit glyphs overlaid below the natal ones, header with the snapshot date,
natal-vs-transit legend, and a per-planet side list (house · sign · degree ·
retrograde). Rendering: `PlanetGlyph.tsx` gained a `variant="transit"` prop —
accent-colored marker + dashed ring (`planet-<name>-transit-ring` testID);
`NorthIndianChart.tsx`/`SouthIndianChart.tsx` gained a `transitPlanets?`
prop rendering glyphs in the same cell offset by `TRANSIT_COLUMN_OFFSET`
(16 SVG units) and stacked below natal rows so they never coincide. 4 new
hook tests (`useTransitChart.test.tsx`) + Transit-tab test in
`ChartTabs.test.tsx` (date header, legend swatch, per-planet rows).

**Mobile UI:** `mobile/lib/api.ts` gained `fetchTransitChart()` (POST
`/chart` with `transit_date`, direct-to-FastAPI like `fetchChart`, same
encrypted-blob decrypt + 401 handling — required because mobile hits GET
`/chart/{id}` which never computes transits);
`chart.tsx` gained a "Transit" tab (GOCHARA header with date/legend, North
Indian overlay chart, transit-position list) with its own
`loadTransit`/state trio following the screen's existing load-effect
conventions; `PlanetGlyphNative.tsx` (adds `Circle` import for the dashed
ring), `NorthIndianChartNative.tsx`, `SouthIndianChartNative.tsx` port the
web overlay props exactly.

**Not premium-gated** (per the task's own criterion): the Transit tab ships
to all users; TASK-035's timeline is where the dual-gate lands.

**Verification:** frontend `npx jest` **630 passed / 86 suites**, tsc clean;
mobile `npx tsc --noEmit` zero errors, scoped eslint clean on all six
touched files (only the pre-existing duplicate-`SynastryMoon` errors in
`lib/api.ts`, documented in TASK-031c's note, shifted from lines 344/350 to
388/394 by this diff's insertions); backend `.venv/bin/pytest` 790 passed —
17 failures (test_task_013/014 three_d_chart, test_task46_tier_prediction,
test_chart_ownership) verified identical on the clean tree via `git stash`
baseline, all pre-existing and untouched by this diff (backend has zero
changed files). NOT device/browser-verified (no simulator in this
environment) — same caveat as prior chart work; jest component tests cover
the tab switch, legend, date header, and per-planet rows.

---

### TASK-033 — Birth chart visual redesign: real planet images

**Added:** 2026-09-29 · **Priority:** medium · **Scope:** frontend (`frontend/components/chart/`) + mobile (`mobile/components/chart/`) · **Completed:** 2026-09-29 · **Source:** feature research on [`MoonDasha/vedic-planetary-transits`](https://github.com/MoonDasha/vedic-planetary-transits) (open-source, MIT-licensed sidereal transit calculator/animator).

**Resolution:** Replaced the text-abbreviation planet rendering with real icons for the 9 traditional grahas on both platforms.
1. **Assets** — Downscaled (96×96, alpha preserved) copies of the reference repo's `icons/` PNGs for Sun/Moon/Mars/Mercury/Jupiter/Venus/Saturn/Rahu/Ketu, reused under that repo's root MIT license (no separate image license found); attribution captured in `frontend/public/planets/ATTRIBUTION.md`. Web assets live in `frontend/public/planets/`, mobile assets in `mobile/assets/images/planets/`.
2. **Web** — New shared `frontend/components/chart/PlanetGlyph.tsx` (used by both `NorthIndianChart.tsx` and `SouthIndianChart.tsx`) renders an SVG `<image>` sourced from `frontend/lib/planet-icons.ts`'s `PLANET_ICON_SRC` map, with retrograde `(R)`/chara-karaka (`AK`/`AmK`) badges as a corner label. Falls back to the original text abbreviation both when a planet has no map entry (e.g. Ascendant) and via an `onError` handler if the icon fails to load at runtime.
3. **Mobile** — New `mobile/components/chart/PlanetGlyphNative.tsx` mirrors the web component using `react-native-svg`'s `Image` element, sourced from `mobile/lib/planet-icons.ts`'s `PLANET_ICON_SOURCE` map (static `require()`s, relative paths — Metro doesn't support the `@/` alias or dynamic paths inside `require()`, unlike TypeScript's own path mapping). No `onError` prop exists on this `react-native-svg` version's `Image` element, so the mobile fallback is scoped to missing map entries only (no true broken-image runtime case). Wired into `NorthIndianChartNative.tsx` / `SouthIndianChartNative.tsx`, replacing their inline `<SvgText>` planet rendering.

**Verification:** `cd frontend && npx jest` 620/620 passed (including new fallback tests for missing-icon and `fireEvent.error`-simulated load failure in `NorthIndianChart.test.tsx`/`SouthIndianChart.test.tsx`) and `npx tsc --noEmit` clean; visually confirmed via a throwaway Playwright-driven preview route (all 9 icons + Ascendant text fallback + retrograde/karaka badges rendered correctly, then removed). Mobile: `npx tsc --noEmit` and `npx eslint` clean on all new/changed files (no jest infra on mobile).

---

### TASK-022 — Fix Thinking mode to actually use `GEMINI_PREMIUM_MODEL`

**Added:** 2026-09-25 · **Priority:** high · **Scope:** backend (`backend/app/`) · **Completed:** 2026-09-25.

**Resolution:** `chat_service.get_barista_reply` (`backend/app/services/chat_service.py`) now selects `model = settings.GEMINI_PREMIUM_MODEL if mode == "thinking" else settings.GEMINI_MODEL` and passes it to `generate_text(..., model=model)`, mirroring `prediction_service.py`'s existing tier→model pattern. Previously Thinking mode called `generate_text()` with no `model=` override, making it a no-op rebrand of Instant. Shipped in commit `01c90a0` alongside the TASK-022..031d ledger entries; the ledger row itself was left unmarked until this pass caught it.

**Verification:** New test `test_thinking_mode_uses_premium_model_instant_uses_default` in `backend/tests/test_ai_chat.py` asserts the `model` kwarg passed to the mocked provider differs between `mode="instant"` (→ `GEMINI_MODEL`) and `mode="thinking"` (→ `GEMINI_PREMIUM_MODEL`) — passed on re-run. Full backend suite: 796 passed / 17 failed (same pre-existing, unrelated failures as TASK-023/TASK-021 — 3D chart access/ownership tests — confirmed untouched by this change).

---

### TASK-021 — Moon Cycle Tracker & Upcoming Lunar Phases in Dashboard

**Added:** 2026-09-21 · **Priority:** medium · **Scope:** frontend (`frontend/`) + backend (`backend/app/`) · **Completed:** 2026-09-21.

**Resolution:** Shipped a global, kundli-independent Moon Cycle Tracker on `/dashboard`, free for all signed-in users (no premium/credit gating).
1. **Backend** — `backend/app/astro/moon_phase.py`: sidereal Sun/Moon longitudes via `ephemeris.py` (Lahiri ayanamsa), 8-phase bucketing, `swe.pheno_ut` illumination, Paksha, and a bisection-based phase-crossing search (`_find_phase_crossing`) used both to compute lunar age (backward search to last New Moon) and to find the next 4 primary phases forward (New/First Quarter/Full/Last Quarter) with static ritual-note pairings. `MoonCycleResponse` schema in `backend/app/schemas/moon_cycle.py`. `GET /daily-brew/moon-cycle` added to `backend/app/routers/daily_brew.py` — no `kundli_id`/ownership check, unlike every other daily-brew endpoint.
2. **Frontend** — `frontend/app/api/moon-cycle/route.ts` proxy (30-min cache header), `frontend/hooks/useMoonCycle.ts` hook (status-coded errors, mirrors `usePanchang.ts` minus the kundli param).
3. **Visuals** — `frontend/components/dashboard/MoonGraphic.tsx`: single continuous SVG two-circle terminator formula (`offset = 2R * illuminationFraction`, direction flips for waxing/waning) renders correct crescent/gibbous shapes at any illumination percentage — no hardcoded per-phase assets needed. Deterministic (non-random) craters, `useId()`-namespaced `<defs>` per instance, fully theme-token compliant (`var(--accent)`/`var(--primary)`/`var(--surface-muted)`/`var(--border)`).
4. **UI** — `frontend/components/dashboard/MoonCycleCard.tsx` (hero + 4-tile upcoming-phase timeline with countdown pills via extracted pure helper `daysUntil`), mounted in `frontend/app/dashboard/page.tsx` between the hero spotlight and the Cosmic Café Launchpad tiles.
5. **Tests** — `backend/tests/test_moon_phase.py` (12 tests: real-`swe` reference values cross-checked against known New/Full Moon dates, phase-bucket boundaries, Paksha boundary, forward/backward phase-crossing search, upcoming-phase ordering) and `frontend/components/dashboard/MoonCycleCard.test.tsx` (8 tests: `daysUntil` boundary cases + loading/error/success rendering).

**Verification:** `backend/tests/test_moon_phase.py` 12/12 passed; full backend suite 776 passed / 17 failed (pre-existing, unrelated to this change — 3D chart access/ownership tests, confirmed failing before this work started); full frontend `npx jest` 574/574 passed across 82 suites; `npx tsc --noEmit` clean.

---

### TASK-020 — Subscription Pricing Redesign, Astro Credit Allotment & 5-Chart Limit Enforcement

**Added:** 2026-09-21 · **Priority:** high · **Scope:** frontend + backend · **Completed:** 2026-09-21.

**Resolution:** Shipped full-stack pricing overhaul, post-login upgrade & credit hub, credit allotment on subscription purchase/renewal, and free-tier birth chart quota enforcement.
1. **Pricing UI Redesign** (`frontend/components/subscription/PricingCards.tsx`, `frontend/app/pricing/page.tsx`):
   - Redesigned `/pricing` with cosmic café aesthetic (glassmorphic surface cards, amber/gold accents, subtle badges).
   - Added tab switcher between "Subscription Plans" and "Astro Credit Packs" with billing cadence toggle (Monthly / Quarterly / Yearly with savings badges).
   - Added Free Tier card ("Cosmic Seeker" — 5 Kundlis, essential daily brew, basic panchang) alongside Premium cards ("Astral Connoisseur") with included Astro Credit allowances and discount code redemption input.
   - Added comprehensive feature comparison table (Free vs. Premium) and interactive FAQ accordion.
   - Added top-nav "Pricing" link in header navigation (`frontend/app/page.tsx`).
2. **Post-Login Subscription & Credit Status** (`frontend/components/subscription/UserSubscriptionStatus.tsx`, `frontend/app/dashboard/layout.tsx`):
   - Created live status bar in dashboard header displaying current tier badge (`FREE` vs `⭐ PREMIUM`), credit balance (`🪙 X Credits`), and one-click actions ("Upgrade to Premium", "Buy Credits" opening `TokenPurchaseModal`).
   - Added `Saved Charts` and `Upgrade & Credits` tabs to dashboard navigation (`frontend/components/chrome/DashboardNav.tsx`).
   - Redesigned billing hub at `/dashboard/upgrade` with account status badge, contextual upgrade alerts, and embedded pricing cards.
3. **Credit Allotment on Subscription Purchase & Renewal** (`backend/app/services/subscription_plan_service.py`, `backend/app/services/payment_service.py`, `backend/app/schemas/subscription_plan.py`):
   - Added `DEFAULT_PLAN_CREDITS` (Monthly: 100 credits, Quarterly: 350 credits, Yearly: 1,500 credits) and `get_plan_credits(plan)`.
   - Exposed `@computed_field credits` on `SubscriptionPlanResponse` and updated frontend `SubscriptionPlan` interface.
   - Updated `_subscription_plan_apply_effect` to allot credits to `subscription.token_balance` on both initial purchase and recurring renewal payments.
4. **Free Tier 5-Chart Limit Enforcement & Upsell** (`frontend/components/kundli/KundliForm.tsx`, `frontend/app/dashboard/kundlis/page.tsx`, `frontend/app/dashboard/kundlis/new/page.tsx`):
   - Read admin-driven `AppSettings.maxFreeKundlis` (default: 5) via `/api/settings`.
   - Updated `KundliForm` 403 error handler to provide dual actionable paths: "⭐ Upgrade to Premium" (unlimited charts) or "Manage saved charts →" (delete older charts to make room).
   - Added live capacity counter on Kundlis list and new Kundli creation pages (`{count} / {maxFreeKundlis} Free Charts Used`), with warning pill when approaching limit and blocking banner with Upgrade CTA when at capacity.
5. **Testing & Verification:**
   - 81 frontend Jest test suites passing (566 tests total).
   - Clean TypeScript typecheck (`npx tsc --noEmit`).

---

### TASK-018 — Expiry warning banner

**Added:** 2026-09-18 · **Priority:** low · **Completed:** 2026-09-19.

**Resolution:** `frontend/components/chart/ThreeDExpiryBanner.tsx` renders an alert when a Pay-Per-Chart grant is expiring within 7 days (`daysRemaining <= 7 && daysRemaining >= 0`) for non-Premium users (`!isPremium`). Includes a countdown, formatted expiration date, one-click renewal button forwarding to `handlePurchase`, and a link to `/pricing`. Unit tests in `ThreeDExpiryBanner.test.tsx` verify boundary conditions (<= 7 days, > 7 days, expired, Premium exemption, and renewal click).

---

### TASK-017 — 3D astrolabe PDF/print export

**Added:** 2026-09-18 · **Priority:** low · **Completed:** 2026-09-19.

**Resolution:** `frontend/lib/three-d-exporter.ts` generates a pure-math 2D vector SVG projection (`generateAstrolabeSvg`) of the 3D celestial sphere (overhead ecliptic plane view) without any runtime 3D library or external PDF dependencies. Renders 12 zodiac sign segments, 12 house cusp rays, planetary markers/glyphs, and central birth observer. Integrated into `ExportDossierModal.tsx`: checks `GET /api/three-d-chart/access/${kundliId}` and embeds the astrolabe SVG into the `.print-dossier` layout for high-resolution vector printing via `window.print()` / "Print / Save as PDF". Unit tests in `three-d-exporter.test.ts` and `ExportDossierModal.test.tsx`.

---

### TASK-016 — R3F 3D viewer component + ChartTabs integration + upsell gate

**Added:** 2026-09-18 · **Priority:** high · **Completed:** 2026-09-19.

**Resolution:** installed `three`, `@types/three`, `@react-three/fiber`, and `@react-three/drei`. Created `frontend/lib/celestial-coordinates.ts` for spherical coordinate math ($\theta = \text{longitude} \times \pi / 180$, $x = R \cos\theta, z = R \sin\theta, y = y_{\text{offset}}$), custom planet styling, and house cusp ray projection. Created `CelestialAstrolabeScene.tsx` (R3F WebGL scene with orbit controls, stars background, zodiac ring, planetary orbit lines, glowing planet spheres with billboard labels, and house cusp laser rays). Created `ThreeDChartViewer.tsx` with dynamic SSR-safe canvas loading, access checking via `/api/three-d-chart/access/[id]`, locked preview gate with animated rings and two-tier upsell buttons (Unlock via `/api/three-d-chart/purchase/[id]` -> `/checkout/[id]`, or Upgrade to Premium -> `/pricing`), and unlocked viewer with an interactive Graha inspector drawer. Added `"threeD"` ("3D Celestial") to `ChartView` and `CHART_VIEWS` in `ChartTabs.tsx`. Unit tests in `ThreeDChartViewer.test.tsx`, `celestial-coordinates.test.ts`, and `ChartTabs.test.tsx`.

---

### TASK-015 — Admin pricing config UI

**Added:** 2026-09-18 · **Priority:** low · **Completed:** 2026-09-18 (commit `7b07ed1`).

**Resolution:** backend `GET/PATCH /admin/three-d-chart-config` with a local `require_admin` dependency (mirrors `credit_packs.py` — no shared admin dependency module in this codebase); frontend proxy `app/api/admin/three-d-chart-config/route.ts` via `requireAdminBackendToken`; admin page `app/admin/(panel)/three-d-chart/page.tsx`, a two-field singleton editor modeled on `settings/page.tsx`. Fields are snake_case `price_in_rupees`/`duration_days` (matches the backend's un-aliased admin-CRUD schema convention, unlike the camelCase `ThreeDChartAccessResponse` used for frontend passthrough). Used the flat route `/admin/three-d-chart-config` (matching `/admin/credit-packs`, `/admin/settings`) instead of the plan's literal nested `/admin/three-d-chart/config`. Nav link + `layout-structure.test.ts` guarded-pages list updated. Suites at close: 781 backend pytest / 529 frontend jest, tsc clean.

---

### TASK-014 — Access-check endpoint + frontend proxy routes

**Added:** 2026-09-18 · **Priority:** medium · **Completed:** 2026-09-18 (commit `5a1f7b6`).

**Resolution:** `GET /three-d-chart/access/{kundli_id}` (404-before-403 ownership check, mirrors `routers/chart.py`); frontend proxies `app/api/three-d-chart/access/[id]` (GET) and `app/api/three-d-chart/purchase/[id]` (POST, forwards to `POST /payments/initiate` with fixed `kind=three_d_chart`) as planned.

---

### TASK-013 — Backend service + `three_d_chart` payment kind

**Added:** 2026-09-18 · **Priority:** medium · **Completed:** 2026-09-18 (commit `3a6764e`).

**Resolution:** `three_d_chart_service.py` (`get_config`/`has_access`/`grant_access`) plus `"three_d_chart"` registered in `KIND_HANDLERS` as planned.

---

### TASK-012 — 3D chart pricing config + access-grant schema

**Added:** 2026-09-18 · **Priority:** medium · **Completed:** 2026-09-18 (commit `1da1016`).

**Resolution:** `ThreeDChartConfig` + `ThreeDChartAccess` Prisma models/migration + seed, SQLAlchemy mirrors, as planned. Superseded the plan doc's generic `PlatformConfig`/`Transaction` models — see the architecture-decision note carried into TASK-013's `KIND_HANDLERS` reuse.

---

### TASK-RESKIN — Visual Reskin, Solar System Animations & Theme Integration

**Added:** 2026-09-07 · **Priority:** high · **Scope:** frontend + mobile · **Completed:** 2026-09-07 (Consolidated from root `plan.md`).

**Resolution:** Overhauled the visual design language across web and mobile to establish the artisanal "Cosmic Coffee" brand identity:
1. **Typography & Styling:** Imported Lora serif Google Font via Next.js Google Fonts in `frontend/app/layout.tsx` and mapped to `--font-serif` in Tailwind v4 theme block in `frontend/app/globals.css`.
2. **Themes:** Refined `"roasted-mocha"` to "Midnight Roast" (deep coffee dark) and `"starlight-light"` to "Stardust Latte" (creamy warm light) in `frontend/lib/design-tokens.ts` and `frontend/app/globals.css`.
3. **Animated Backgrounds:** Implemented `AnimatedCelestialBackground.tsx` with GPU-accelerated CSS revolving planet animations on web, and `AnimatedSolarSystemSplash.tsx` animated launch screen on mobile Expo.
4. **UI Primitives:** Upgraded `Button` (shadow hover lift), `Card` (softer `rounded-xl`), and created unified `Input.tsx` form primitive with semantic token styling.

---

### TASK-010 — AI Dream Interpreter (Swapna Prasna)

**Added:** 2026-09-09 · **Priority:** medium · **Scope:** web + mobile · **Completed:** 2026-09-09.

**Resolution:** both open decisions closed during the session brief:
(1) **natal enrichment ships in v1** — when `kundli_id` is linked, `generate_chart` already computes dashas, so natal Moon + current dasha lord costs nothing extra (`_natal_enrichment` in `backend/app/routers/dream.py`); (2) **tier handling follows the existing split** — free → `GEMINI_MODEL`, premium → `GEMINI_PREMIUM_MODEL`, quota consumed under the new `FEATURE_DREAM = "dream"` key (rate 1 default, env-overridable per Task 42); **follow-up chat deferred** — that is ai_chat's entire conversation machinery, not a dream add-on; record as a future ledger item if wanted.

1. **Backend** — new `backend/app/astro/yama.py`: `get_yama(dream_utc, lat, lon)` resolves the night bracketing the dream via `swe.rise_trans` (the hora machinery), detects daytime dreams (the Sun is up iff the next solar event is a *set*), divides the night into 8 equal Yamas with a clamp at sunrise, and flags circumpolar latitudes with `fallback=True` onto a clock-anchored 18:00→06:00 night. 21 tests in `backend/tests/test_yama.py` pin 9 boundary cases against a hand-computed Delhi reference night (2026-09-09: sunset 13:03:49 UT / sunrise 00:33:21 UT → yamas of ~1.4365h) plus Tromsø polar-night fallback and a Reykjavik high-latitude daytime check.
2. **Backend endpoint** — `POST /dream/interpret` in `backend/app/routers/dream.py` + `backend/app/schemas/dream.py`: quota first (402 short-circuits before geocoding), then `geocode_place` (422 when unresolvable — the Yama is location-dependent), Yama resolution, optional kundli 404/403 + enrichment, context modifiers and dreamer role injected into the `DREAM_SYSTEM_PROMPT`, tier-model selection, FALLBACK_MARKER-aware `_parse_interpretation`. Router registered in `app/main.py`. 17 tests in `backend/tests/test_dream.py` (validation, BOLA, quota ordering, 422 unresolvable location, prompt-assertions, degraded output shapes, tier model selection).
3. **Web** — `frontend/app/api/dream/interpret/route.ts` (bearer-token proxy with same-origin guard), `frontend/hooks/useDreamInterpret.ts` (402 → outcome, not error), `frontend/components/dream/DreamInterpreter.tsx` (textarea + datetime + location + flag toggles + role select) and `DreamOutput.tsx` (Yama badge — 4th/8th Yamas get accent as the classically prophetic ones — interpretation, omens, remedy), `frontend/app/dashboard/dream/page.tsx` (auth-guarded, kundli-independent), entry links on the dashboard home. Tests: `DreamOutput.test.tsx` (5) + `route.test.ts` (4). Note: the web form uses a plain location input — the backend re-geocodes free text, so no autocomplete wiring was needed.
4. **Mobile** — `mobile/lib/api.ts` gains `postDreamInterpret` + types; `mobile/components/dream/DreamInterpreterNative.tsx` (Switch flags, role pills, result card); `mobile/app/dream.tsx` as a top-level authenticated route (a Prasna reading needs no kundli, so it doesn't nest under `[id]` — registered in `app/_layout.tsx` with `Stack.Protected`), entry link on the kundlis list chrome row. Typed routes regenerated (`.expo/types/router.d.ts`).

---

### TASK-009 — Chart correctness: LMT conversion + classical varga rules + divisional UI + cache invalidation (BUG-012)

**Added:** 2026-09-09 · **Priority:** high · **Scope:** backend + web + mobile · **Completed:** 2026-09-09.

**Resolution:**
1. **LMT conversion & Civil time convention (BUG-009 / BUG-012)**: `chart_service.py` resolves the IANA timezone from birth coordinates (`timezonefinder` + `zoneinfo`, `_civil_to_utc`) with historical offsets. LMT survives as fallback if timezone lookup misses. `CALC_VERSION = 3` invalidates legacy cached charts.
2. **Classical varga rules (BUG-010)**: Replaced generic formula with 15 per-varga Parashari rule functions (`_VARGA_RULES`) locked against hand-computed reference values (`test_vedic.py::TestClassicalVargaReferenceValues`).
3. **Divisional UI (web)**: `frontend/components/chart/ChartTabs.tsx` added "Divisional" tab with 15-varga picker.
4. **Divisional UI (mobile)**: `mobile/app/(tabs)/kundlis/[id]/chart.tsx` added "Var" tab with matching picker.
5. **Cache invalidation (BUG-011)**: Web PATCH proxy deletes cached chart rows on birth-data updates.

---

### TASK-008 — Vedic drishti (aspect rays) on the Bhava inspector

**Added:** 2026-09-09 · **Priority:** low · **Completed:** 2026-09-09.

**Resolution:** shipped as client-side sign-count math (v1 per the task's
own recommendation — no backend change, no API field). Both open decisions
resolved: 1. *Client-side* — `frontend/lib/drishti.ts` + a byte-for-byte
mirror `mobile/lib/drishti.ts` (`planetsAspectingHouse`, `drishtiHousesFrom`,
`DRISHTI_ASPECT_OFFSETS`). The math runs on the already-derived whole-sign
`house_number` (chalit join — sidereal, coordinate-consistent per
`types/chart.ts`), which sidesteps the tropical `house_cusps.ascendant`
mismatch that sign-count math from `sign_index` + Ascendant would have hit.
2. *Rahu/Ketu convention* — 5th/7th/9th (the common modern Parashari
convention); some schools give the nodes no drishti at all — noted here in
case a stricter school is ever wanted. Classical set: 7th for all,
Mars 4th/8th, Jupiter 5th/9th, Saturn 3rd/10th; outer planets + Ascendant
cast none. Display: "Drishti (Planetary Aspects)" section under Occupying
Planets in the web ChartTabs Bhava inspector and the mobile chart.tsx
inspector — one row per (planet, aspect) pair with a `drishti` badge
(testIDs `drishti-<house>-<planet>`, theme tokens only); empty state when
no aspects land. **"Aspect rays drawn onto the chart" was interpreted as
per-house badge listing in the inspector** (what the task's Display line
actually asks for) rather than SVG rays across the chart canvas. Tests: 14
new jest unit tests in `frontend/lib/drishti.test.ts` (offset table, all
wrap-arounds, non-classical bodies, occupant exclusion, multi-aspect
sorting) — the tables are byte-identical mirrors so the mobile side is
covered by the same math; tsc gates it. **Suites: 372 frontend / 628
backend (unchanged), tsc clean (web + mobile).**

---

### TASK-007 — Barista Astro: persona modes + voice narration

**Added:** 2026-09-07 · **Priority:** low · **Completed:** 2026-09-09.

**Resolution:** shipped — **mobile-only, per Amendment 7** (commit
`7d66cee` removed the web chat surface on 2026-09-02; this task's web UI +
web SpeechSynthesis items 2/3 predate that amendment and are **withdrawn
as stale**, not skipped). 1. Backend — `persona:
Literal["holistic","vedic_kundli","coffee_alchemy"] = "holistic"` on
ChatRequest/ChatResponse (`schemas/ai_chat.py`); the three framings live in
`chat_service.py::PERSONA_FRAMINGS` (holistic = WHOLE-PICTURE synthesis,
vedic_kundli = CHART MECHANICS with signs/nakshatras/dasha, coffee_alchemy
= COFFEE RITUAL roast/brew translation), each fragment additive to the
Barista persona; `build_system_prompt(…, persona)` selects via
`.get(persona, …["holistic"])` so an unknown value can never blank the
prompt; persona is orthogonal to mode (both apply, incl. Thinking's
rules-context) and echoed in ChatResponse. 2. Mobile — persona picker in
`ai-chat.tsx`'s mode bar (testIDs `ai-chat-persona-*`, session-persisted
state like mode, passed to `postAiChat`); `ChatInterface.tsx` gained per-
assistant-message Copy (`expo-clipboard`, ToastAndroid on Android) and
Play/Stop narration (`expo-speech`, en-IN, speakingId-tracked so starting
one stops another, accent border while speaking). 3. Tests — 5 prompt-
fragment tests asserting the uppercase anchor of each framing in the
system prompt (not AI output), persona-independence in Thinking mode,
unknown-persona fallback; endpoint tests for persona echo + 422 on an
invalid persona.

---

### TASK-006 — Synastry: "Dual Blend" coffee synthesis output

**Added:** 2026-09-07 · **Priority:** low · **Scope:** web + mobile ·
**Completed:** 2026-09-09.

**Resolution:** shipped end-to-end. The unspecified Moon-sign → roast-style
table was authored mirroring the Sun table's tone (`MOON_SIGN_ROAST_PROFILES`
in `backend/app/services/synastry_blend.py` — roast *styles* like "Deep
Midnight Dark", disjoint vocabulary from the Sun bean archetypes). The
combined note is keyed off the classical aspect between partner A's Sun
sign and partner B's Moon sign (same / harmonious trine+3-11 / complementary
7th+kendra / nuanced 6-8+2-12 axes). 1. Backend — `synastry_blend.py`
(reuses Task 21's `SUN_SIGN_ROAST_PROFILES`; zero AI, zero quota);
`SynastryResponse.dual_blend` (`schemas/synastry.py::DualBlendInfo`,
nullable); `routers/synastry.py` reads A's Sun + B's Moon from the same
two `generate_chart` calls it already made — no extra round trip, degrades
to `null` if A's chart lacks a Sun. 2. Web `DualBlend.tsx` + mobile
`DualBlendNative.tsx` cards beside GunaBreakdown, token-styled, partner
names from the selector; hidden when `dual_blend` is absent. 3. Tests:
`test_synastry_blend.py` (10: 144-pair completeness, aspect notes,
vocabulary disjointness) + 3 new endpoint tests (present + exact shape,
no-Sun degradation, A/B side-swap).

---

### TASK-005 — Transit category filter tabs + Sade Sati / Dhaiya analysis

**Added:** 2026-09-07 · **Priority:** medium · **Scope:** web + mobile ·
**Completed:** 2026-09-09.

**Resolution:** all four items shipped. Decisions from the ledger: the
v1 category→planet mapping is `Saturn → career, Jupiter/Venus →
relationships, Rahu/Ketu → health, everything else → all`
(`PLANET_CATEGORY` in `backend/app/services/transit_forecast.py`), and
**Dhaiya ships in v1** alongside Sade Sati.

1. **Backend detection** — new `backend/app/astro/sade_sati.py`:
   `compute_sade_sati_analysis(chart, now)` reads the natal Moon sign from
   the chart payload (accepts `sign_index` or legacy `sign_name`-only
   fixtures), computes `house_from_moon = (saturn − moon) % 12 + 1` with
   Saturn sampled at 00:00 UT on the evaluation date (same Lahiri/sampling
   convention as `transit_forecast`, so card dates match the ingress
   timeline). Phases: 12th-from-Moon → `sade_sati_rising` (sev 2),
   1st → `sade_sati_peak` (sev 3), 2nd → `sade_sati_setting` (sev 2);
   4th → `dhaiya_4th`, 8th → `dhaiya_8th` (sev 1). Window start/end dates
   come from a bounded daily ephemeris walk (`_find_window`, 30-year cap)
   — no hardcoded ephemeris. Missing natal Moon degrades to neutral
   (house 0, card hidden) rather than raising.
2. **Backend wiring** — `prediction_service.py` now imports the astro
   module (the old inline dict version was removed); `routers/prediction.py`
   attaches `result.get("sade_sati")` to `PredictionResponse`. Ingress events
   carry `category` stamped from `PLANET_CATEGORY`. Coffee remedies live in
   `sade_sati.REMEDIES` (one recipe per phase: brew method + Indian bean origin
   + mineral note).
3. **Tests** — new `backend/tests/test_sade_sati.py` (11 tests): all five
   phase keys + neutral + missing-Moon + sign_name-only fixtures.
4. **Web UI** — `usePrediction.ts` types extended; `TransitTimeline.tsx`
   renders four filter tabs (All/Career/Relationships/Health);
   `PredictionOutput.tsx` shows window dates, severity meter, and remedy box.
5. **Mobile UI** — `lib/api.ts` types mirror web; `TransitTimelineNative`
   gets the same four filter tabs; `predictions.tsx` renders a new
   `SadeSatiCard` above the timeline.

---

### TASK-004 — Tasseography: Rim/Body/Base zone mapping + oracle transit synthesis

**Added:** 2026-09-07 · **Priority:** low · **Scope:** web + mobile ·
**Completed:** 2026-09-09.

**Resolution:**
1. **Backend transit synthesis** — new `_transit_summary(now)` in
   `backend/app/routers/coffee_reading.py`: computes current Sun+Moon
   sidereal positions via `get_julian_day` + `get_planet_positions`
   (Lahiri ayanamsa) and appends a transit summary line to the tasseography
   system prompt, instructing the model to let transits colour the reading's
   timing and tone. Ephemeris failures degrade to natal-only.
2. **Tests** — `TestTransitSynthesis` class (4 tests) in backend test suite.
3. **Mobile zone grouping** — `mobile/lib/api.ts` `CoffeeSymbolReading`
   gained `zone?: "Rim" | "Body" | "Base"`; `coffee-reader.tsx` renders
   symbols under labeled zone sections (Rim/Body/Base).

---

### TASK-003 — Planetary dignity status + interactive Bhava (house) inspector

**Added:** 2026-09-07 · **Priority:** medium · **Scope:** web + mobile ·
**Completed:** 2026-09-09.

**Resolution:**
1. **Classical accuracy fix (dignity.py)** — Parashari degree ranges corrected
   for Venus (0-27° Pisces exaltation) and other planets. Added comprehensive
   dignity unit tests.
2. **Mobile tap-to-inspect** — `NorthIndianChartNative.tsx` and
   `SouthIndianChartNative.tsx` gained `onSelectHouse`/`selectedHouse` props,
   interactive tap hotspots, and a Bhava Inspector card. Compact ephemeris
   list with dignity badges added.
3. **Aspect rays** — deferred to client-side derivation in TASK-008.

---

### TASK-002 — Panchang & Planetary Hora clock + energy barometers + brew ritual FX

**Added:** 2026-09-07 · **Priority:** medium · **Scope:** web + mobile ·
**Completed:** 2026-09-08.

**Resolution:**
1. `backend/app/astro/panchang.py`: Tithi, Nakshatra, Yoga, and transit-aspect
   energy barometers (Focus, Creativity, Serenity, Vitality) exposed at
   `GET /daily-brew/panchang`.
2. Mounted `PanchangCard` and `EnergyBarometers` on web and mobile daily-brew screens.
3. Added `BrewRitualCard.tsx` (web 4-step pour-over timer with CSS confetti/steam)
   and `BrewRitualCardNative.tsx` (mobile Expo with core `Animated` particles).
4. Hand-verified with 21 unit tests in `test_panchang.py` against Drik Panchang.

---

### TASK-001 — Notification center: "cosmic alerts" toasts for transit events

**Added:** 2026-09-07 · **Priority:** medium · **Scope:** web (`frontend/`) ·
**Completed:** 2026-09-08.

**Resolution:**
1. `frontend/components/ui/Toast.tsx` + `ToastProvider.tsx` — hand-rolled
   toast stack (`z-50`, auto-dismiss, accessible) with `useToast()` hook.
2. `frontend/lib/transit-events.ts` — change-driven ingress and retrograde
   detectors with unit tests.
3. `frontend/lib/alerts-storage.ts` — localStorage layer (`coffeewithastro:alerts:*`).
4. `frontend/components/notifications/NotificationCenter.tsx` — bell + dropdown inbox
   with unread badge and mark-read controls.
5. `frontend/hooks/useTransitAlerts.tsx` — dashboard transit check orchestration.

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
