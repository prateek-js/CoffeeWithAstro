# Chart Lab Completion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish the existing Chart Lab branch with plain-text Practice charts, stateless Moment charts, shared results and explicit Moment saving.

**Architecture:** Preserve commits `54d2568` through `a3c7828` for the chart compute core, `POST /chart/moment` and browser Vimshottari logic. Finish the pure browser parser and placement pipeline, feed both tabs into one result component, proxy Moment requests through Next, and save only by calling the existing kundli route.

**Tech Stack:** Existing Next.js, React, TypeScript, Jest/Testing Library, FastAPI, pytest and Tailwind tokens.

**Spec:** `docs/superpowers/specs/2026-11-29-chart-lab-design.md`

## Global Constraints

- Work in `/Users/pdesai/Coding/Self/CoffeeWithAstro-wt/chart-lab`; preserve the user's untracked WIP and the unrelated changes in the primary worktree.
- No predictions, interpretations, rules-engine runs or AI readings in Chart Lab.
- Practice is client-only, whole-sign houses and at most 500 entered characters; unrecognised/conflicting text never silently resolves.
- Practice charts have Copy text/Copy link, never Save. Moment charts save only after an explicit click through `POST /api/kundli`.
- The resolved moment time zone is read-only; preview and saving both use coordinates and the existing kundli timezone behavior.
- `chart_lab` defaults to FREE, page audience is `both`, GENERAL gets plain labels and ASTROLOGER classical labels.
- No TypeScript `any`, inline styles, hardcoded colors, new `console.log` or new dependencies without a separately approved reason.
- Do not commit or push unless explicitly instructed by the user.

## Review Focus

- Incorrect WIP expectations must not drive incorrect astrology: Moon in Taurus is sign index 1; parser tests are corrected against the spec before implementation.
- Nakshatras spanning a sign boundary require enough pada/sign information; the conversion never guesses silently.
- Double-clicks, retries and free-limit responses create at most one kundli and preserve the entered Moment.
- Practice links cap text at 500 UTF-16 characters and odd Unicode does not break URL round trips.
- A public Research chart must not display fabricated degrees: add an opt-out for planet detail hover in the shared chart renderer for Research Lab to use later.

---

### Task 1: Complete and validate the plain-text parser

**Files:**
- Modify: `frontend/lib/chart-lab/vocabulary.ts`, `frontend/lib/chart-lab/parse-chart-text.test.ts`
- Create: `frontend/lib/chart-lab/parse-chart-text.ts`

**Interfaces:**
- Produces `PlanetName`, `Placement`, `ParseIssue`, `ParseResult`, `MAX_CHART_TEXT_LENGTH = 500` and `parseChartText(text: string): ParseResult` using the types already pinned by the WIP test.
- Exposes `CHART_PLANET_ORDER = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"]`; this is distinct from Vimshottari lord order.

- [ ] **Step 1: Establish the landed baseline.** Run `cd backend && python -m pytest tests/test_chart_service.py tests/test_chart_moment.py -q`, then `cd frontend && npx jest lib/chart-lab/vimshottari.test.ts --runInBand`. Expected: existing completed work passes; investigate rather than rewrite unrelated failures.
- [ ] **Step 2: Reconcile the WIP test with the design without weakening it.** Change the uppercase example's Moon-in-Taurus assertion from sign 0 to sign 1. Keep source fragments, conflicts, 500-character boundaries, missing ascendants and straddling-nakshatra cases binding.
- [ ] **Step 3: Run `npx jest lib/chart-lab/parse-chart-text.test.ts --runInBand`.** Expected: FAIL because `parse-chart-text.ts` is absent, or precise failures if WIP has since appeared.
- [ ] **Step 4: Implement the deterministic tokenizer/parser and canonical planet order.** Use existing vocabulary; preserve exact fragments; mirror Rahu/Ketu; merge compatible duplicate details; return issues rather than throwing for empty, overlong, Unicode or unknown text.
- [ ] **Step 5: Run the parser tests and TypeScript.** Run `npx jest lib/chart-lab/parse-chart-text.test.ts lib/chart-lab/vimshottari.test.ts --runInBand && npx tsc --noEmit`. Expected: PASS.

### Task 2: Convert placements and implement Fill the rest

**Files:**
- Create: `frontend/lib/chart-lab/placements-to-chart.ts`, `frontend/lib/chart-lab/placements-to-chart.test.ts`

