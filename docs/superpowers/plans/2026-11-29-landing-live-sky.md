# Landing page: Live Sky and Get started band, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a public Live Sky section (Moon card, graha list, geocentric orrery with a time scrubber) to the home page and fold the consultations block into one tabbed "Get started" band.

**Architecture:** A pure view-model helper (`lib/live-sky.ts`) turns the existing browser engine's output into display data. A client component owns the clock and scrubber. A lazily loaded R3F orrery draws the same data, with an SVG fallback. The home page stays a server component and gains two sections. Task 1 is a hard accuracy gate that blocks everything after it.

**Tech Stack:** Next.js 15 App Router, React 19, Tailwind v4 tokens, `three` + `@react-three/fiber` + `@react-three/drei` (installed), jest + Testing Library; pytest and `pyswisseph` for the reference fixture.

**Spec:** `docs/superpowers/specs/2026-11-29-landing-live-sky-design.md`. Ledger: TASK-059 in `docs/tasks.md`.

**Branch:** implement on a new branch from `main` (suggest `feat/landing-live-sky`), not on `docs/feature-designs`.

## Global Constraints

- Work in `Coding/Self/CoffeeWithAstro` (personal git identity). Never touch global git config.
- Do not change `components/home/CosmicHeroBrew.tsx`.
- No API call and no login for Live Sky; data comes only from `lib/moon-transit-engine.ts`.
- Tailwind classes and design tokens only: no hardcoded colours, no inline styles, no `any`, no new `console.log`, fonts only in `index.scss`.
- Time-dependent values render only after mount (skeleton before), so there is no hydration mismatch.
- Rahu and Ketu always show ℞; Sun and Moon never do.
- Orbs move only when the data changes (live refresh or scrubber); no decorative spin. Only background stars may drift.
- Live refresh every 60 s, paused while the tab is hidden and while scrubbing.
- Scrubber stops: Today, +1 month, +1 year, plus a "Back to today" button.
- `/pricing`, `/contact-us` and `?plan=<id>` links keep working. When `pricing_page` is `HIDDEN`, the Plans tab and tab bar are not rendered.
- Nav anchors: Daily Brew, Live Sky, Philosophy, Get started, plus the flag-gated Pricing link and Contact Us.
- Accuracy pass rule: rashi and nakshatra match the Swiss Ephemeris fixture on every date, except within 0.1 degree of a boundary, where either side is accepted; pada must match outside the same tolerance.
- Run `/pre-check` and `tsc` before pushing. Frontend jest has 6 known pre-existing failures (`plans` and `credit-packs` routes); no new failures.

## Review Focus

- The scrubbed date is Dec 31 or Feb 29 or any month end: month/year jumps (+1 month from Jan 31) must land on a valid date, not roll over twice.
- The visitor's clock is wrong or in a far timezone: displayed "moves into X at HH:MM" must use the visitor's local time zone and match the rashi shown.
- The Moon is within minutes of a sign change when the page loads: the card, list and orrery must agree on the same sign.
- WebGL context creation fails or the tab is backgrounded for hours: the section must still render the static wheel and recover its refresh when visible again.
- `pricing_page` is `HIDDEN`, or there are zero consultation packages: the band must still render without an empty tab bar or a broken layout.

---

### Task 1: Accuracy gate (blocks Tasks 2-6)

**Files:**
- Create: `backend/scripts/gen_sky_fixture.py`
- Create: `frontend/lib/__fixtures__/sky-reference.json`
- Create: `frontend/lib/moon-transit-engine.accuracy.test.ts`

**Interfaces:**
- Produces: the fixture file, an array of `{ isoUtc: string, grahas: Record<"Sun"|"Moon"|"Mars"|"Mercury"|"Jupiter"|"Venus"|"Saturn"|"Rahu"|"Ketu", { longitude: number, signIndex: number, nakshatraIndex: number, pada: number }> }`, and a pass/fail verdict that gates the rest of the plan.

