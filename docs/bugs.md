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
> Last updated: 2026-10-09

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

### BUG-014 — Divisional chart tab: smaller chart and misplaced Expand button (look & feel diverges from the North Indian tab)

**Reported:** 2026-10-08 (user: "divisional charts are not like main chart in size and expand button there comes inside chart. look and feel should be same like north indian chart")

**Priority:** low (UX polish) · **Scope:** web (`frontend/components/chart/ChartTabs.tsx`, divisional branch ~lines 472-536).

**Symptom:** The Divisional tab's chart renders smaller than the North/South tab's chart, and its "Expand" button sits floating on top of the chart area (overlapping it) instead of in the toolbar row above, where the North/South tab puts it next to the Lagna selector.

**Root cause (verified in code):** the two branches build their toolbar differently:
- North/South: the Expand button lives in a `flex w-full flex-wrap items-center justify-between gap-3 pb-4` header row beside `renderLagnaSelector(...)` (`ChartTabs.tsx:427-442`), and the chart is in `w-full max-w-[540px] shrink-0 aspect-square`.
- Divisional: the button is `absolute top-4 right-4 z-10` inside the GlassCard (`ChartTabs.tsx:489-501`), so it overlaps the chart, and the card's `justify-center` + the absence of the shared header row produce the smaller/different layout.

**Fix hints:** restructure the divisional card to use the same header row (Lagna-style controls row with the Expand button at the right, `pb-4`) and the same `max-w-[540px] aspect-square` chart container; drop the absolute positioning. The expanded-modal branch (lines 597-609) can stay. Keep the `data-testid="expand-divisional-chart-button"`.

**Done when:** the Divisional tab's chart occupies the same footprint as North/South, the Expand button sits in the toolbar row (not on the chart), and the modal still opens.

---

### BUG-015 — Planetary Positions card grid is bulky/repetitive (redesign wanted)

**Reported:** 2026-10-08 (user: "planetary position cards which we show at the bottom takes lot of real estate and looks repitative, some good way to design and show it")

**Priority:** low (UX polish) · **Scope:** web (`frontend/components/chart/PlanetTable.tsx`) + mobile equivalent in `mobile/app/(tabs)/kundlis/[id]/chart.tsx` if the same card grid is ported there.