**Interfaces:**
- Produces `placementsToChartPlanets(result: ParseResult): { planets: ChartPlanet[]; ascSignIndex: number | null; moonLongitude: number | null; moonApproximate: boolean }`.
- Produces `fillTheRest(result: ParseResult, random?: () => number): ParseResult`; `filled` names only planets added by the helper.
- Uses `CHART_PLANET_ORDER`, `ZODIAC_SIGNS`, `NAKSHATRAS` and `ChartPlanet` without network calls.

- [ ] **Step 1: Write failing tests** for all 12 ascendants, whole-sign wraparound, sign/nakshatra/pada/retrograde conversion, degree midpoint behavior, sign-only Moon returning no dasha longitude, Rahu/Ketu opposition, missing ascendants and straddling-nakshatra errors.
- [ ] **Step 2: Add a seeded 200-iteration fill test.** Typed placements never move; every planet is placed; Rahu/Ketu remain opposite; Mercury is within one sign of a placed Sun and Venus within two when those constraints are satisfiable; a second call reshuffles only `filled` planets. Impossible user-supplied constraints remain visible as conflicts rather than moving typed placements.
- [ ] **Step 3: Run `npx jest lib/chart-lab/placements-to-chart.test.ts --runInBand`.** Expected: FAIL because the module is absent.
- [ ] **Step 4: Implement minimal pure conversion/shuffling.** Use injectable randomness and return a new result; no mutation or cryptographic/network dependency.
- [ ] **Step 5: Run Task 1–2 tests and `npx tsc --noEmit`.** Expected: PASS.

### Task 3: Shared labels and reduced-precision-capable result view

**Files:**
- Create: `frontend/lib/chart-lab/labels.ts`, `frontend/lib/chart-lab/labels.test.ts`
- Create: `frontend/components/chart-lab/ChartLabResult.tsx`, `frontend/components/chart-lab/ChartLabResult.test.tsx`
- Modify: `frontend/components/chart/NorthIndianChart.tsx`, `frontend/components/chart/SouthIndianChart.tsx` and their focused tests

**Interfaces:**
- Produces `labelsFor(profile: UserProfile): ChartLabLabels`.
- Produces `ChartLabResult(props: { planets: ChartPlanet[]; ascSignIndex: number | null; dasha: DashaSummary | null; dashaHint?: string; unplaced?: string[]; profile: UserProfile })`.
- Adds `showPlanetHoverDetails?: boolean`, default `true`, to both chart renderers. `false` suppresses the precision-bearing hover card; Research Lab will use this later.

- [ ] **Step 1: Write failing labels/result tests** for GENERAL versus ASTROLOGER copy, ascendant/Moon/nakshatra summary, sign-house-nakshatra-pada-retrograde table, North/South toggle, dasha order/balance/approximation and unplaced/dasha hints.
- [ ] **Step 2: Add renderer tests showing default hover behavior remains and `showPlanetHoverDetails={false}` renders no longitude/degree hover content.** Run to verify the new option fails before implementation.
- [ ] **Step 3: Implement shared results and the renderer option.** Reuse existing SVG charts; do not create alternative chart geometry or display fabricated precision.
- [ ] **Step 4: Run focused chart/result/label tests and `npx tsc --noEmit`.** Expected: PASS.

### Task 4: Practice tab and shareable links

**Files:**
- Create: `frontend/components/chart-lab/PracticeTab.tsx`, `frontend/components/chart-lab/PracticeTab.test.tsx`

**Interfaces:**
- Produces `PracticeTab(props: { profile: UserProfile; initialText?: string })`.
- Uses a 250 ms debounce and `?practice=<encoded text>`; no server storage and no fetch call.

- [ ] **Step 1: Write failing tests** for examples, chips/issues, missing ascendant, Fill the rest button/phrase, no network call, no Save button, Moon dasha hint, Copy text and Copy link.
- [ ] **Step 2: Test round trips** for initial text, spaces, `&`, emoji and non-Latin text; exactly 500 characters works and 501 disables link copying with a visible message.
- [ ] **Step 3: Run `npx jest components/chart-lab/PracticeTab.test.tsx --runInBand`.** Expected: FAIL before implementation.
- [ ] **Step 4: Implement the controlled tab with accessible labels, issue regions and existing UI/Tailwind components.** Do not add predictions or Save.
- [ ] **Step 5: Run Tasks 1–4 frontend tests and `npx tsc --noEmit`.** Expected: PASS.

### Task 5: Moment proxy and chart form

**Files:**
- Create: `frontend/app/api/chart-lab/moment/route.ts`, `frontend/app/api/chart-lab/moment/route.test.ts`
- Create: `frontend/components/chart-lab/MomentTab.tsx`, `frontend/components/chart-lab/MomentTab.test.tsx`