- [ ] **Step 1: Write the generator.** `gen_sky_fixture.py` uses `app.astro.ephemeris` (`get_julian_day`, `get_planet_positions(jd, swe.SIDM_LAHIRI)`) to write at least 12 UTC timestamps: for each of Sun, Moon and Mars one timestamp about 6 hours before and one about 6 hours after a sign ingress; one Moon nakshatra boundary; one Saturn or Jupiter retrograde station; and three ordinary dates (a past one, one near today, one in 2030). Run it from `backend/` and commit the JSON.
- [ ] **Step 2: Write the failing accuracy test** `moon-transit-engine.accuracy.test.ts`: for every fixture entry and graha, call `calculateTransitingPlanets(new Date(isoUtc))` and assert the pass rule above (helper `withinBoundary(longitude, 0.1)`); also log the largest longitude gap per graha. Test names: `matches Swiss Ephemeris rashi and nakshatra on every fixture date`, `pada matches outside the boundary tolerance`.
- [ ] **Step 3: Run it.** `cd frontend && npx jest lib/moon-transit-engine.accuracy.test.ts`. Expected: PASS means continue. FAIL means stop: do not start Task 2. Report the largest gaps to Prateek; the next step is a new design for a public cached backend endpoint (spec "Accuracy", item 5).
- [ ] **Step 4: Note the Rahu/Ketu result.** If the backend uses the true node and the engine the mean node, record that in the test file header and make the display wording say "mean node" (spec item 6).
- [ ] **Step 5: Commit.**
```bash
git add backend/scripts/gen_sky_fixture.py frontend/lib/__fixtures__/sky-reference.json frontend/lib/moon-transit-engine.accuracy.test.ts
git commit -m "test(sky): Swiss Ephemeris accuracy gate for the browser engine"
```

### Task 2: Live Sky view-model helper

**Files:**
- Create: `frontend/lib/live-sky.ts`
- Test: `frontend/lib/live-sky.test.ts`