**Symptom:** `PlanetTable` renders one large GlassCard per body (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4`), each with 4 labelled fields (Sign/Degree/Nakshatra/Pada) — up to 13 bodies incl. Ascendant/Uranus/Neptune/Pluto — dominating the bottom of the chart page and repeating the same fields 13 times.

**Fix hints (directions to weigh, user to pick):** a compact table (one row per graha, columns Sign | Degree | Nakshatra-Pada | badges) — the densest option and consistent with the KP/ephemeris tables; a single card with 9 classical grahas at full detail and a collapsed "outer planets" row; or a toggle between chart-aligned card view and compact table. Design system: keep theme tokens, `GlassCard`, dignity/retrograde/combust/AK-AmK badges. Note the mobile ephemeris list already shows the compact-row pattern that could be mirrored.

**Done when:** the chart page bottom section is visibly more compact (user-approved design), all current data (incl. badges) remains reachable, and jest + tsc stay green.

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

### BUG-005 — Mobile refresh-token rotation is stateless & non-atomic (SECURITY, residual)

**Status:** **Resolved 2026-09-09** (see RESOLVED-2026-09-09 — DB-backed
refresh-token rotation at the bottom of file).

---

### BUG-006 — Admin-UI lockout is per-process in-memory (SECURITY, residual)

**Status:** **Resolved 2026-09-09** (see RESOLVED-2026-09-09 — shared
DB-backed admin lockout at the bottom of file).

---

### BUG-019 — Transit tab shows "Chandrashtama" for house 8 in the Lagna lens, where it isn't Chandrashtama

**Reported:** 2026-10-08 (found in code review of the TASK-042 dual-lens transit merge; not user-reported)

**Priority:** low · **Scope:** web (`frontend/components/chart/TransitChart.tsx`, `frontend/components/chart/transit/TransitNorthChart.tsx`, `TransitCircularWheel.tsx`, `TransitSouthChart.tsx`) + mobile mirrors in `mobile/components/chart/transit/`.

**Symptom:** Chandrashtama is *by definition* the Moon transiting the 8th house counted from the natal Moon. In the merged dual-lens Transit tab, the "8th house" highlighting/labels are applied regardless of the active lens: with the Lagna lens active, house 8 is still tinted red and labelled "⚠️ Chandrashtama" (TransitNorthChart.tsx:43 `houseNum === 8` uses the lens-relative house number, not the Moon-lens house), and the single-view legend says `viewMode === "moon" ? "Chandrashtama" : "8th house"` (TransitChart.tsx:645) while the moon-card HUD gates the "Chandrashtama Active" badge on `houseFromMoon === 8` (correct) — so the chart shading and the HUD can disagree in the Lagna lens.

**Why it matters:** astrology-correctness bug in a flagship tab; a user reading the Lagna lens is told the Moon is in Chandrashtama whenever it merely sits in the 8th house from Lagna.

**Fix hints:** in the chart components, key the Chandrashtama treatment off `analytics.transits.moon.houseFromMoon === 8` (already computed and passed down via `renderProps`) instead of the geometric `house === 8`, or pass `isChandrashtama` through `TransitRenderProps`. Keep the generic "8th house" tint for house 8 in the Lagna lens if a highlight is still wanted, but with neutral/amber styling and no Chandrashtama label.

**Done when:** in the Lagna lens no "Chandrashtama" text/badge appears anywhere unless the Moon is simultaneously in the 8th from the natal Moon; the Moon lens is unchanged; both platform mirrors and their tests updated.

---

### BUG-020 — Client transit engine (`moon-transit-engine.ts`) puts Mars, Mercury, Venus, Jupiter and Saturn tens of degrees off, and never reports retrograde

**Reported:** 2026-10-09 (found while verifying BUG-018; not user-reported)

**Priority:** medium · **Scope:** web (`frontend/lib/moon-transit-engine.ts`, used by `frontend/components/chart/TransitChart.tsx` and `frontend/components/dashboard/CosmicSky.tsx`) + the verbatim mobile copy `mobile/lib/moon-transit-engine.ts` (keep in sync).

**Symptom:** `calculateTransitingPlanets` is only accurate for the Sun, Moon and (roughly) the nodes. Measured against Swiss Ephemeris (sidereal Lahiri, via `backend/app/astro/ephemeris.py`), engine minus true longitude, in degrees:

| date | Mars | Mercury | Jupiter | Venus | Saturn | Rahu |
|---|---|---|---|---|---|---|
| 2025-01-15 | -0.5 | +22.5 | +7.1 | -86.4 | +4.1 | +1.3 |
| 2026-04-01 | -13.5 | +32.9 | +10.6 | -64.6 | -1.0 | -1.4 |
| 2026-10-09 | -36.7 | -42.4 | -9.1 | -60.3 | +0.1 | -1.8 |
| 2027-06-15 | +37.3 | -6.6 | +9.1 | -30.9 | -5.7 | +1.4 |

Sun and Moon are within 0.05 deg on all four dates. Retrograde is hardcoded `false` for every planet (`buildPlanetPosition(..., false, ...)` calls at `moon-transit-engine.ts:~403-411`) and speeds are constants, so a retrograde Saturn/Jupiter/Mars/Mercury/Venus is never shown as such. So Mars/Mercury/Venus are usually in the wrong sign.

**Root cause (verified):** the five planets use hand-rolled mean-longitude formulas with a single sine "equation of centre" term (e.g. Jupiter `34.35 + 3034.906*t + 5.55*sin(M)`, `moon-transit-engine.ts:~381-394`); Mercury and Venus are modelled as the Sun plus a sine term, which cannot reproduce heliocentric-to-geocentric motion. The file header claims VSOP87 / Meeus precision; the code does not implement it.

**Impact:** the Transit tab's play/scrub mode runs entirely on this engine; it only snaps to the backend snapshot (`useTransitSnapshot`) when paused, so animated positions, ingress dates for these planets and the first paint before the snapshot returns can be wrong. The dashboard radar (BUG-018) avoids the problem by showing only sign + lord until the snapshot arrives, and by showing just the Sun, Moon, Jupiter and Saturn.

**Fix hints:** (a) replace the five formulas with a real ephemeris series, e.g. a truncated VSOP87 set or the MIT-licensed `astronomy-engine` package (dependency decision for the owner), keeping the Sun/Moon code which is accurate; (b) derive `isRetrograde` and `speed` numerically from the longitude change over +/-1 day instead of hardcoding; (c) alternatively fetch a batch of positions from the backend for the visible range and drop the client formulas. Update the mobile copy in the same change. Add a regression test with fixture longitudes generated from the backend (the table above is a starting set) asserting a tolerance (say 0.5 deg) over 2020-2035 and retrograde on a known retrograde date.

**Done when:** engine longitudes for Mars-Saturn are within the stated tolerance of Swiss Ephemeris on the fixture dates, retrograde is reported for known retrograde periods, web and mobile engines are identical, and jest stays green.

---

### BUG-008 — Biometric login flow verified only by code-trace (QUALITY)

**Files:** `mobile/lib/auth.tsx`, `mobile/lib/secure-store.ts` (refresh token in `expo-secure-store`).
**Risk:** Task 45's biometric unlock path was never exercised on a real device (Expo Go deferred — modern Google auth needs a dev build).
**Done when:** dev build (`npx expo run:android`) → sign in → enable biometric → kill app → biometric unlock restores session without Google re-auth.

---

## Resolved

### RESOLVED-2026-10-09 — Dashboard radar was hardcoded and there were no personalised transit alerts (BUG-018)
**Reported:** 2026-10-08 (user: "cosmic alerts should be shown for selected or default birth chart as well based on transits happening in a short way like moon transited to taurus in 2nd house...")
**Root cause:** `app/dashboard/page.tsx` rendered four literal tiles ("Sun in Leo", "Moon in Taurus", "Jupiter in Taurus", "Saturn in Aquarius") regardless of the sky, and nothing surfaced per-chart transits on the dashboard.
**Fix (commit `506e493`):** new client component `frontend/components/dashboard/CosmicSky.tsx` replaces the static card (same place, bottom of the dashboard). Radar tiles show the real current sign of the Sun/Moon/Jupiter/Saturn; until the backend Swiss Ephemeris snapshot for the active kundli arrives they show only sign + lord (the client engine is inaccurate, see BUG-020), then degree, nakshatra, dignity and retrograde. A "Your cosmic alerts" block lists up to five lines from the existing `GET /api/transit-snapshot/[id]` (no new endpoint): Moon sign + house from Lagna and from the natal Moon, Chandrashtama (8th from the natal Moon only), next Moon ingress with countdown (flags Chandrashtama start), Jupiter and Saturn gochara (favourable / blocked by Vedha / retrograde / Sade Sati phase). Pure logic in `frontend/lib/cosmic-alerts.ts`. The alerts block is gated on the `transit_chart` feature being available, so a Premium setting does not leak analysis to free users. Tests: `lib/cosmic-alerts.test.ts`, `components/dashboard/CosmicSky.test.tsx`.
**Not done / caveats:** mobile port is not done (ledger scoped web first); the card was left at the bottom of the dashboard rather than moved under the hero; positions are computed once on page load (no live refresh); not verified in a browser.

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