**Interfaces:**
- Proxy accepts `{ date, time, latitude, longitude, houseSystem? }`, maps to the FastAPI snake-case request and passes encrypted bytes through unchanged; unauthorized or invalid requests make no outbound call.
- `MomentTab` reuses `LocationAutocomplete`, decrypts with AAD `"moment"`, attaches house numbers and passes the backend dasha through `summaryFromBackendTree`.

- [ ] **Step 1: Write failing route tests** for 401, malformed JSON/date/time/coordinates, valid bearer forwarding, binary status/body passthrough, non-2xx upstream errors and thrown fetch becoming 502.
- [ ] **Step 2: Implement the proxy** after `app/api/chart/[id]/route.ts`, with local strict input validation and no chart/kundli writes; run its test to PASS.
- [ ] **Step 3: Write failing Moment UI tests** for required fields, selected coordinates, “Now, here”, successful result/dasha display, visible read-only `birth_timezone`, backend 422 message and no Save before a result.
- [ ] **Step 4: Implement the form and result flow.** Keep the last successful request data for Task 6 and ignore stale responses when a newer request finishes.
- [ ] **Step 5: Run proxy, Moment and Task 3 result tests and `npx tsc --noEmit`.** Expected: PASS.

### Task 6: Explicit Moment saving and reusable limit feedback

**Files:**
- Create: `frontend/components/chart-lab/SaveMomentChart.tsx`, `frontend/components/chart-lab/SaveMomentChart.test.tsx`
- Create: `frontend/components/kundli/KundliLimitNotice.tsx`, `frontend/components/kundli/KundliLimitNotice.test.tsx`
- Modify: `frontend/components/kundli/KundliForm.tsx`, `frontend/components/chart-lab/MomentTab.tsx` and their tests

**Interfaces:**
- `SaveMomentChart` receives `{ moment: { date, time, placeLabel, latitude, longitude }, chartCount: number; maxFreeKundlis: number | null; showUpgrade: boolean }`.
- `KundliLimitNotice` owns the existing limit copy, Premium link gating and Manage Charts link used by both flows.

- [ ] **Step 1: Characterize the existing `KundliForm` limit behavior in `KundliLimitNotice`, then replace its inline block without changing existing test outcomes.** Run Kundli form/notice tests.
- [ ] **Step 2: Write failing Save tests** for prefilled/editable name, exact existing POST body, no request before click, double-click single request, success linking to the saved id, 403 limit notice, network failure recovery and free-versus-Premium counter visibility.
- [ ] **Step 3: Implement with an in-flight/success guard and wire it after the last successful Moment result only.** Disable Save for stale results; the server remains the authoritative limit check.
- [ ] **Step 4: Run Save, limit, Moment and existing Kundli tests and `npx tsc --noEmit`.** Expected: PASS.

### Task 7: Page registration and whole-feature verification

**Files:**
- Create: `frontend/app/dashboard/chart-lab/page.tsx`, `frontend/app/dashboard/chart-lab/page.test.tsx`
- Modify: `frontend/lib/feature-flags.ts`, `frontend/lib/dashboard-tabs.ts`, `frontend/lib/user-profile.ts`, their pinned tests and `frontend/lib/command-palette.test.ts`
- Modify: `docs/tasks.md`, `docs/ui-features-web.md`

- [ ] **Step 1: Write failing page/registry tests** for signed-out redirect with a safe callback URL, both profile audiences, Practice query hydration, `chart_lab` default FREE, FeatureGate hidden/disabled/Premium behavior and command/nav inclusion.
- [ ] **Step 2: Implement the server page and registration.** Load profile, save counter, subscription and max-free settings server-side; wrap both tabs in the existing FeatureGate so flags behave like other dashboard pages.
- [ ] **Step 3: Run focused frontend tests, `npx jest --runInBand`, `npx tsc --noEmit`, the pre-check skill and full backend pytest.** Compare failures against the established baseline and do not claim pre-existing failures as new.
- [ ] **Step 4: Exercise the running app at 1360 px and 390 px in both themes/profiles.** Verify all parser examples, Fill the rest, Unicode link round-trip, a known saved-kundli-equivalent Moment, DST rendering, read-only timezone and saving below/at the cap; record any environment-blocked checks rather than marking them passed.
- [ ] **Step 5: Update TASK-057 and the surface inventory**, including the existing no-rate-limit gap. Preserve other pending ledger edits; do not claim legal/browser verification that did not occur.