**Interfaces:**
- Consumes: `calculateTransitingPlanets(date, referenceSignIndex?)` and `calculateMoonIngressSchedule(...)` from `lib/moon-transit-engine.ts` (read the latter's signature at line ~603 first).
- Produces:
```ts
export interface GrahaRow { name: string; glyph: string; signIndex: number; signName: string; nakshatraName: string; pada: number; retrograde: boolean; longitude: number }
export interface MoonCardView { illuminationPct: number; phaseName: string; waxing: boolean; tithiName: string; paksha: "Shukla" | "Krishna"; signName: string; nakshatraName: string; pada: number; nextSignName: string; nextSignAt: Date }
export interface OrreryOrb { name: string; glyph: string; longitude: number; orbit: number; signName: string; nakshatraName: string; pada: number }
export interface LiveSkyView { asOf: Date; moon: MoonCardView; grahas: GrahaRow[]; orbs: OrreryOrb[] }
export function buildLiveSky(date: Date): LiveSkyView
export function orbPosition(longitudeDeg: number, radius: number): { x: number; z: number }
export function addMonthsClamped(date: Date, months: number): Date
```

- [ ] **Step 1: Write failing tests.** `grahas` has exactly 8 rows in order Sun, Mars, Mercury, Jupiter, Venus, Saturn, Rahu, Ketu and no Moon row; Rahu and Ketu rows have `retrograde: true` for several dates, Sun never; Ketu longitude is Rahu's plus 180 mod 360; `moon.waxing === (paksha === "Shukla")`; `nextSignAt` is after `asOf`; `orbPosition(0, 10)` is `{x: 0, z: -10}` and `orbPosition(90, 10)` is about `{x: 10, z: 0}`; `addMonthsClamped(new Date(2027, 0, 31), 1)` is Feb 28 2027 and from Feb 29 2028 plus 12 months is Feb 28 2029; `orbs` carry the same longitude, sign, nakshatra and pada as the matching `grahas` row.
- [ ] **Step 2: Run to confirm failure.** `cd frontend && npx jest lib/live-sky.test.ts`; expected FAIL (module not found).
- [ ] **Step 3: Implement** the interfaces above in `lib/live-sky.ts`, forcing `retrograde: true` on Rahu and Ketu rows and mapping engine output to the view types; `orbit` is an index 1-9 by planet, Moon innermost.
- [ ] **Step 4: Run to confirm pass,** then `npx tsc --noEmit`.
- [ ] **Step 5: Commit.** `git add frontend/lib/live-sky.ts frontend/lib/live-sky.test.ts && git commit -m "feat(sky): live sky view-model helper"`

### Task 3: Clock hook and Live Sky section (Moon card and graha list)

**Files:**
- Create: `frontend/hooks/useLiveSkyDate.ts`, `frontend/components/home/LiveSky.tsx`, `frontend/components/home/MoonCard.tsx`, `frontend/components/home/GrahaList.tsx`
- Test: `frontend/hooks/useLiveSkyDate.test.ts`, `frontend/components/home/LiveSky.test.tsx`

**Interfaces:**
- Consumes: `buildLiveSky`, `addMonthsClamped`, types from Task 2; `MoonGraphic` from `components/dashboard/MoonGraphic.tsx` (`illuminationPercent`, `waxing`, `size`).
- Produces:
```ts
export function useLiveSkyDate(refreshMs?: number): { date: Date | null; isLive: boolean; scrubTo(date: Date): void; backToToday(): void }
export function LiveSky(): JSX.Element
export function MoonCard(props: { moon: MoonCardView }): JSX.Element
export function GrahaList(props: { grahas: GrahaRow[] }): JSX.Element
```

- [ ] **Step 1: Write failing hook tests** (fake timers): `date` is null before mount; after mount it is set; advancing 60 s updates it; the interval does not fire while `document.hidden` is true and resumes on `visibilitychange`; after `scrubTo(x)` the date stays x across 60 s and `isLive` is false; `backToToday()` resumes live updates.
- [ ] **Step 2: Run to confirm failure.** `cd frontend && npx jest hooks/useLiveSkyDate.test.ts`; expected FAIL.
- [ ] **Step 3: Implement the hook** (`useEffect`, `setInterval`, visibility listener, cleanup).
- [ ] **Step 4: Write failing component tests.** `LiveSky` shows a skeleton (`data-testid="live-sky-skeleton"`) before mount; afterwards the Moon card shows rashi, nakshatra and pada; the list has 8 rows with ℞ on exactly Rahu and Ketu rows; an "as of" stamp is shown and changes to the scrubbed date after `scrubTo`.
- [ ] **Step 5: Implement** `LiveSky`, `MoonCard`, `GrahaList` with tokens and `GlassCard`; times formatted with `toLocaleTimeString` in the visitor's zone. If the Living Sky plan (`2026-11-29-living-sky-motion.md`) has landed, `LiveSky` also calls `useSuppressSkyPlanets()` so the background's decorative planets are hidden while real positions are shown; otherwise the Living Sky plan's task 8 adds that call.
- [ ] **Step 6: Run both test files and `npx tsc --noEmit`; expected PASS.**
- [ ] **Step 7: Commit.** `git add frontend/hooks frontend/components/home && git commit -m "feat(sky): live sky clock, Moon card and graha list"`

### Task 4: Orrery (SVG fallback first, then the 3D scene) and scrubber

**Files:**
- Create: `frontend/components/home/SkyOrreryFallback.tsx`, `frontend/components/home/SkyOrreryScene.tsx`, `frontend/components/home/SkyOrrery.tsx`, `frontend/components/home/SkyScrubber.tsx`
- Modify: `frontend/components/home/LiveSky.tsx`
- Test: `frontend/components/home/SkyOrreryFallback.test.tsx`, `frontend/components/home/SkyScrubber.test.tsx`, `frontend/components/home/SkyOrrery.test.tsx`

**Interfaces:**
- Consumes: `OrreryOrb`, `orbPosition` (Task 2); `ZODIAC_SIGNS` and nakshatra data from the engine.
- Produces:
```ts
export function SkyOrreryFallback(props: { orbs: OrreryOrb[] }): JSX.Element
export function SkyOrreryScene(props: { orbs: OrreryOrb[] }): JSX.Element
export function SkyOrrery(props: { orbs: OrreryOrb[] }): JSX.Element
export function SkyScrubber(props: { value: Date; isLive: boolean; onChange(date: Date): void; onBackToToday(): void }): JSX.Element
```

- [ ] **Step 1: Write failing fallback tests.** Renders one marker per orb at `orbPosition`; an outer ring of 12 rashi labels; each marker has an accessible label "Saturn, Pisces, Uttara Bhadrapada pada 3" matching the list.
- [ ] **Step 2: Implement `SkyOrreryFallback`** (static SVG, tokens only); run its test.
- [ ] **Step 3: Write failing scrubber tests.** A slider with marked stops Today, +1 month, +1 year; moving it calls `onChange` with a date computed by `addMonthsClamped`; the "Back to today" button appears only when not live and calls `onBackToToday`.
- [ ] **Step 4: Implement `SkyScrubber`;** run its test.
- [ ] **Step 5: Write failing `SkyOrrery` tests.** With `matchMedia('(prefers-reduced-motion: reduce)')` true it renders the fallback; with WebGL unavailable (mock `HTMLCanvasElement.getContext` returning null) it renders the fallback; otherwise it dynamically loads the scene only after the container intersects the viewport (mock `IntersectionObserver`).
- [ ] **Step 6: Implement `SkyOrreryScene` (R3F, 12 rashi ring, nakshatra ticks, concentric orbits, orbs at `orbPosition`, smooth transition when `orbs` change, gentle tilt-limited `OrbitControls`, stars) and `SkyOrrery` (`next/dynamic`, `ssr: false`, IntersectionObserver, fallbacks).** Follow the mocking approach in `components/chart/ThreeDChartViewer.test.tsx`. Wire `SkyOrrery` and `SkyScrubber` into `LiveSky`, driven by the same `date`.
- [ ] **Step 7: Run the three test files and `npx tsc --noEmit`; expected PASS.**
- [ ] **Step 8: Commit.** `git add frontend/components/home && git commit -m "feat(sky): orrery with SVG fallback and time scrubber"`

### Task 5: Get started band

**Files:**
- Create: `frontend/components/home/GetStartedBand.tsx`
- Modify: `frontend/app/page.tsx`
- Test: `frontend/components/home/GetStartedBand.test.tsx`, `frontend/app/page.test.tsx`

**Interfaces:**
- Consumes: `ConsultationPackage`, `ContactInfo`, `formatInr`, `buildWhatsAppUrl` from `lib/contact-config`.
- Produces:
```ts
export function GetStartedBand(props: { packages: ConsultationPackage[]; contactInfo: ContactInfo; showPlans: boolean; defaultWhatsAppUrl: string }): JSX.Element
```

- [ ] **Step 1: Write failing band tests.** With `showPlans` true there are two tabs (Plans, 1-on-1 Consults); default tab is Consults (plan-level call, keeps today's links in the first paint); with `showPlans` false there is no tab bar and no Plans content; Consults renders one `/contact-us?plan=<id>` link per package with the formatted price; zero packages shows the existing "No consultation sessions" message; the contact strip shows email, phone and a WhatsApp link equal to `defaultWhatsAppUrl`; the Plans tab shows static teaser copy and a link to `/pricing`.
- [ ] **Step 2: Run to confirm failure.** `cd frontend && npx jest components/home/GetStartedBand.test.tsx`; expected FAIL.
- [ ] **Step 3: Implement `GetStartedBand`** (client component, `id="get-started"`), reusing the existing row markup from `app/page.tsx`.
- [ ] **Step 4: Update `app/page.tsx`.** Replace the Consultations section with `<GetStartedBand ... showPlans={showPricing} />`; insert a section `id="live-sky"` containing `<LiveSky />` between the hero and Philosophy; tighten Philosophy spacing and intro copy; nav anchors per Global Constraints (desktop and mobile); keep the Pricing and Contact Us links.
- [ ] **Step 5: Update `app/page.test.tsx`.** Mock `@/components/home/LiveSky`; keep the existing package-link and WhatsApp assertions; add: nav contains anchors `#daily-brew`, `#live-sky`, `#philosophy`, `#get-started`; Pricing link absent when the `pricing_page` mode is `HIDDEN`.
- [ ] **Step 6: Run both test files; expected PASS.** Then run the full suite `cd frontend && npx jest` and confirm only the 6 known failures remain.
- [ ] **Step 7: Commit.** `git add frontend/components/home frontend/app/page.tsx frontend/app/page.test.tsx && git commit -m "feat(home): Get started band and live sky section on the landing page"`

### Task 6: Footer wording, browser check, ledger

**Files:**
- Modify: `frontend/app/page.tsx` (footer text only if the gate or Rahu node result requires it), `docs/tasks.md`, `docs/ui-features-web.md`

- [ ] **Step 1: Footer wording.** Keep "Swiss Ephemeris Precision" only if Task 1 passed within the stated tolerance; otherwise soften it. Apply the same decision to the sign-in page's copy.
- [ ] **Step 2: Browser check** at 1360 px and 390 px, both themes (`cosmic-dark`, `latte-light`), with reduced motion on, with WebGL disabled, and with `pricing_page` HIDDEN. Confirm no hydration warnings in the console and that the orrery matches the list.
- [ ] **Step 3: Quality gates.** `/pre-check`, `cd frontend && npx tsc --noEmit`, full `npx jest`.
- [ ] **Step 4: Ledger and docs.** Mark TASK-059 sub-tasks done in `docs/tasks.md` and add the new surfaces to `docs/ui-features-web.md`.
- [ ] **Step 5: Commit and push the branch.**
```bash
git add docs/tasks.md docs/ui-features-web.md frontend/app/page.tsx
git commit -m "docs(sky): ledger and surface inventory for the live sky section"
git push -u origin HEAD
```
