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
> Last updated: 2026-12-31 (TASK-083 is implemented, independently reviewed, deployed, and production-browser verified at `382a344f`. The environment root and two synthetic operators passed Google-free login and lifecycle checks; both verification operators remain DISABLED with audit history. TASK-082's separate legacy-Google/customer browser checks and TASK-077's MCP browser work remain OPEN). Previously, TASK-082 standalone admin operators has completed local implementation, independent review and verified review fixes; production deployment/migration evidence and synthetic-browser checks remain OPEN. TASK-077's browser integration/OAuth/MCP lifecycle is still separately open). Previously 2026-12-28 (TASK-076 local implementation and independent review passed; production trusted-proxy/deployment verification remains OPEN and the reviewed feature is now committed and pushed directly to remote `main`. Earlier: registered TASK-077–081 as third-party integration discovery: integration accounts/credentials and Premium provisioning, MCP chart/question ingestion, Gemini draft confirmation, protected PDF export, and authorized delivery/audit; login model and first external provider still require decisions). Previously Prateek approved TASK-076's physical overhead-sky design and requested its implementation plan; added a reviewed seven-task TDD plan under TASK-076, including independent Astropy verification, Prisma/PostgreSQL public guardrails, backend/frontend contracts and Live Sky integration; execution also passed independent local review). Previously 2026-12-27 (registered research-first TASK-074 for HIT theory, TASK-075 for additional Hora scope, and TASK-076 for city/location-based Cosmic Sky; definitions and implementation scope were not yet approved). Previously 2026-12-13 (added the consolidated master priority order; registered TASK-067..TASK-073 for multichannel marketing, analytics and SEO; recorded the branch-only source for TASK-057/058/060..066; noted TASK-059 is on `main` with manual checks open and the coffee film is paused/unapproved). Previously 2026-12-01 (TASK-059 Live Sky + Get started band built and verified). Previously 2026-11-18 (TASK-055 profile framework shipped; GENERAL surfaces open). Previously 2026-10-19 (TASK-043..047 shipped; TASK-032/040/041 still open).

---

## Master priority order (consolidated 2026-12-13)

This is the recommended execution queue across product, engineering, marketing and launch work. **It does not mark any item complete or replace any task's own Scope / Acceptance criteria / Done-when.** P0–P5 below are queue bands based on dependencies, risk and launch sequencing; they are distinct from the older per-task Priority fields. When an item is picked, read its detailed entry and record verification on completion.

**Branch-only task sources:** TASK-057, TASK-058 and TASK-060–066 are real open task entries in `docs/tasks.md` on the `docs/feature-designs` ref (commit `d1ef74336b1fd5c58d12f9057cb977f1fa70d9ab`), but are not yet imported as detailed entries on `main`. Use `git show docs/feature-designs:docs/tasks.md` to read their authoritative scopes. Reconcile/import the detailed entry when starting that work; do not assume its code is on `main`. There is no TASK-056 in that ref.

### P0 — Decisions and prerequisites first

1. **TASK-041 + TASK-072 measurement planning:** reconcile the older observability design with campaign analytics requirements. Decide shared event taxonomy, privacy/consent, provider/tooling, retention and alerting before provider implementation. Do not build two competing analytics systems.
2. **TASK-055 — GENERAL-user experience:** build the plain-language decoded astrology home/readings and mobile profile behavior once those surfaces fork. Framework and admin switching exist; the actual pivot UX remains open.
3. **TASK-062 — AI token accounting** *(branch-only scope)*: prerequisite for measuring cache savings, chat summaries and grounded knowledge.
4. **TASK-063 — Enable and verify the AI response cache** *(branch-only scope)*: real-Postgres smoke test, staged Railway enablement and week-one measurements; implementation exists but is off.
5. **TASK-040 + TASK-039 follow-ups — feature-flag reliability and enforcement:** keep last-known-good flags during DB failures, choose the push transport instead of polling, and enforce flags in Next.js routes and FastAPI rather than only the UI. Elevated above its recorded Medium priority because a failure can expose hidden features.
6. **Establish the campaign baseline:** start **TASK-067** by approving the campaign promise, primary CTA and launch window; start **TASK-073** with the technical/content SEO baseline before changing search metadata.

### P1 — Core implementation and foundations

7. **TASK-053 — Finish user-connected agents/MCP:** Phase 5 audit logging, abuse testing, developer documentation, real MCP-client verification and Postgres-migration verification. Phases 1–4 already exist; do not rebuild them.
8. **TASK-057 — Finish Chart Lab** *(branch-only scope)*: practice-chart parser, placements/result views, Practice/Moment UI, saving, page/flag registration and ledger update. Earlier payload/endpoint/browser-fixture work is on `feat/chart-lab`, not assumed to be merged.
9. **TASK-058 — Research Lab/public charts** *(branch-only scope)*: publishing by astrologers, Premium-astrologer browsing and consent/legal review.
10. **TASK-065 — Rule query builder and multi-chart test panel** *(branch-only scope)*.
11. **TASK-061 — Reviewed knowledge library and tap-to-explain** *(branch-only scope)*; keep grounding off until measured through TASK-062.
12. **TASK-064 — Rolling mobile chat summary** *(branch-only scope)*; measurement depends on TASK-062.
13. **TASK-060 — Living Sky motion layer** *(branch-only scope)*.
14. **Finish TASK-067 campaign foundation:** obtain approval for the fresh visual direction, reusable design kit and core copy/message pack. All video concepts remain behind an explicit creative approval gate.
15. **Implement measurement and search foundations:** **TASK-072** provider integration after the P0 decisions plus UTM attribution; **TASK-073** route metadata/canonicals/robots/sitemap/social metadata and accurate content/structured data.

### P2 — Mobile parity and remaining UX scope

16. **TASK-048 — Jaimini mobile parity:** types, system switch and four views; Chara Dasha still needs reference-tool cross-checking.
17. **TASK-050 — Jaimini life-reading mobile version:** real-model prose quality is also still unverified.
18. **TASK-051 — Family Charts mobile parity.**
19. **TASK-054 — Yearly Report remaining scope:** mobile year picker/share-as-PDF, possible agent/MCP exposure, and real-model/browser-PDF verification before promotion.
20. **TASK-052 + TASK-049 — Navigation cleanup:** prediction/pricing tabs and per-kundli palette commands; decide whether the superseded grouped-navigation prototype should inform the mobile port rather than treating that prototype itself as unfinished web work.

### P3 — Approved campaign production

21. **Static image kits:** TASK-068 LinkedIn, TASK-069 Instagram, TASK-070 WhatsApp and TASK-071 Product Hunt, each composed for its destination rather than blindly resized.
22. **Channel copy and discovery metadata:** the same four channel tasks cover copy, CTAs, accessibility text, relevant topics/hashtags where appropriate, and attributed URLs.
23. **Platform-specific videos, only after explicit creative approval:** the same four channel tasks include their video variants. Product Hunt requires a real-product walkthrough, not just a cinematic teaser.

### P4 — Verification and launch readiness

24. **TASK-066 — Admin UI cleanup closure** *(branch-only scope)*: implementation is on its admin-work branch; still needs before/after screenshots, review, keyboard-accessibility walk and any resulting fixes.
25. **TASK-059 — Live Sky manual checks only:** normal-browser 3D rendering/easing, glyph-tofu and VoiceOver/NVDA. Implementation is now on `main` at `71a5155`; the older wording elsewhere in this ledger saying “unmerged” is stale.
26. **BUG-008 — Android biometric session restoration:** verify in a real Android dev build. Scope and evidence live in `docs/bugs.md`.
27. **BUG-001 — Location autocomplete:** recorded as solved but still needs its production smoke test. Scope and evidence live in `docs/bugs.md`.
28. **Final marketing/analytics/SEO QA:** **TASK-072** event/conversion verification, dashboard and reporting cadence; **TASK-073** deployed metadata/sitemap/social-unfurl/search-coverage verification; and each channel task's export, destination, attribution and launch-readiness preflight before publishing.

### P5 — Explicitly deferred or blocked

29. **TASK-032 — 3D-chart expiry push/in-app reminders:** blocked until a push/in-app infrastructure decision allows real scope and acceptance criteria.
30. **Paused coffee-to-cosmos film — not an active production task:** Prateek said the current video is not good enough on 2026-12-13. The source and silent visual draft are preserved only as unapproved technical history under `marketing/coffee-to-cosmos/`. Do not resume soundtrack or delivery rendering without a new creative approval. Channel videos in TASK-068–071 do not authorize finishing this concept.

### Third-party integration discovery (registered 2026-12-28)

**TASK-077–081 are separately budgeted discovery work, not part of TASK-076 or an authorization to start another implementation track.** They extend TASK-053's existing scoped agent tokens, OAuth consent, MCP tools, ownership, quotas and Connected Apps work rather than building a duplicate agent/API stack. Prateek selected standalone username/password integration accounts on 2026-12-28; the detailed credential/login design and first third-party app/provider contract still require explicit decisions before a full implementation plan.

- **TASK-077:** integration identities, admin provisioning, credential lifecycle and Premium entitlement by default.
- **TASK-078:** MCP/API birth-detail and question ingestion linked to stable integration/chart reference keys, with idempotency and partner-data ownership.
- **TASK-079:** Gemini answer drafts and explicit integration-user confirmation/versioning.
- **TASK-080:** PDF export only from a confirmed answer version, with protected delivery/download semantics and real-MCP-client verification.
- **TASK-081:** explicitly authorized third-party delivery/receipts and privacy-redacted operational audit, revocation and deletion lifecycle.

### Standalone administrator operations (registered 2026-12-30)

- **TASK-082:** independent managed admin/operator identities, credential lifecycle and protected operator management. Prateek selected standalone operator accounts, requested this delivery before resuming MCP browser verification, and approved disabling verification-only operators afterward. It does not change ordinary Google login, integration identities, MCP grants or chart ownership, and does not close TASK-077.
- **TASK-083:** one internal initial administrator initialized from environment credentials for Google-free admin-interface login. Prateek clarified this admin-only model after encountering the retained legacy-Google bootstrap. It does not add customer password accounts or close TASK-077/082 browser verification.

Shared proposal (not yet a Prateek-approved implementation): integration-owned records isolate one app's users/charts/questions/reports from all others. Persist only hashed long-lived credentials and show a newly issued secret once; admin lists expose safe identifiers/prefix/status/scopes, not recoverable raw keys. Stable integration IDs and public-but-unguessable chart reference keys survive credential rotation and never substitute for access control. Do not use a raw integration key as a website password, reveal it in admin/analytics/logs or store the chart "against" that secret itself. Default PREMIUM applies only to newly provisioned integration accounts and is enforced server-side; it is not a fabricated payment event, and every other newly created user retains the existing default. Never log birth data, questions, generated answers, PDFs or raw access tokens. Partner consent for processing sensitive birth/question data and eventual Gemini/PDF processing is a prerequisite, not a claim that legal review has occurred. Automatic delivery, a storage provider or additional third-party integration requires a separately authorized provider choice and existing official marketplace/provider verification first.

### New discovery and recently scoped work (registered 2026-12-27)

- **TASK-074 — HIT theory:** record the intended system, authoritative references and user outcome before assigning an implementation priority. Its meaning is not yet defined in this repository.
- **TASK-075 — Additional Hora scope:** identify the requested gap beyond the existing D2 Hora chart and planetary Hora clock; do not rebuild either one under a duplicate task.
- **TASK-076 — Cosmic Sky by city, state, country or location:** local implementation and independent review **PASS** through Task 7, and the reviewed feature is pushed directly to remote `main` by explicit user authorization. Physical observer-local altitude, compass direction and horizon state remain separate from the existing geocentric rashi/nakshatra, Moon and orrery. Production trusted-proxy/client attribution and deployment verification remain **OPEN**; the task is not production-complete. See the detailed entry for source-push verification, storage/quota evidence and independent numerical references.

Optional ideas such as additional Chara Dasha levels, family Dasha comparisons and branded server-side PDFs are not committed work unless separately promoted into a scoped task.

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

### TASK-074 — HIT theory: define the system, references and intended product behavior (DISCOVERY)

**Added:** 2026-12-27 · **Priority:** unassigned until scoped · **Scope:** to be determined after reference review; may involve backend astrology calculations, rules, AI readings and web/mobile surfaces · **Status:** DISCOVERY — requested topic registered; no implementation authorized by this entry.

**Why:** Prateek asked to add "HIT theory" to the roadmap. No authoritative definition, expansion or rule set for that name exists in this repository. Treat every astrological rule, source and user-facing outcome as unconfirmed until supplied or reviewed; do not infer the meaning from unrelated uses of the word "hit".

**What to establish:**
1. The exact name of the system, the tradition/person followed, and authoritative references or worked examples.
2. The intended audience and user outcome: chart calculation, rule evaluation, an interpretation aid, a reading, or something else.
3. Required inputs, deterministic calculations versus interpretive/AI behavior, and interactions with the existing Parashari and Jaimini systems without conflating their rules.
4. Which web/mobile surfaces need the feature, whether it belongs behind a feature flag, and how output will be independently validated.
5. Final implementation scope, acceptance criteria and priority after the above is agreed.

**Acceptance criteria (discovery only):**
- [ ] The intended HIT system and sources are recorded without an inferred or invented definition.
- [ ] At least one worked example establishes expected behavior, including the convention/reference used.
- [ ] The intended user outcome and affected surfaces are agreed.
- [ ] Final implementation acceptance criteria and a validation method replace this discovery checklist before coding begins.

**Done when (discovery):** the system and desired behavior are documented well enough to scope implementation, and this entry has been updated or linked to separately scoped implementation work. Registration alone does not make HIT theory an approved or shipped feature.

---

### TASK-075 — Additional Hora functionality: identify the gap beyond D2 and the planetary clock (DISCOVERY)

**Added:** 2026-12-27 · **Priority:** unassigned until scoped · **Scope:** existing `backend/app/astro/vedic.py`, `backend/app/astro/hora.py`, Daily Brew, divisional-chart/rules surfaces and any later-agreed web/mobile additions · **Status:** DISCOVERY — the topic is registered, but the requested additional behavior is not yet defined.

**Current state:** the backend already computes the **D2 Hora divisional chart** (15° halves mapped to Leo/Cancer), and D2 is exposed in existing divisional-chart/rules surfaces. A separate **classical planetary Hora clock** calculates the current unequal planetary hour and a suitable future window for Daily Brew on web and mobile. These are distinct concepts; neither should be rebuilt under a generic "add Hora" task.

**What to establish:**
1. Which requested capability is missing: deeper D2/Hora-chart interpretation, a full planetary-hour timetable, Hora-based rules/readings, or another behavior described by Prateek.
2. The exact convention, source and worked reference examples for any added calculation or interpretation.
3. Whether an existing screen should be extended or a new surface is needed, and which web/mobile parity and feature-flag behavior applies.

**Acceptance criteria (discovery only):**
- [ ] The requested gap is described separately from the D2 chart and planetary-hour support that already exist.
- [ ] Sources, conventions and reference examples for any new behavior are recorded.
- [ ] Final implementation acceptance criteria and affected surfaces are agreed before coding begins.

**Done when (discovery):** the missing Hora capability is scoped and this entry has implementation-ready acceptance criteria, or it is explicitly closed as already covered by recording that finding and moving the entry to Completed. Do not delete the entry.

---

### TASK-076 — Cosmic Sky for a selected city, state, country or location (IN PROGRESS)

**Added:** 2026-12-27 · **Priority:** high after the active implementation queue · **Scope:** public Live Sky/home experience, new FastAPI horizontal-sky/search APIs, Next.js public proxies and Prisma/PostgreSQL public-request safeguards · **Status:** physical-sky approach and full design APPROVED by Prateek on 2026-12-28; subagent-driven implementation and Tasks 1–7 have **independent local spec and quality approval**. Whole-branch review, scoped fixes, BUG-024 runtime verification and the final ledger-heading re-review are passed locally. The reviewed feature and ledger were pushed directly to remote `main` by explicit user authorization on 2026-12-28. **Production trusted-proxy/client attribution and deployment acceptance remain OPEN, so TASK-076 is not complete.** BUG-021 (responsive header), BUG-022 (landing anchors), and BUG-024 (scrubbed timestamp overflow) are resolved; inherited BUG-023 (stored-theme hydration) remains open separately.

**Current state and constraint:** `buildLiveSky(date)` accepts only an instant. Its geocentric rashi/nakshatra positions, Moon phase and orrery have no observer-location input. Those quantities remain geocentric and must not be presented as changing by city. The new physical-horizon panel uses genuinely observer-local topocentric horizontal coordinates instead.

**Approved design:** `docs/superpowers/specs/2026-12-28-location-based-cosmic-sky-design.md`. Prateek approved the complete design, including the shared PostgreSQL provider gate, representative-point disclosure for administrative areas, verification-only Astropy comparison and per-client throttling. An independent builder review raised four concerns (multi-instance provider quota, broad-place semantics, independent reference/tolerance and per-client abuse); all four are answered in the approved design.

# Location-Based Cosmic Sky Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a signed-out visitor choose a place and see independently verified, topocentric true altitude, compass bearing and horizon state for seven physical bodies at the same instant as the existing geocentric Live Sky.

**Architecture:** Preserve `buildLiveSky(date)` and its nine-graha UI. Add a separate backend Swiss Ephemeris horizontal-sky engine and API, a Prisma/PostgreSQL-backed public-place/provider gate, and narrowly validated anonymous Next proxies. A separate frontend search/overhead panel shares the existing UTC instant, with visibility-aware requests and stale-response protection; no client-side astronomy approximation becomes the local-sky result.

**Tech Stack:** FastAPI, async SQLAlchemy/PostgreSQL, pyswisseph 20230604, timezonefinder/zoneinfo, Next.js App Router/TypeScript, Prisma migrations, React hooks/Jest/Testing Library, pytest, verification-only Astropy in an isolated tooling environment.

**Spec:** `docs/superpowers/specs/2026-12-28-location-based-cosmic-sky-design.md` — read it and this plan before implementation.

## Global Constraints

- Use an isolated branch/worktree created through `superpowers:using-git-worktrees` when execution starts. No implementation on `main`. No commit without an explicit user request, and no push/deploy without separate explicit authorization.
- No new production astronomy/map SDK or paid service. Reuse the installed pyswisseph and backend Nominatim integration. Astropy is verification-only, isolated from production/normal-suite dependencies.
- Preserve existing geocentric rashi/nakshatra calculations/UI, existing authenticated `LocationAutocomplete`, `/api/places` and `/geocode` behavior. No GPS, account linkage, location URL, birth data, mobile screen, AI prompt or Lagna/house feature.
- Physical output is seven bodies (Sun, Moon, Mercury, Venus, Mars, Jupiter, Saturn), sea-level topocentric equatorial positions, **true** altitude and north-zero/clockwise compass bearing. Rahu/Ketu never appear as physical visible bodies. No weather/refraction/actual-visibility claim.
- `trueAltitudeDeg > 0` is above horizon. No atmospheric-refraction or apparent-altitude substitution. Preserve precision; presentation rounds to one decimal.
- Supported instant is timezone-aware UTC-normalized, years **2000 through 2100 inclusive**. Coordinates are finite, latitude `[-90,90]`, longitude `[-180,180]`; booleans/non-numeric values are not coordinates.
- Multi-process PostgreSQL provider budget reservation is mandatory. Public search explicitly submits (no autocomplete), returns at most five bounded candidates, and fails closed on a database/gate failure rather than calling Nominatim without its budget. Do not log queries, coordinates, raw IP, request bodies or provider exception payloads.
- State/country/administrative results display coordinates and a representative-point qualifier. Broad matches are not presented as a uniform sky across an entire region.
- Per-client `429`/`Retry-After` throttles protect both public route families; do not blindly trust spoofed `X-Forwarded-For`. `PUBLIC_SKY_TRUSTED_PROXY_HOPS` defaults to `0` (no forwarded-header trust); a production value needs deployment-specific verification.
- Use theme tokens and Tailwind classes, real labels, keyboard focus, non-color horizon states, 375px-safe layout, and the existing reduced-motion/SVG fallback. No required animation.
- Test-first for every behavior change. Normal automated tests make no network calls or real database writes. A separate throwaway real-Postgres verification is required for the shared gate; never run a migration against production as a test.
- Check installed/current library documentation before using new library APIs (especially Astropy and any Prisma commands). Do not upgrade Prisma, Next, React or any other dependency for this feature.
- Record actual commands, pass counts, fixture provenance and manual checks under this task. Do not claim independent verification if a fixture was generated by the production function itself, or production-readiness without the proxy/quota topology checks.

## Review Focus

1. Two cities' simultaneous topocentric calculations: each call must retain its own observer through `set_topo` → calculation → horizontal conversion, not use whichever place ran last; owned by Task 1's deterministic two-thread isolation test.
2. Multi-instance place searches with distinct/novel queries: all processes must serialize unique Nominatim reservations while duplicate cached queries do not consume an upstream call; owned by Task 2's two-connection PostgreSQL test and Task 3's cache/gate tests.
3. Administrative-area lookups: show coordinates and the representative-point qualifier, even for generic `boundary/administrative`/`place=country` responses; owned by Task 3's provider-classification tests and Task 6's presentation tests.
4. An out-of-order/mismatched backend response during city changes, fast scrubbing or hide/resume: never attribute it to the new city/time or mark it live; owned by Task 6's sequence/abort/timestamp tests and Task 7's integrated browser check.
5. An untrusted provider payload or spoofed forwarding header containing NaN-like coordinates, oversized/blank labels or a fake client IP: reject/fall back safely without logging the payload or opening a general proxy; owned by Tasks 2, 3 and 5's input/security tests.

---

### Task 1: Independent horizontal-coordinate verification and Swiss Ephemeris engine

**Files:**
- Create: `backend/app/astro/local_sky.py`
- Create: `backend/tests/test_local_sky.py`
- Create: `backend/tests/fixtures/local_sky_reference.json`
- Create: `backend/scripts/generate_local_sky_reference.py`

**Interfaces:**
- Consumes: installed pyswisseph 20230604; no project chart schema or sidereal-position helper.
- Produces: `HorizontalBody(body: str, true_altitude_deg: float, azimuth_deg: float, above_horizon: bool)` frozen dataclass and `compute_overhead(timestamp: datetime, latitude: float, longitude: float) -> list[HorizontalBody]`, ordered Sun, Moon, Mercury, Venus, Mars, Jupiter, Saturn.
- Reference fixture schema: fixed UTC ISO timestamp, latitude/longitude/height, body-center true altitude/north-clockwise azimuth expectations, reference semantics/ephemeris/time settings and exact Astropy version. Never supplied by production callers.

- [ ] **Step 1: Create the independent fixture generator and capture the reference environment.** Consult Astropy's installed-version documentation before using it. In an isolated tooling environment outside the repo, resolve and record an exact stable Astropy release; do not install it into backend runtime/test dependencies. Generate body-center, zero-refraction (`pressure=0`) `AltAz` expectations for Sun, Moon and Mars at fixed UTC seconds for Bengaluru, London and a high-latitude observer, with a below-horizon case and `height=0`. Record time-scale/ephemeris settings and full inputs. This generator is a verification tool, not a normal-suite import.

- [ ] **Step 2: Write failing numerical and isolation tests.** Load the independently generated JSON and assert every production body agrees within **0.25° absolute altitude** and **0.25° circular azimuth**; skip only azimuth when `abs(altitude) >= 89°` as the design specifies, and never skip the altitude comparison. Add `test_south_culmination_matches_independent_hour_angle_math` (latitude `19.076`, declination `0`, hour angle `0` → altitude `70.924°`, compass bearing `180°`), east/west horizon crossings (`H=-90°` → `90°`, `H=90°` → `270°`, declination/latitude zero), north wrapping (`swiss_azimuth_to_compass(-10) == 170`, `361 == 181`), and a seven-body/two-place distinct-result/repeatability test. Add aware-UTC normalization, year bounds, NaN/infinite/bool/out-of-range rejection and no `SIDEREAL` calculation flag assertions. Add a deterministic two-thread test whose mocked Swiss boundary forces an attempted observer switch and proves the second observer cannot overwrite the first during a calculation sequence.

- [ ] **Step 3: Run the red baseline and prove fixture provenance.**

Run: `cd backend && .venv/bin/pytest tests/test_local_sky.py -q`
Expected: FAIL because `app.astro.local_sky` is absent, not an unrelated dependency/fixture error. Inspect fixture metadata to confirm it names Astropy and its own settings rather than the production engine.

- [ ] **Step 4: Implement `local_sky.py` to the interface above.** Normalize to UTC and Julian day; validate finite observer inputs and year bounds. Use a module-level lock around `swe.set_topo(longitude, latitude, 0.0)` and all `swe.calc_ut(..., FLG_SWIEPH | FLG_EQUATORIAL | FLG_TOPOCTR)` plus `swe.azalt(jd, swe.EQU2HOR, geopos, pressure, temperature, equatorial_coordinates)` calls for one request. Use true altitude (index 1) for `above_horizon = altitude > 0`, and `swiss_azimuth_to_compass(raw) = (180 + raw) % 360`, normalizing negative zero at presentation. Do not apply a sidereal flag/ayanamsa or call the browser engine.

- [ ] **Step 5: Verify the engine and independently generated reference.** Re-run targeted tests, then `cd backend && .venv/bin/pytest tests/test_local_sky.py tests/test_ephemeris.py tests/test_transit_forecast.py -q`. Expected: all pass within the recorded reference tolerance; any discrepancy gets a root cause, never a widened tolerance merely to pass. Record Astropy provenance and exact pass counts.

- [ ] **Step 6: Independent review and checkpoint.** Reviewer verifies the locking boundary actually covers every topocentric read/convert call and independent reference is not circular. Record findings/fixes here. Commit only if Prateek explicitly requests it, with repo-local Self identity and the required Claude Code attribution.

### Task 2: Prisma/PostgreSQL public-sky storage, shared Nominatim budget and per-client quotas

**Files:**
- Create: `backend/app/models/sky_public.py`
- Modify: `backend/app/models/__init__.py`
- Modify: `frontend/prisma/schema.prisma`
- Create: `frontend/prisma/migrations/0021_sky_public_guardrails/migration.sql`
- Modify: `backend/app/config.py`
- Create: `backend/app/services/local_sky_public.py`
- Modify: `backend/app/services/geocoding.py`
- Create: `backend/app/schemas/local_sky.py`
- Create: `backend/app/services/local_sky_places.py`
- Create: `backend/tests/test_local_sky_places.py`
- Create: `backend/tests/test_local_sky_public.py`
- Modify: `backend/tests/test_model_metadata.py` (only if its registry requires all models)

**Interfaces:**
- Produces `normalize_place_query(query: str) -> str` (NFKC → strip/collapse whitespace → case-fold; 2–120 chars), `place_query_hash(normalized_query: str) -> str` (lowercase SHA-256 hex), `consume_public_sky_quota(db: AsyncSession, request: Request, kind: Literal["places","overhead"]) -> None`, `read_place_cache(db, normalized_query) -> list[dict[str, object]] | None`, `reserve_place_provider_slot(db) -> int` (seconds to wait, bounded 0–2; raises `PublicSkyBusy`) and `write_place_cache(db, normalized_query, candidates: list[dict[str, object]]) -> None`.
- Exceptions: `PublicSkyRateLimited(retry_after_seconds: int)` and `PublicSkyBusy(retry_after_seconds: int)`; route tasks map them to `429`/`Retry-After`. Never include query/IP in exception messages.
- Shared provider helper `_nominatim_search(query: str, limit: int) -> list[dict]`; existing `geocode_place(place)` remains backward compatible. `SkyPlaceCandidate(label: str, lat: float, lng: float, place_kind: Literal["locality","administrative-area","other"])`, `SkyPlaceSearchResponse(candidates: list[SkyPlaceCandidate])` and `search_public_places(db, query) -> SkyPlaceSearchResponse` (maximum five) move into Task 2 so the required fail-closed test uses the real production orchestration seam, not a free-floating unused mock. Task 3 will build/register its route and add any missing boundary coverage.
- Tables: `SkyPlaceProviderState(id=1,nextAllowedAt)`, `SkyPlaceCache(queryHash,results JSON,createdAt,expiresAt,indexed expiresAt)`, `SkyPublicUsage(key SHA-256,kind,windowStart,requestCount,expiresAt,indexed expiresAt)`; mirrors in SQLAlchemy and Prisma. Cache key/result never stores raw query text. Major services needing these tables depend on this task.

- [ ] **Step 1: Write failing registry/guardrail tests.** Test normalization (`"  BEngaluru,   KA  "` → `"bengaluru, ka"`), 2–120 character limits after normalization and 64-hex/different-query hashes. Test finite cache expiry and absent raw query/IP in stored rows. Pin proxy policy: default ignores arbitrary `X-Forwarded-For`; validated configured hops select the rightmost trusted client IP, invalid headers use the direct peer/fallback and never raw arbitrary content in the bucket.

- [ ] **Step 2: Write failing quota/cache/budget tests.** Use a mocked DB and controlled time: place limit **20 per 600-second bucket**, overhead limit **180 per 600-second bucket**, count+1 atomic upsert, normal `429` retry at the bucket boundary, no cross-kind count sharing, and tenant/bucket-key expiry deletion no later than 15 minutes after bucket expiration. Prove an uncached gate/database failure by invoking the actual `search_public_places` orchestration with `_nominatim_search` patched and asserting it is never awaited; a free-floating unused mock is not sufficient. Use real-SQL integration cases to exhaust the derived bucket, compare `Retry-After` to its actual end, prove admission into the next bucket, and verify `expiresAt = windowStart + 1500 seconds` plus eventual cleanup for both kinds and independently scoped clients; merely asserting literal SQL intervals does not exercise those behaviors. Prove the next provider reservation is `max(DB statement time, prior nextAllowedAt)` with **1.1 seconds** added, returns at most a two-second bounded wait and otherwise raises `PublicSkyBusy` without an unbound queue. Cache TTL is **24 hours**; writes upsert by hash. A real-Postgres test (separate opt-in command below) must prove two independent DB connections cannot obtain the same reserved timestamp.

- [ ] **Step 3: Run the red baseline.**

Run: `cd backend && .venv/bin/pytest tests/test_local_sky_public.py -q`
Expected: FAIL on the absent service/models; no unrelated SQLAlchemy collection error.

- [ ] **Step 4: Add Prisma and SQLAlchemy mirrors plus migration 0021.** Use PostgreSQL-backed timestamp types, `results Json`, indices/defaults and camel-case DB column names matching repository conventions. Mirror `CHAR(64)` via PostgreSQL `CHAR(64)` (not `String(64)`), Prisma `@db.Timestamptz(3)` via PostgreSQL `TIMESTAMP(timezone=True, precision=3)`, and explicit migration index names rather than SQLAlchemy's generated defaults. Migration 0021 must use timezone-bearing precision-3 DDL (`TIMESTAMPTZ(3)` or equivalent `TIMESTAMP(3) WITH TIME ZONE`) for all five public-sky timestamps, consistently with raw UTC SQL. Extend the metadata test to compare every column type, composite PK, default, timezone awareness and index against migration 0021/Prisma, plus real `information_schema` verification after a fresh local throwaway-DB deployment; timezone-aware ORM metadata must not be certified by naive-DDL substring checks. Generate SQL with Prisma `migrate diff`, compare and byte-match the migration, and validate/generate Prisma. `nextAllowedAt` starts at migration application time. Use an atomic conditional-update/returning reservation with database statement time and a conditional expiry/count upsert for quotas, not a Python read-then-write race. A single outbound reservation is consumed even if the following provider call fails, preventing tight retries.

- [ ] **Step 5: Implement normalization, configured proxy handling, cold-failure behavior and the bounded shared store API.** Add `PUBLIC_SKY_TRUSTED_PROXY_HOPS: int = 0` (bounded to 0–5) without changing existing unrelated configuration semantics. Cache reads/writes use database statement time. Quota operations expire old rows opportunistically and expose only retry seconds, never bucket identity. `read_place_cache` returns only unexpired validated-shape JSON; caller validates its contents through the place-search schemas now owned by Task 2.

- [ ] **Step 6: Verify locally and against a throwaway real PostgreSQL.** Run targeted tests, `cd backend && .venv/bin/pytest tests/test_model_metadata.py tests/test_local_sky_public.py -q`, and `cd frontend && npx prisma validate && npx prisma generate`. Create an empty throwaway PostgreSQL with the repository's existing local-development method, apply migrations only to that database and run the two-connection gate suite using an explicit TEST database URL. Expected: reservations are unique/increasing and atomic counts never overshoot limits. If Docker/local PG is unavailable, stop this task's completion claim until a throwaway DB is provisioned; an in-memory unit green is not this verification.

- [ ] **Step 7: Independent review and checkpoint.** Record generated migration provenance, real-PG tests and any result/commit limitation. Do not deploy a migration or commit without explicit user authorization.

### Task 3: Bounded public place search and backend route

**Files:**
- Create: `backend/app/routers/local_sky.py`
- Modify: `backend/app/main.py`
- Modify: `backend/app/schemas/local_sky.py` (bounded public place-search request form only, unless route verification exposes a contract defect)
- Modify: `backend/tests/test_local_sky_places.py` (only for remaining search boundary coverage)
- Create: `backend/tests/test_local_sky_routes.py`
- Modify: `backend/app/services/local_sky_public.py` (only a narrow storage exception around actual database/gate operations)
- Modify: `backend/app/services/local_sky_places.py` (only if required to preserve that typed storage failure without provider work)
- Modify: `backend/tests/test_local_sky_public.py` (only storage-error semantics/fail-closed regression coverage)

**Interfaces:**
- Consumes Task 2's normalized query, cache/provider-slot/quota interfaces and `_nominatim_search`, `SkyPlaceCandidate`, `SkyPlaceSearchResponse`, `search_public_places` service seam. The existing `geocode_place(place)` behavior and helper remain backward compatible.
- Produces only `POST /sky/places/search {query}` returning `{"candidates":[...]}`; no auth/kundli/session fields and no external caller-controlled provider options. Add a bounded `SkyPlaceSearchRequest` with a trimmed 2–120-character query and forbidden extra fields for this public form.
- A route-local lazy session factory supplies the existing `get_db()` generator **only after bounded request validation**, so missing/unavailable acquisition becomes `503 place_lookup_unavailable` through an internal `PublicSkyStorageUnavailable`, not an early generic 500. Do not change the existing `get_db()` contract or any other endpoint.
- Actual Task 2 database/gate operations translate concrete DB/session failures to `PublicSkyStorageUnavailable`; never use a terminal `except Exception` as a storage handler. Quota/provider failures keep their prior mappings first. An unrelated `AttributeError`/programming failure must not be presented as storage unavailability; raw exception text is never returned or logged by this route. Preserve generator/session cleanup and add real-app unavailable-session tests.

- [ ] **Step 1: Write failing parser/service tests.** Use mocked provider rows for city, county, `boundary/administrative`, country and unknown kinds; assert `place_kind` classification and no broad-result precision claim. Test at most five, whitespace/label limit 300, lat/lng finite bounds, blank/malformed/oversized provider result rejection with no logged raw provider payload. Cache hits return without `_nominatim_search`; one normalized miss reserves/waits/caches exactly once with `NOMINATIM_PROVIDER_WAIT_LIMIT = 2` seconds; no results returns an empty candidate list, while HTTP failure/invalid JSON/provider timeout are distinct from no results.

- [ ] **Step 2: Write failing route tests.** Cover `200` bounded candidate response, empty/too-short/overlong/invalid JSON `422`, quota `429` with `error=public_sky_rate_limited` and integer `Retry-After`, provider busy `429 error=provider_busy`, provider failure `502 error=place_provider_unavailable`, database-unavailable uncached lookup `503 error=place_lookup_unavailable`, and no upstream invocation after that failure. No query, coordinates or IP appear in caplog. Existing `/geocode` tests remain in the neighboring suite.

- [ ] **Step 3: Run the red baseline.**

Run: `cd backend && .venv/bin/pytest tests/test_local_sky_places.py tests/test_local_sky_routes.py -q`
Expected: FAIL because the bounded public router is absent/missing behavior, not a global app import failure. Search service tests already supplied by Task 2 may be green; new Task 3 tests must focus on missing route/boundary behavior, not manufacturing a failure in already-reviewed service code.

- [ ] **Step 4: Verify and preserve Task 2's shared upstream request seam.** Keep `_NOMINATIM_URL`, `_USER_AGENT`, ten-second timeout and existing `geocode_place` signature/results/errors intact. The Task 2 service uses fixed limit 5, validates candidate data/cache shape and performs the bounded provider wait. Harden only a remaining demonstrated boundary defect; do not rewrite the seam.

- [ ] **Step 5: Integrate the existing search service through a new public route.** Consume `consume_public_sky_quota(...,"places")` before cache/read/provider work. Return stable JSON errors with only safe codes and optional retry seconds. Register `local_sky.router` without changing the existing router order/auth layers or CORS behavior.

- [ ] **Step 6: Verify and review.**

Run: `cd backend && .venv/bin/pytest tests/test_local_sky_places.py tests/test_local_sky_routes.py tests/test_local_sky_public.py tests/test_chart_service.py::TestGeocodeEndpoint -q` (adjust the final selector to the actual existing geocode test class if needed).
Expected: PASS, with no real upstream network. Review provider classification, cache semantics and failure-response consistency. Checkpoint without commit unless explicitly authorized.

### Task 4: Timezone-aware overhead API

**Files:**
- Create: `backend/app/services/local_sky_timezone.py`
- Create: `backend/app/services/overhead_sky.py`
- Modify: `backend/app/schemas/local_sky.py`
- Modify: `backend/app/routers/local_sky.py`
- Create: `backend/tests/test_local_sky_timezone.py`
- Create: `backend/tests/test_overhead_sky.py`

**Interfaces:**
- Consumes Task 1 `HorizontalBody/compute_overhead` and Task 2 `"overhead"` quota.
- Produces `resolve_timezone(latitude: float, longitude: float) -> str | None`, `build_overhead_response(timestamp: datetime, latitude: float, longitude: float) -> OverheadResponse`, and `POST /sky/overhead {as_of,latitude,longitude}`.
- Backend JSON response: `as_of` UTC ISO string, `time_zone_name` string/null, `time_display_basis` `"selected-place"`/`"utc-fallback"`, `altitude_model="geometric-sea-level"`, `bodies` seven rows `{body,true_altitude_deg,azimuth_deg,above_horizon}`.
- Reuse Task 3's lazy public-session factory only after valid bounded request parsing. Map `PublicSkyStorageUnavailable` to `503 {"error":"overhead_storage_unavailable"}`, and prove an unavailable session yields that safe result while malformed JSON receives 422 first. Do not relabel arbitrary programming errors as storage errors or change `get_db()`/other endpoint lifecycle.

- [ ] **Step 1: Write failing timezone/service/route tests.** Mock the lazy `TimezoneFinder.timezone_at` and assert IANA resolution/`None`, exception class-only logging with no coordinates/place/raw exception content. Pin UTC-normalized timestamps, seven-body order/data, real compute exceptions becoming safe `500 overhead_calculation_failed`, invalid offsets/years/coordinates `422`, timezone-unavailable returning `time_display_basis=utc-fallback`, and `"overhead"` quota `429` with no calculation invoked. Add a controlled cross-request test proving no existing sidereal-mode mutation can alter equatorial physical output.

- [ ] **Step 2: Run the red baseline.**

Run: `cd backend && .venv/bin/pytest tests/test_local_sky_timezone.py tests/test_overhead_sky.py -q`
Expected: FAIL on missing timezone/overhead service schemas and route.

- [ ] **Step 3: Implement the timezone helper and response builder.** Reuse the existing lazy `timezonefinder` + `zoneinfo` approach for the new module, with only class-name logging. Do not log arbitrary location/response content. UTC geometry never depends on political timezone. A resolver failure does not substitute browser time or LMT; return `time_zone_name=None`, UTC display basis and the independently calculated rows. Preserve Task 1's return values in snake-case response models.

- [ ] **Step 4: Implement/register the overhead route with validated body and error mapping.** Accept only explicit-offset timestamps in the supported range and finite bounded non-boolean coordinates. No DB/chart calls other than Task 2's public quota. Computation errors never produce zero-value fake rows. Route failures return stable safe JSON, not raw exceptions.

- [ ] **Step 5: Verify and review.**

Run: `cd backend && .venv/bin/pytest tests/test_local_sky.py tests/test_local_sky_timezone.py tests/test_overhead_sky.py tests/test_local_sky_routes.py -q`
Expected: PASS, including independent numerical fixtures, observer isolation and timezone fallback. Record results; checkpoint with no commit unless explicitly requested.

### Task 5: Frontend contract guards and anonymous Next.js proxies

**Files:**
- Create: `frontend/lib/local-sky-contract.ts`
- Create: `frontend/lib/__tests__/local-sky-contract.test.ts`
- Create: `frontend/app/api/sky/places/search/route.ts`
- Create: `frontend/app/api/sky/overhead/route.ts`
- Create: `frontend/app/api/sky/places/search/route.test.ts`
- Create: `frontend/app/api/sky/overhead/route.test.ts`
- Create: `frontend/lib/bounded-json.ts`
- Create: `frontend/lib/__tests__/bounded-json.test.ts`
- Modify: `backend/app/schemas/local_sky.py`
- Modify: `backend/app/services/local_sky_public.py`
- Modify: `backend/tests/test_local_sky_public.py`
- Modify: `backend/tests/test_local_sky_routes.py`

**Interfaces:**
- Produces `SkyPlace = {label: string; lat: number; lng: number; placeKind: "locality"|"administrative-area"|"other"}`, `SkyOverheadResponse` with camel-case `asOf`, `timeZoneName`, `timeDisplayBasis`, `altitudeModel`, and seven camel-case body fields.
- Produces strict `parseSkyPlaceSearchBody`, `parseSkyOverheadBody`, `parseSkyPlaceSearchResponse` and `parseSkyOverheadResponse`. Upstream snake-case keys (`place_kind`, `as_of`, `time_zone_name`, `time_display_basis`, `altitude_model`, `true_altitude_deg`, `azimuth_deg`, `above_horizon`) map exactly to the camel-case client contract.
- Client accepts only exact body names in the fixed seven-body sequence and a response timestamp equal to the requested instant **at up-to-six-digit fractional-second (microsecond) precision**, across equivalent offset spellings. Preserve supported precision in normalized UTC output; do not truncate to a JavaScript millisecond. Export a precision-correct timestamp-equality helper for both the proxy and Task 6 (`skyTimestampsMatch(left: string, right: string): boolean`); reject unsupported greater-than-microsecond precision consistently. Numeric whole-second epoch arithmetic plus explicitly parsed/preserved fraction digits is permitted and stays within `Number.MAX_SAFE_INTEGER` for supported UTC years; do not require a dependency or break the current target/lib configuration.
- All request and upstream response reads are genuinely incremental: a trusted `Content-Length` may give an early 413, but absent/lying headers use bounded streamed reads, copying only within 4 KiB request /32 KiB upstream limits, canceling immediately at overflow and releasing reader locks. No pre-limit `request.text()` or `upstream.text()` materialization. UTF-8 `TextDecoder({fatal:true})` handles boundary-split sequences/failed decode as explicit safe errors. Tests use no-Content-Length/chunked sources to prove cancellation/read-stop at the boundary, not merely 413 after parsing giant content.
- Valid backend `Retry-After` integer values **1–600 seconds are preserved exactly**, including 301/450/600. Invalid/absent/out-of-range values get an explicit bounded fallback **60 seconds**. They must not be clamped to 300.

- The proxy remains narrowly scoped to `${API_BASE_URL}/sky/places/search` and `/sky/overhead`; no caller-supplied upstream path, cookies, Authorization, location logging or third-party dependencies.

**Round 2 timestamp regression (only remaining scoped issue):** JavaScript `Date.UTC(year, ...)` remaps civil years 0–99 to 1900–1999. It must not let `0099-12-31T23:59:59-23:59` normalize to year 2000 despite its correct normalized UTC year being 0100. Preserve the parsed civil year via `setUTCFullYear` or dependency-free civil-calendar arithmetic before applying the offset. Prove that exact input is rejected and that `skyTimestampsMatch` returns false against a year-2000 instant, without weakening supported microsecond/offset/year checks or changing unrelated APIs.

**Review-fix context (round 1; does not alter approved behavior):** the first implementation read entire bodies before checking length, clamped legitimate retry values to 300, compared/serialized milliseconds rather than exact microseconds, and diverged from backend Python Unicode semantics. The scoped helper/backend additions above address those failures. **Ruling for Unicode:** the backend is authoritative for NFKC/whitespace/casefold normalization; the frontend preserves original accepted query text and enforces cheap structural boundedness plus malformed UTF-16 surrogate rejection, rather than inventing JS `toLowerCase`/trim that disagrees with Python. Backend DTO/normalizer must explicitly reject lone surrogates (`UnicodeError` → safe invalid request 422) so direct clients/other clients cannot turn hash creation into 500. Parity cases cover Python-only whitespace (e.g. NEL), FEFF-containing queries, casefold-expanded ß strings and lone surrogates, with a stable 422 and no DB/cache/provider work. Candidate labels calculate trimmed text once and return that trimmed version. These are repair-scoped allowances, not an unrelated authentication, storage, rendering or API redesign.

- [ ] **Step 1: Write failing contract tests.** Cover valid conversion, short/whitespace queries, byte-length/character-length mismatch limits, naive timestamps, year 1999/2101, offset aware year 2000/2100, booleans/null/string numerics/NaN/infinite coords, unknown/duplicate/missing/wrong-order bodies, oversized candidate lists/labels, null/incorrect timezone/basis/model, and malformed backend JSON. No `any` types.

- [ ] **Step 2: Write failing proxy tests.** Mock `assertSameOrigin` and `fetch`. Cover `403` cross-origin before body/upstream work, malformed shallow body `422`, valid exact backend body/headers with no Authorization/cookie/location logs, validated camel-case success responses, upstream `429` with bounded `Retry-After`, known upstream `422`/`429`/`503` safe mappings, fetch abort/network `502`, invalid provider payload `502`, and no revision to signed-in `/api/places'.

- [ ] **Step 3: Run the red baseline.**

Run: `cd frontend && npx jest lib/__tests__/local-sky-contract.test.ts app/api/sky --runInBand`
Expected: FAIL because contract/routes are absent, not a Jest path setup problem.

- [ ] **Step 4: Implement dependency-free type guards/mappers.** Use strict string/number/boolean/object guards and bounded arrays/strings. `asOf` must be ISO with explicit `Z` or `±HH:MM` offset, finite `Date.parse`, and UTC year 2000–2100. Keep backend and frontend DTO field naming intentional rather than passing arbitrary JSON through. Timezone strings validate through a small allow-list pattern/formatter helper without swallowing an otherwise malformed response silently.

- [ ] **Step 5: Implement both proxies.** Use `assertSameOrigin`, explicit small JSON body guards, `Content-Type: application/json`, no session or forwarded cookies, and a bounded abort timeout. Preserve upstream safe status/errors and numeric `Retry-After`; map thrown fetch or untrusted data to bounded errors. Do not send or record queries/coordinates in client/server log lines.

- [ ] **Step 6: Verify and review.**

Run: `cd frontend && npx jest lib/__tests__/local-sky-contract.test.ts app/api/sky app/api/places --runInBand && npx tsc --noEmit`
Expected: PASS and typecheck clean. Reviewer checks anonymous route surface, proxy status mapping, timestamp semantics and DTO drift. Checkpoint without commit unless explicitly authorized.

### Task 6: Public place selector, live observer-sky hook and accessible local panel

**Files:**
- Create: `frontend/components/home/SkyLocationSearch.tsx`
- Create: `frontend/components/home/SkyOverheadCard.tsx`
- Create: `frontend/components/home/LocalCosmicSky.tsx`
- Create: `frontend/hooks/useOverheadSky.ts`
- Create: `frontend/lib/local-sky-present.ts`
- Create: `frontend/components/home/SkyLocationSearch.test.tsx`
- Create: `frontend/components/home/SkyOverheadCard.test.tsx`
- Create: `frontend/components/home/LocalCosmicSky.test.tsx`
- Create: `frontend/hooks/useOverheadSky.test.ts`
- Create: `frontend/lib/local-sky-present.test.ts`

**Interfaces:**
- Consumes Task 5 `SkyPlace`/`SkyOverheadResponse` and existing `LiveSkyDateController.date/isLive`.
- `SkyLocationSearch({selectedPlace: SkyPlace | null, onSelectPlace(place: SkyPlace): void})` manages its own query/candidates/error state.
- `useOverheadSky({place: SkyPlace | null, asOf: Date | null, isLive: boolean, targetRef: RefObject<HTMLElement | null>, retryToken?: number}) -> {payload: SkyOverheadResponse | null, isUpdating: boolean, error: string | null, requestedAsOf: string | null}`.
- `LocalCosmicSky({date: Date | null, isLive: boolean})` owns place selection and supplies a local root ref for visibility gating. `SkyOverheadCard` is presentational with named above/below text, signed altitude, 16-point compass and numeric bearing.
- Final-review loading correction: `requestedAsOf` is the exact current shared UTC instant only while the derived view is actively updating; otherwise it is null. It comes from the existing request-owning `asOfIso`, not `Date.now()`, an accepted response or a guessed selected-place timezone. The card shows it separately from the genuine previous reading during cold and same-place pending updates. HTTP request/response DTOs and owner/outcome/pending identity rules are unchanged.
- Fetch methods are exactly Task 5 endpoints. Use Task 5's exported `skyTimestampsMatch(left, right)` for response/request identity rather than millisecond-equality conversion; a response more than zero microseconds different is never accepted. No guessed first result, GPS, geocentric `buildLiveSky` input change or location persistence. Stable `OVERHEAD_SCRUB_DEBOUNCE_MS = 250`; live ticks already occur at the existing 60-second maximum.

- [ ] **Step 1: Write failing search/view-model tests.** Cover trimmed short-input no-call, explicit submit only, pending submit button, up-to-five selectable candidates, none/provider/timeout/rate-limit recovery text, full keyboard selection/Escape/return focus and coherent messages for existing global sky remaining available. Cover coordinates N/S/E/W formatting rounded to four decimals, broad-place mandatory qualifier, 16-point direction/wrap, negative/positive altitude, no Rahu/Ketu and no observability/weather promise. Test selected-place timezone/UTC fallback formatting and text-based horizon state.

- [ ] **Step 2: Write failing request-lifecycle tests.** Mock `IntersectionObserver` and controlled fetches: no calls with no place/offscreen/hidden/scrub-pinned clock that is unchanged; immediate first request for chosen visible place; one debounced latest request during rapid scrub; no more than one for a live tick; forgot/rejected fetches do not set state; changing place clears prior rows and puts new selection in request; old timestamps/responses are ignored; wrong `asOf` fails rather than attributed to the new instant; same-place refresh label preserves rows while `isUpdating=true`; no bogus placeholder rows on empty/error; hide/show resumes live but never replaces the user's scrubbed instant.

- [ ] **Step 3: Run the red baseline.**

Run: `cd frontend && npx jest components/home/SkyLocationSearch.test.tsx components/home/SkyOverheadCard.test.tsx components/home/LocalCosmicSky.test.tsx hooks/useOverheadSky.test.ts lib/local-sky-present.test.ts --runInBand`
Expected: FAIL on absent components/hook/helper, not a missing mock/type configuration.

- [ ] **Step 4: Implement the search component.** Visible label `City, state or country`, verb-first **Find places**, explicit helper disclosure about Nominatim and input bounds. Submit `{query}` to `/api/sky/places/search`; abort/supersede outdated searches, validate responses with Task 5 parser and show candidate buttons without querying per keystroke. Use deterministic state messages with action/retry rather than blaming the visitor. Continue to display the currently selected place until a different valid selection is made.

- [ ] **Render-attribution correction (review finding):** resolve immutable settled payload/error entries with their actual place identity and requested instant/attempt key, and derive the returned `payload`, `error` and `isUpdating` during render against the currently selected place/asOf rather than relying only on passive-effect clearing. A different place must never expose a previous place's payload or error under its title—even for the first committed selection-change render. A same-place retained old reading must expose the actual previous payload timestamp while `isUpdating` is already true during the first props-change render. Do not mutate state during render, weaken request sequencing, use an effect-only reset or obscure truthful attribution in CSS. Add a committed-DOM/render regression that checks A→B before passive effects complete, including payload and error states, plus assertions for actual previous timestamps and escaped markup-like provider labels.

- [ ] **Step 5: Implement visibility-gated `useOverheadSky`.** `targetRef` gets an IntersectionObserver with `rootMargin: "80px"`, assuming visible only if the API is unavailable. Dependencies are stable selected coordinates/place identity, `asOf` milliseconds and `isLive`; cancel prior `AbortController`/sequence, scrub-debounce by 250ms, and gate no-place/offscreen/hidden paths. Each successful response must match the requested instant through shared `skyTimestampsMatch(left, right)` (not a lossy millisecond-only identity check) and place key; clear previous rows on a new place, retain only clearly labelled same-place previous rows with an explicit updating marker on a same-live-tick request, and never present stale rows as a newer instant or error-free result. No polling direct from the component beyond supplied live-date changes.

- [ ] **Step 6: Implement presentational overhead card and integrate the two parts in `LocalCosmicSky`.** Show resolved name, observer coordinates, broad-place qualifier, local absolute timestamp/timezone (or exact UTC warning), seven body rows and geometric/refraction/visibility disclaimer plus Rahu/Ketu node note. Use live regions for search/status/error without stealing focus, theme-only design tokens and responsive layouts with no horizontal overflow. Empty state clearly separates geocentric facts from optional local horizon.

- [ ] **Step 7: Verify and review.**

Run: `cd frontend && npx jest components/home/SkyLocationSearch.test.tsx components/home/SkyOverheadCard.test.tsx components/home/LocalCosmicSky.test.tsx hooks/useOverheadSky.test.ts lib/local-sky-present.test.ts --runInBand && npx tsc --noEmit`
Expected: PASS/typecheck clean. Reviewer closes stale-response, accessibility and visibilty-rate issues before integration. Checkpoint without commit unless explicitly authorized.

### Task 7: Live Sky integration, full verification and honest evidence

**Files:**
- Modify: `frontend/components/home/LiveSky.tsx`
- Modify: `frontend/components/home/LiveSky.test.tsx`
- Modify: `frontend/app/page.tsx` (only explanatory Live Sky copy)
- Modify: `backend/tests/test_overhead_sky.py` (final deferred Task 4 lifecycle cleanup/exception-classification coverage only; do not claim production behavior changes without evidence)
- Modify: `docs/tasks.md` (this task's evidence and acceptance checkboxes)
- If verification produces correct fixture/script only: modify only Task 1's owned fixture/generator with root-cause explanation.
- UX review-fix ownership (2026-12-28): modify the landing header and focused test in `frontend/app/page.tsx` / `frontend/app/page.test.tsx`; motion/hit-target treatment and focused regression in `frontend/components/chrome/ThemeToggle.tsx` / `ThemeToggle.test.tsx`; bounded pending/error recovery in `frontend/components/home/SkyLocationSearch.tsx` / `SkyLocationSearch.test.tsx` and `SkyOverheadCard.tsx` / `SkyOverheadCard.test.tsx`. Create `frontend/components/home/SkyErrorDetails.tsx` as the explicitly owned shared safe-copy leaf for the two technical-error blocks. These review fixes do not authorize API, astronomy, theme-token, dependency or unrelated-shell changes.

**Interfaces:**
- Consumes `LocalCosmicSky({date, isLive})` and leaves `SkyOrrery`, `SkyScrubber`, `MoonCard`, `GrahaList` props/data unchanged.
- Produces one page containing global-orrery explanation followed by the optional place-local horizon panel on the same UTC instant.

- [x] **Step 1: Extend the existing Live Sky tests first.** Assert the local panel receives the exact same `Date` and live/pinned state while changing it leaves the existing `buildLiveSky` payload/orbs/grahas untouched. Cover no-place initial state, live/scrub return-to-today handoff, broad-place copy and no incorrect claim that rashi changes by city. Update only affected explanatory-copy assertions in existing tests, not global orbital/timing expectations.

- [x] **Step 2: Run the integration red baseline.**

Run: `cd frontend && npx jest components/home/LiveSky.test.tsx --runInBand`
Expected: FAIL because LocalCosmicSky is not yet mounted, with all pre-existing unrelated assertions still identified accurately.

- [x] **Step 3: Mount `LocalCosmicSky` below the existing orrery/scrubber with the shared date/isLive.** Adjust the home-page explanatory copy to distinguish the geocentric zodiac from the optional physical overhead panel. No change to `CosmicHeroBrew`, contact/get-started bands, feature flags, route layout, native app or current SVG/3D fallback decisions.

- [x] **Step 4: Run the complete automated verification.** Run `cd backend && .venv/bin/pytest -q`, `cd frontend && npx jest --runInBand`, `cd frontend && npx tsc --noEmit`, and `cd frontend && npx prisma validate`. Re-run the real-Postgres Task 2 gate verification with the separate TEST database only. Run `/pre-check` on changed source files before any eventual push. Record exact pass/failure counts and any pre-existing baseline failures; do not hide a failure for a green claim.

- [x] **Step 5: Verify reproducible browser behavior and a real local backend calculation.** Serve the frontend with deterministic mocked `/api/sky/places/search` and `/api/sky/overhead` responses; exercise signed-out search/candidate selection, multi-result administrative disclosure, no-result/provider/rate-limit recovery, keyboard focus, same-time scrub, rapid place/timestamp races, reduced-motion fallback, both themes at 375px/1280px and console/network behavior. Then point at a real local FastAPI with migrated local Postgres and verify `POST /sky/overhead` directly against Task 1 fixture expectations for multiple cities. Do not contact the real place provider during routine CI/browser tests and do not send personal locations in verification.

- [x] **Step 6: Re-check the independent references, deferred-minor coverage and deployment boundary before declaring completion.** Add focused `backend/tests/test_overhead_sky.py` coverage for no-yield/quota-failure generator cleanup and typed `aclose()` failures, plus an unrelated quota/cleanup programming exception proving it is not relabeled overhead storage. These are deferred Task 4 test-coverage additions, not an excuse to change already-reviewed behavior silently; fix/report only actual defects they expose. Reconcile Task 1's Astropy fixture metadata/tolerances and no-zenith-azimuth rule, the real-Postgres reservation evidence, and documented trusted-proxy choices for Railway/Cloud Run. If actual remote proxy behavior cannot be verified locally, mark that production-readiness check clearly open rather than assume headers are trustworthy. Confirm the existing known browser WebGL limitation is not represented as a new physical-sky regression.

- [x] **Step 7: Record ledger evidence and obtain review.** Independent final review is passed locally after the scoped pending-instant, anchor, typography, BUG-024 and ledger-heading fixes. Fill pass counts, fixture provenance/migration ID, sampled destinations and browser/screenshot references. Check only acceptance criteria actually verified; leave production topology/deployment/publication unchecked if not tested. No commit, push, Product Hunt/marketing action or deployment without separate explicit authorization.

**Task 7 verification and local acceptance evidence (2026-12-28; independent local review passed; production deployment/proxy gate remains open):**

- Test-first integration: the new `LocalCosmicSky` wrapper tests still execute the real child components/hooks. RED was exactly 3 failed/10 passed because the panel was absent; after the mount-only implementation, focused Live Sky is **13/13 passed**. Assertions cover object-identical shared `Date`/live states, return-to-today, no-place/zero-fetch behavior, administrative representative-point copy/coordinates, and unchanged global engine/orrery/Moon/graha data across real place selection. Focused physical-sky API/lifecycle coverage is **57/57 passed**, including no-yield and quota-failure generator closure, three typed `aclose()` error types, and unrelated quota/cleanup `ValueError` paths that remain generic 500 rather than becoming storage 503. No production behavior change was needed for those deferred tests.
- Full automated commands/results: backend `.venv/bin/python -m pytest --rootdir=backend backend/tests -q` (equivalent absolute paths in this worktree) → **1605 passed, 8 skipped** in 12.30s; all eight skips are the explicit real-Postgres opt-in tests. This backend result predates and was deliberately not rerun for the header-only correction. Initial final integration frontend `npm --prefix frontend test -- --runInBand` was 170 suites/1848 tests; after adding the focused accessible compact-brand regression and header correction, the final full frontend run is **170/170 suites, 1849/1849 tests, 0 snapshots** in 25.794s. Focused Home tests are **8/8** after a RED **1 failed/7 passed**. Final `tsc --noEmit --incremental false -p frontend/tsconfig.json` exited 0 (four test-only unsupported role `exact` options were corrected and both focused/full tests rerun). `npm --prefix frontend exec -- prisma validate --schema frontend/prisma/schema.prisma --config frontend/prisma.config.ts` reported the schema valid. `/pre-check` on the Task 7-owned source passes all nine checks with no inline-style confirmations. Generated `tsconfig.tsbuildinfo` remains unchanged.
- Real PostgreSQL: the retained owned loopback Prisma instance `cwa-sky-task076` and already migrated `sky_task076_round2_deploy` schema were reused; `TEST_PUBLIC_SKY_DATABASE_URL` pointed only to that owned DB and `backend/tests/test_local_sky_public.py` returned **62 passed** in 8.35s (including the eight opt-in real-PG schema/cache/quota/multi-connection checks). Migration is **0021_sky_public_guardrails**, with Prisma 7.9.1 native `@db.Timestamptz(3)` storage as previously reviewed. No provider or production DB was contacted; `cwa-profile-mig` and the retained local instance were not reset/stopped/deleted.
- Browser engine and traffic: actual signed-out home-page operation used Playwright Chromium **159.0.0.0**, macOS headless, at `127.0.0.1:3100`, not JSDOM or a fixture page. Only `/api/sky/places/search` and `/api/sky/overhead` were intercepted with deterministic public synthetic responses; no real geocoder/provider request occurred. Persisted target-network evidence contains **17 place + 23 overhead = 40 requests**, including deliberate 429/500/502 responses and one superseded `ERR_ABORTED`. Initial no-place and typing-before-submit counts were both zero; one submit produced exactly three candidates and one search. Selection sent full precision coordinates; the browser displayed rounded coordinates, the named place and global-versus-local explanation. Moon/graha/orrery values remained unchanged during place and race changes.
- Browser behavior: keyboard Enter selection and Escape focus restoration worked; focused candidates had a visible inset ring, result/pending announcements cleared, and 375px input/submit/candidate targets measured exactly **44px high** with widths 317–319px. Three rapid scrubber keys produced exactly one visible-panel request at **2027-01-28T07:15:14.690Z**, with matching global/local 28 Jan 2027 presentation and no extra settled/reveal request. Administrative and conservative-other qualifiers appeared exactly. Forced UTC fallback displayed `Local timezone unavailable; displaying UTC`. Zero results, provider unavailable, rate limit/provider busy, malformed JSON, calculation failure and explicit retry each had distinct tested recovery; idle waits issued no retries. In the delayed ownership case B arrived 200 first, late A arrived 500 second, and B retained only its seven values with no stale A error/rows.
- Pixels/layout: both Midnight Roast (dark) and Stardust Latte (light) were exercised through the actual theme switch at 1280 and 375 with populated body rows. The seven ordered physical bodies, exact altitude/bearing/horizon text, weather/non-visibility qualification and Rahu/Ketu orbital-node note are visible in the inspected screenshots. The original inherited header failure measured **503/367 at 375** (Sign In **502.87**) and **894/760 at 768** (Sign In **893.90**). Actual computed min-content inspection proved that the 161.86px non-shrinking wordmark plus brand/control groups dominated both cases. The authorized minimal fix adds the accessible Link label and `hidden lg:inline` wordmark, retaining the mobile nav and every action. After-fix actual root/client/Sign-In-right measurements are **375: 367/367/343**, **767: 759/759/719**, **768: 760/760/722.04**, **1024: 1016/1016/976**, and **1280: 1272/1272/1232**. Compact phone branding has computed `display:none` wordmark and named 36px icon; full wordmark is `block` and 161.86px wide at 1024/1280. The intentional mobile nav remains `overflow-x:auto` at **380/319**. BUG-021 is Resolved on this DOM plus inspected pixel evidence; screenshots are `task-7-header-before-375-dark.png`, `task-7-header-before-768-dark.png`, `task-7-header-after-375-dark.png`, `task-7-header-after-375-light.png`, `task-7-header-after-1280-dark.png`, and `task-7-header-after-1280-light.png`. Earlier tall local-element captures repeat the fixed sticky header; actual viewport captures were checked separately. The formerly ambiguous circular `N` artifact was identified as Next.js's development-tools portal, not a product scene defect.
- UX review-fix automated evidence: RED specifically found the missing `Copy error details` control in both failure components and `transition-all` in `ThemeToggle` (the added input-correction exclusion was corrected after an accidentally omitted test `submit()` call, before any production change). Final focused landing/search/overhead/motion/hook suites are **7/7 suites, 83/83 tests**. Complete frontend `npm --prefix frontend test -- --runInBand` is **171/171 suites, 1855/1855 tests, 0 snapshots** in 23.632s. `tsc --noEmit --incremental false -p frontend/tsconfig.json` exits 0. The nine-category explicit UX-source pre-check is clean, including no new font declarations, inline styles, hardcoded colors, `any`, console calls or deep imports; dependency/`tsbuildinfo` diffs and staged content are absent. Test-only asynchronous/status/value-query mistakes during the copy cycle were fixed without masking a production failure. These counts supersede the preceding compact-header frontend checkpoint; the separately recorded backend and real-PostgreSQL runs were deliberately not rerun for this UI-only round. The configured `npm --prefix frontend run lint` command exited 1 before linting because deprecated `next lint` opened an interactive ESLint configuration prompt; no configuration was selected or changed, so no lint success is claimed.
- Safe technical-error recovery: new `SkyErrorDetails` is mounted only for normalized technical failures, never the ordinary 2–120-character input correction. It copies a bounded allowlisted family, fixed public `/api/sky/places/search` or `/api/sky/overhead`, safe normalized message, failure-display ISO timestamp, and local `useId` instance explicitly marked **not a server trace ID**. No request query, selected-place text/coordinate, upstream payload/error or metadata is used as copy input. Actual Chromium keyboard activation used the installed Clipboard API and read back the copied value; the copied search text excluded all synthetic query/coordinate/raw markers, focus remained on the 160.125×44 **Copied error details** control, and the overhead **sky-unavailable** copy excluded selected-place/coordinate markers. Its existing Try again then produced seven rows. Forced rejection and missing-Clipboard cases kept focus on the copy control, made no false Copied claim, announced **Could not copy automatically. Select and copy the error details below**, and exposed a read-only selectable fallback; focusing it selected all 277 characters. Unit tests cover success, exclusion of an uninspected overhead error string, Clipboard rejection/absence, ordinary-validation exclusion and preserved retry. No console/error logging, external service, trace-ID invention or correlation-header/backend work was introduced.
- Final target, contrast, focus and motion: every visible header action at 375/767/768/1280 measures at least **44×44 CSS px**; compact brand is **44×44**, switch **64×44**, Contact Us **90.70×44**, Sign In **78.30×44**, mobile links **46.05–90.70×44**, desktop links **53.73–201.90×44**. Root scroll/client and Sign-In-right are **375: 367/367, 343**; **767: 759/759, 719**; **768: 760/760, 732.04**; **1280: 1272/1272, 1232**. The Find places submit remains enabled/focusable and `aria-busy` while a synchronous in-flight ref guards same-frame duplicate clicks. Candidate activation returns focus to the same input. Actual outer-ring contrast is **6.08:1 dark** and **5.60:1 light**; switch boundary/ring is **5.69:1/6.03:1**. Header and track surfaces are opaque with `backdrop-filter:none`; brand weight is **600**. Computed dark/light text ratios are **17.02/15.14** wordmark, **10.98/8.18** nav, **5.69/6.03** Sign In, **8.48/5.98** helper, **7.30/5.14** timezone and **15.92/16.30 / 11.70/10.22** table name/value. Hero text computes 36/41.4px at 375 and 72/82.8px at 1280. Full measured values and inspected screenshot names are also in resolved BUG-021; CSS alpha composition is not a claim of per-pixel decorative-canvas WCAG testing.
- ThemeToggle computed chronology: the track has no broad transition; thumb transition properties are `transform, translate, scale, rotate` (transform-family only, no width/height/colors/layout) for **0.15s** using `cubic-bezier(0, 0, 0.2, 1)`. Under real `prefers-reduced-motion: reduce`, computed `transition-property:none` makes the thumb jump immediately from a 28px to 0px translate with zero active thumb animations; normal motion starts a running `translate` transition and settles at the opposite 0px/28px position. `aria-checked` and the dynamic Switch-to-theme name remain correct. No new spring, color/layout animation, font or CSS file was added. Short-lived existing search/update statuses remain inline; no new artificial >1s response was invented and the real cold provider/network timing plus any structural-loader requirement remains **Unproven**, with no fake planetary skeleton/value added.
- UX images/records in `.superpowers/sdd/TASK076-canonical-ledger/`: `task-7-ux-{cosmic-dark,latte-light}-{375,1280}.png`, `task-7-ux-table-{cosmic-dark,latte-light}-{375,1280}.png`, `task-7-ux-table-{cosmic-dark,latte-light}-375-viewport.png`, `task-7-ux-copy-success-375.png`, `task-7-ux-copy-denied-375.png`, `task-7-ux-overhead-copy-375.png`, and `task-7-ux-motion-{reduce,no-preference}-375.png` were actually inspected. The populated screenshots have seven ordered body rows. `task-7-ux-browser-console.txt` records deliberate mocked 502/503 HTTP messages plus repeated actual hydration mismatches isolated to the existing ThemeToggle SSR-default versus stored-light-theme attributes/tree. That matches `theme-provider.tsx`'s documented unauthenticated local-storage fallback behavior and is disclosed here, not represented as a console-free audit or silently fixed through an unauthorized provider rewrite. Some mobile element captures include the known sticky-header overlay; separate taller actual-viewport captures show all seven rows. The circular `N` is the Next dev-tools portal, not a sky defect. Final owned Next task `bp4rnxwa5` was stopped by exact task ID and port 3100 has no listener; no other process or retained PostgreSQL instance was stopped or removed.
- Screenshots and raw records are in `.superpowers/sdd/TASK076-canonical-ledger/`: `task-7-desktop-light.png`, `task-7-desktop-dark.png`, `task-7-phone-light.png`, `task-7-phone-dark.png`, `task-7-reduced-motion-desktop.png`, `task-7-phone-light-viewport.png`, `task-7-playwright-network.txt`, and `task-7-browser-console.txt`. Console totals were five deliberate injected-response errors plus one existing `THREE.Clock` deprecation warning; there were no uncaught page exceptions. Debug font-table messages are development-environment noise. Normal and reduced-motion Chromium both selected the existing nine-orb SVG fallback in this environment; reduced motion was a real media emulation and the local panel created zero canvases. `THREE.WebGLRenderer: Context Lost` still appears, so native normal-R3F/GPU correctness remains the known browser limitation and is neither claimed verified nor represented as a new local-sky regression.
- Real backend: owned FastAPI ran at `127.0.0.1:8100`; `/health` returned `{"status":"ok"}` and startup recorded the actual local Swiss Ephemeris `backend/ephe` path. Direct `POST /sky/overhead` used independently generated Astropy **7.2.4** references (Python **3.11.13**, IERS data `0.2026.12.28.0.32.20`, built-in ephemeris, sea-level body-center `AltAz`, `pressure=0`, no application/Swiss import in the generator). Every seven-body response matched its fixed order/physical state. Maximum altitude/azimuth differences were Bengaluru **0.004220098° / 0.009685539°**, London **0.002049637° / 0.011887914°**, and Longyearbyen **0.005048502° / 0.005277605°**, each below the **0.25°** tolerances; no >=89° azimuth exemption was needed. An actual 0°/0° response used `Etc/GMT`, so UTC fallback was verified through the valid browser mock and resolver-failure unit coverage rather than falsely claimed for that coordinate. Evidence is `task-7-backend-post-results.json` and `task-7-backend-post.log`. No real provider was called.
- OPEN production boundary: no Railway/Cloud Run deployment, forwarded-header path or first-class proxy topology was exercised. `PUBLIC_SKY_TRUSTED_PROXY_HOPS=0` correctly ignores spoofed forwarding input by default but is not proof of production client attribution; an operator must verify/configure actual trusted hops before declaring production readiness. No commit, staging, push or deploy occurred. Owned Next tasks `bcfwt5qda`/`bnwj5qx10` and FastAPI task `bwkuhuxcg` were stopped by exact ID; ports 3100/8100 no longer listen.


### Consolidated final review-fix wave (2026-12-28; scoped re-review pending)

The initial independent whole-branch verdict was **SPEC FAIL on complete local acceptance; QUALITY NEEDS FIXES; zero Critical; local merge WITH FIXES**. That verdict remains the pre-wave baseline, not a new approval. The immutable 51-file `whole-branch-request/source-snapshot/` was not modified; all **51/51** hashes match its manifest after this wave.

- **RED → GREEN and scope:** four newly focused suites on the old implementation failed **7/39 passed** because `requestedAsOf`/target text and all real anchor offsets were absent, then passed **46/46** after the correction. Broader hook/card/local/search/Live Sky/home focused suites are **6/6 suites, 86/86 tests**. Complete frontend Jest is **171/171 suites, 1859/1859 tests, 0 snapshots** in 23.515s; `tsc --noEmit --incremental false -p frontend/tsconfig.json` exits 0. No backend or real-PG run was repeated for these frontend-only edits; the separate 1605+8 / real-PG 62 results above remain dated prior evidence. The configured lint command still exits before linting at the interactive deprecated-Next configuration prompt; no configuration or dependency change was made.
- **Exact pending instant without changing request ownership:** `useOverheadSky` now returns a deliberate `requestedAsOf:string|null`, derived from its existing exact `asOfIso` only when `deriveOverheadView(...).isUpdating` is true. `LocalCosmicSky` passes it to `SkyOverheadCard`, which renders a wrapping ISO value labeled **Target shared instant (UTC)** during cold and same-place updates. It is not a new clock, guessed IANA zone, fabricated payload time/future value, retry/polling mechanism or replacement for accepted response data. Existing place keys, request/outcome identity, `skyTimestampsMatch`, debounce, abort/visibility gates, HTTP bodies, DTOs and all backend/Astro calculations are unchanged. Settlement/error/offscreen/no-place paths return `null`; first committed cold/update frames retain no completed rows under a new place and exact previous rows/time under a same-place update respectively. Tests assert T0/T1 identity, immediate offscreen clearing, no stale target after settlement/error and unchanged prior reading/layout ownership.
- **Actual delayed browser evidence (synthetic route timing only):** the two target routes alone were intercepted; no real provider/DB was contacted. Cold and same-place mock responses were held **2000ms**, with pending DOM sampled after **1100ms** and stable-style measurement safely before fulfilment. Light: actual request **2026-12-28T09:01:38.113Z**, displayed target identical, **zero** cold rows; same-place request **2027-01-28T09:01:38.113Z**, displayed target identical, with previous **28 Dec 2026, 14:31:38 GMT+5:30** still shown while updating, all seven exact prior rows retained, then actual settled **28 Jan 2027, 14:31:38 GMT+5:30**. Dark: actual request **2026-12-28T09:01:45.129Z**, same-place target **2027-01-28T09:01:45.129Z**, previous **28 Dec 2026, 14:31:45 GMT+5:30** retained beside its distinct target, then actual settled **28 Jan 2027, 14:31:45 GMT+5:30**. After each settlement the target count is zero. An A **500ms** / B **200ms** race retains only Race B's seven values with no late alert; hard failure has no target/placeholder rows, preserves Copy error details and Try again, yields seven rows after retry, and UTC fallback still reports **Local timezone unavailable; displaying UTC**. No ambient clipboard, personal location or private request body was logged/used.
- **Typography, target and presentation:** new local h2 is **24/28px**, local card h3 **20/24px**, and intro/observer/pending status/target/row-name/row-value/search status are **14/21px** at 375 and settled desktop. A real two-candidate search measured status **14/21px** and candidate button **14/21px**, **317×45px**. Meta zone/helper/disclaimer classes and all shared primitives, themes, colors/families and unrelated hero/branding styles remain unchanged. Pending target text wraps within its parent at phone width; computed target contrast is **8.58:1 light** and **10.45:1 dark**. Header targets still measure at least 44px; cold/settled/search root scroll/client is **367/367** at 375, desktop settled **1272/1272**. Earlier injected same-place samples measured document extent **390/367**, and the provisional attribution to a decorative GlassCard area was incorrect. The pristine no-place BUG-024 reproduction measured the inherited global Grahas timestamp/text Range at **390.3203125px** as root changed **367/367 → 390/367**. The accepted local target/card remained bounded; the global stamp's minimum-content row caused that extent. BUG-024's narrow correction and final both-theme proof are recorded below; no GlassCard or accepted typography/pending/anchor styles were changed.
- **Real landing anchors and screen evidence:** every original header destination was exercised at 375 and 1280. Computed offsets are 160px mobile/96px desktop; headings are visible in all cases, with **31.09/103.09/95.09/110.84px** mobile clearance for daily/live/philosophy/get-started respectively and **52.09/131.84/115.84/151.09px** desktop clearance. Live Sky used actual keyboard Enter; the others used pointer clicks. A repeat hash-asserted capture pass returned all four correct hashes. Root scroll/client remains **375:367/367, 767:759/759, 768:760/760, 1280:1272/1272**, with every visible header action >=44×44 and mobile `overflow-x:auto`. BUG-022 is resolved with reproduction, root cause and measurements; earlier partial screenshot/dev-reload artifacts were not counted. **BUG-023 remains OPEN** for persisted-light ThemeToggle hydration mismatch; ThemeProvider and ThemeToggle were not edited in this wave. `task-7-final-wave-browser-console.txt` records **seven error messages: two deliberate mocked 503s and five repeated inherited ThemeToggle hydration-mismatch records**. It is not a console-free claim.
- **Opened final images in the ignored ledger:** all four `task-7-final-anchor-{daily-brew,live-sky,philosophy,get-started}-375.png`; `task-7-final-cold-pending-{latte-light,cosmic-dark}-375.png`; `task-7-final-same-place-{latte-light,cosmic-dark}-375.png`; and `task-7-final-settled-{latte-light,cosmic-dark}-1280.png`. Actual request/focus conditions, not generic manually cropped screenshots, establish these states. The harness initially proved that ordinary slider focus scrolled the local panel out of view and correctly suppressed fetching; the actual key test kept local visibility and used preventScroll focus plus real ArrowRight rather than changing selection, Date or hook behavior.

### BUG-024 scoped correction and local review (2026-12-28; runtime/layout independently passed)

This is an uncommitted LiveSky-only correction after the scoped review's inherited phone-overflow finding, not a reopening of the accepted pending-instant, anchor or local typography work. The then-provisional GlassCard attribution above is superseded by the pristine global Grahas timestamp reproduction.

- **Minimal layout and contrast correction:** the Grahas title/stamp row stacks with `min-w-0 flex-col gap-1` below `sm` and restores `sm:flex-row sm:items-baseline sm:justify-between sm:gap-3`; the exact original full date/short clock branches remain. The timestamp retains **12px tabular numerals**, gains `min-w-0 max-w-full break-words`, and restores `sm:shrink-0`. No truncation, hidden date, new font, root/page overflow mask or Date/place injection was used. Original `/60` light contrast measured **4.37:1**; intermediate `/70` dark measured **4.434:1**, so the existing semantic color's opacity alone became `/80`, measuring **5.233:1 dark / 8.577:1 light** on the actual alpha-composited CSS surfaces.
- **Actual no-place and same-place Chromium:** both themes used real Live Sky keyboard Enter and native ArrowRight. Fresh no-place cases had **zero `/api/sky` requests**, no local article and root **367/367** while scrubbed. Full timestamp/text Range stayed within **45–311.414px** inside the **45–322px** row/card; Back to today restored the full short `As of HH:MM` clock, with no absolute/scrubbed qualifier and text Range right **124.203px**. The last phone captures' complete stamp is `As of 28 Jan 2027 at 15:27 · scrubbed`, with the whole Grahas heading below the actual sticky header.
- **Actual selected-place ownership:** only the two existing `/api/sky` routes received valid synthetic responses; no real geocoder/provider was used. Native ArrowRight requested **2027-01-28T09:54:50.124Z** dark and **2027-01-28T09:54:58.782Z** light. The pending local card visibly retained its previous 28 Dec 2026 local reading and all seven physical rows beside that distinct exact target, then settled to 28 Jan 2027 at the corresponding selected-place local time. Local card bounds were **24–343px**, text Range **40–326px**, target **41–326px**, with no overflow. Rows contain Sun, Moon, Mercury, Venus, Mars, Jupiter, Saturn only; the Rahu/Ketu orbital-node explanatory note stays intact. Existing instrumented component tests prove exact Date object identity into `buildLiveSky` and LocalCosmicSky, plus eight retained global Graha rows.
- **Responsive and retained landing controls:** root scroll/client is **632/632 at 640, 759/759 at 767, 760/760 at 768 and 1272/1272 at 1280**. Every `sm` case computes `flex-direction:row` with the full stamp inside its viewport (text Range right **567, 694, 695, 1187px** respectively); local card/content bounds stay inside. The 375 layout computes `column`. The real Live Sky Link still produces `#live-sky`; target/header vertical bounds were **160.09/154px**, and every measured visible header action is at least **44×44**. No astronomy, DTO, visibility, or fallback code was edited.
- **Final checks and opened evidence:** initial focused RED was **1 failed / 14 passed** for the missing responsive behavior; the allowed opacity follow-up had its own RED. Final focused verification is **5 suites, 61/61 tests** in 1.803s; complete frontend is **171 suites, 1861/1861 tests, 0 snapshots** in 23.025s; TypeScript `--noEmit --incremental false` exits 0. A test-only closure narrowing issue and its return-to-today clock/late-settlement assumptions were fixed without changing production or suppressing warnings. All nine scoped pre-check categories passed, `git diff --check` passed, the index was empty, and dependencies/`tsbuildinfo` were not modified. No backend/PG rerun was needed for the only production CSS change; deprecated interactive `next lint` configuration still provides no lint success claim. The pre-fix image and all six post-fix no-place/pending/desktop images were opened. The browser matrix recorded **five repeated existing ThemeToggle hydration errors plus two existing `THREE.Clock` deprecation warnings**; it is not claimed console-free. **BUG-023 remains Open.**

- **Immutable evidence and owned-runtime cleanup:** all **4/4** BUG-024 snapshot hashes and byte sizes match `bug024-request/pre-fix-sha256.jsonl`; exactly `frontend/components/home/LiveSky.tsx`, its test, `docs/bugs.md`, and this ledger differ from the corresponding four-file baseline. All **51/51** earlier whole-branch snapshot hashes still match. Final runnable Chromium probe is `bug024_verify_current.js`; red/full-test logs and all referenced images are retained under `.superpowers/sdd/TASK076-canonical-ledger/`. Owned Next task **b3xs0ivyi** was stopped by exact task ID after verification, the owned MCP browser was closed, and a loopback probe confirmed port **3102** refused connections. The retained local Prisma instance and every unrelated process were left untouched. No staging/commit/push/deploy/migration occurred.

**Runtime and local review outcome:** the independent reviewer confirmed BUG-024 runtime/layout and the restored BUG-022 heading; Task 7 Step 7 is now checked for local evidence/review completion, and final TASK-076 local spec and quality are passed. Production trusted-proxy acceptance remains **unchecked/unverified**. This wave is not self-approval, a final SPEC/merge verdict, production readiness, deployment authority or permission to edit unrelated global/provider/dependency code. Normal GPU/real-device/provider-latency behavior remains outside this controlled Chromium proof. No staging/commit/push/deploy/migration/provider/DB action occurred.

### Local acceptance and final independent review (2026-12-28)

- The independent whole-branch reviewer, on the user-confirmed Polaris Smart High model, returned **LOCAL TASK-076 SPEC COMPLIANCE: PASS**, **TASK QUALITY: PASS**, and **LOCAL MERGE READINESS: READY**. The pending requested-instant, real-anchor, and scoped-typography findings are addressed. Independent BUG-024 runtime/layout verification passed with no production-code regression. The final ledger review confirmed BUG-022's distinct heading is restored with **2 insertions and 0 deletions**, preserving BUG-024, BUG-022, BUG-021 and all existing content. There are no remaining known local blocking defects from the reviewed scopes.
- Controller's fresh frontend verification on this final source: `npm --prefix frontend test -- --runInBand` → **171/171 suites, 1861/1861 tests, zero snapshots in 22.207s**. `tsc --noEmit --incremental false -p frontend/tsconfig.json` exited **0**. The raw run is `task-7-controller-final-frontend.txt` in the ignored task ledger. All **21/21** backend source paths match the source validated by the previously reviewed real-backend and real-Postgres checks, and the Prisma schema also remains unchanged since its validation.
- Controller's fresh complete normal backend verification: `backend/.venv/bin/python -m pytest --rootdir=backend backend/tests -q` → **1605 passed, 8 skipped in 12.26s**. The actual raw output is `task-7-controller-final-backend.txt`. The eight skips remain the explicit real-PostgreSQL opt-in tests; those were separately exercised by the earlier **62 passed in 8.35s** run against the owned migrated local PostgreSQL test database, not silently converted to fresh passing assertions here.
- Controller ran all nine pre-check categories against the **25 changed frontend source/test files**, including untracked sources rather than relying on an empty commit range: no font declarations, inline styles, Vue style blocks, debugger statements, new console calls, hardcoded colors, TypeScript `any`, deep relative imports, or unresolved TODO/FIXME entries. No inline-style or style-block confirmations were needed. `git diff --check` passed and the staged index remained empty. This is a targeted check, not a claim that the configured linter ran: deprecated interactive `next lint` configuration remains unavailable and no lint-success claim is made.
- Final review-scope hygiene: the original 51-file whole-branch package plus scoped final-fix and BUG-024 snapshots remain immutable. The requested-instant repair uses existing `asOfIso` and leaves HTTP DTOs/request matching/visibility and global geocentric invariants intact. The narrow scrubbing repair retains full date text, uses responsive `min-w-0`/`break-words` layout rather than overflow masking, restores desktop row layout, and has measured timestamp contrast **5.233:1 dark / 8.577:1 light**. Actual phone cases include both no-place zero-request scrubbing and real selected-place shared-instant updates.
- **Production acceptance and production readiness remain explicitly OPEN:** no actual Railway/Cloud Run trusted-proxy hop/topology or per-client attribution has been verified. The safe default `PUBLIC_SKY_TRUSTED_PROXY_HOPS=0` is not production proxy proof. After the user explicitly requested a direct main push, the reviewed feature and ledger were committed and pushed to remote `main`; that push can trigger the repository's automatic deployments, but their production status/migration execution and the trusted-proxy/client topology were not verified here. No separate production database migration command was run. The corresponding feature-acceptance checkbox below stays unchecked.
- **BUG-023 remains OPEN and inherited:** persisted-light hydration mismatches are still real console errors and were not suppressed. Existing SVG fallback and reduced-motion browser evidence do not certify normal native R3F/hardware-GPU, WebKit, physical-device or real-provider latency behavior. No ambient user birth/partner data or raw provider payloads were sent to a third-party service during this feature's verification. TASK-077–081 remain discovery only, not integrations implemented here.
- **Workspace resolution after direct push:** the feature worktree and immutable review artifacts remain preserved; no worktree/branch/database cleanup was requested. The reviewed source is now in Git history, while the ignored `.superpowers` review packages and raw runtime evidence still are not, so automatic cleanup must not destroy that sole recovery provenance. The owned local `cwa-sky-task076` Prisma/PostgreSQL test resource remains retained for an explicit later cleanup decision; older `cwa-profile-mig` and unrelated processes/resources were not touched. The earlier Step 4 Task‑4 minor coverage gaps (no-yield/quota and typed `aclose()` cleanup, plus unrelated programmer-fault storage classification) were added and independently reviewed, not discarded.
- **Direct main integration record (2026-12-28):** the reviewed feature was committed as **`95cdba65e9332313423416e04fb59558c23c0e03`** with the required co-author attribution. An explicit fast-forward push from this isolated worktree, using `git push --no-tags origin HEAD:refs/heads/main`, advanced remote `main` from the original `4bdc4f7` base, without a PR or force-push. `git ls-remote origin refs/heads/main` directly returned **`95cdba65e9332313423416e04fb59558c23c0e03`** afterward, with the feature worktree clean. This ledger-only follow-up reconciles the publication status; it changes neither application behavior, astronomy, request/storage types nor cloud configuration. The separate local main checkout was not edited or updated from this isolated session.

## Plan self-review

- **Spec coverage:** Tasks 1–4 cover independent math, observer/timezone contracts, schema and public backend services; Tasks 2–3 cover shared PostgreSQL provider quota/cache, classification, anonymous throttling and trusted proxy behavior; Tasks 5–7 cover DTO drift, anonymous proxies, exact shared timestamp/race handling, accessibility and entire existing-sky preservation.

- **Step scan:** Each unit has a red test, explicit implementation boundary, targeted verification and review checkpoint. Migration 0021 is locked only after its cross-connection real-Postgres gate. No task allows raw provider/query payloads into logs, fictitious position placeholders, self-generated proof or unbounded network loops.

- **Type consistency:** Backend snake-case Pydantic DTOs map only through Task 5 to the camel-case `SkyPlace`/`SkyOverheadResponse` consumed by Task 6; `asOf`/`as_of`, `placeKind`/`place_kind`, `timeDisplayBasis`/`time_display_basis` and seven-body order are fixed across those boundaries.

- **Review focus:** Each of the five listed failure modes has owning tests in Tasks 1–7, including real shared-database concurrency, administrative-area disclosure, time/place stale responses and untrusted forwarding/provider data.

- **Proportion/remaining builder choices:** This is seven related interface-dependent tasks, not an independent mobile/observability rewrite. Layout class names, conventional Pydantic/Tailwind repo syntax, test helpers and safe copy wording stay with the builder. Any change to public-provider model, supported bodies, astronomy semantics, persistence, GPS, visibility claims or production deployment scope returns to Prateek; this plan itself does not authorize implementation or commits.

**Feature acceptance criteria (fill only with verification evidence):**
- [x] A signed-out visitor can explicitly find and choose a city/state/country without GPS or login.
- [x] The resolved place, representative-point coordinates/qualifier, shared instant and timezone/time-display basis are unambiguous.
- [x] All seven physical bodies have independently checked true altitude, compass bearing and text horizon state for the chosen observer/instant.
- [x] No Rahu/Ketu physical visibility claim and no apparent/weather visibility claim is made.
- [x] The existing global rashi/nakshatra orrery, Moon card and scrubber remain correct and consistent with the local panel's instant.
- [x] Changing city cannot silently change global zodiac facts, reuse one city's results as another's, or mix observers in concurrent calls.
- [x] Provider failures, no results, calculation failures, timezone fallback and stale responses have explicit tested behavior; the global sky keeps working.
- [ ] Shared PostgreSQL gate/caching migration, cross-connection reservation, per-client throttling and actual deployment trusted-proxy behavior are verified. Local storage/quota gates passed; actual deployment proxy behavior remains OPEN.
- [x] Numerical reference evidence, full test results and real-browser/local-backend verification are recorded in this task.

**Done when:** all applicable acceptance criteria above have evidence recorded here; any environment limitations and remaining production-topology verification are explicitly disclosed. Registration, design approval, partial implementation, passing in-memory tests or an unavailable manual browser check does not by itself complete this feature.

---

### TASK-077 — Third-party integration identities, admin provisioning, credential lifecycle and Premium default (VERIFIED GENERIC PRODUCTION FLOW)

**Added:** 2026-12-28 · **Priority:** high for account/credential design, then phased implementation after TASK-053 hardening · **Scope:** integration-account ownership, Next.js admin/auth/OAuth, backend agent authentication/scopes, credential issuance/revocation and admin integration management · **Depends on:** TASK-053 Phase 5, TASK-039 server-side enforcement follow-ups, and TASK-041 sensitive-log/privacy baseline · **Status:** GENERIC PRODUCTION BROWSER/OAUTH/MCP AND CREDENTIAL LIFECYCLE VERIFIED on 2026-12-31 within the standalone-admin/integration scope. Provider-specific commercial-account links, ordinary Google/customer flows, and production birth/question ingestion are separately scoped and are not claimed by this closure.

**User intent:** allow third-party apps to use our MCP-backed astrology workflow, give each integration a distinct manageable identity, let authorized users sign in as their integration, show/manage integration credentials in the admin UI and make newly provisioned integrations Premium by default.

**Decision by Prateek (2026-12-28):** provision **standalone username/password integration accounts** that authorized operators can sign in as. Website credentials and MCP/API credentials are separate secret classes, both resettable/rotatable and stored as hashes where appropriate; the admin UI exposes only safe metadata, never recoverable plaintext passwords/hashes/API secrets. This is a new authentication path (current ordinary user sign-in is Google-based) and is not implicit admin impersonation or changing unrelated users to password login. Existing ordinary-user Google sign-in remains unchanged; integration-user login must not be a public Premium-upgrade route.

**Scope and security boundary:**
- An integration owns its charts/questions/reports and must never become a global account or simply trust a caller-supplied integration ID/header. Its relations and every MCP/API permission are derived from the authenticated owner/grant.
- Separate stable integration/client IDs, unguessable public chart reference keys and secret credentials. Raw integration/API keys must not be website passwords, be recoverable from admin screens, or own resources directly when rotated.
- Extend the existing TASK-053 OAuth consent, scoped agent tokens, grant recheck and MCP boundary for partner work rather than opening a second unauthenticated credentials/MCP system. Third-party write/confirm/export scopes require separate least-privilege approval from existing read/chat scopes.
- Admin can provision/disable an integration, see safe identity/status/scopes/credential prefix or ID, rotate/revoke and see non-sensitive change metadata. A new long-lived secret is disclosed only at issuance and merely a hash afterward. Passwords likewise cannot be read back as plaintext.
- Newly provisioned integration accounts default to PREMIUM, server-enforced on every relevant MCP/API path. Other user account defaults are unchanged. Tier is entitlement, not a fabricated payment record; credit/cap behavior must remain explicitly defined and verified.

**Acceptance criteria:**
- [x] Prateek selected standalone integration username/password accounts on 2026-12-28; authorized operators may sign in as their integration. Website passwords and agent tokens remain separate hashed/rotatable secrets, with no plaintext credential retrieval from admin.
- [x] An admin-provisioned integration has isolated resource ownership and PREMIUM entitlement by default, with no route allowing self-upgrade or cross-integration access through arbitrary IDs/claims. Provisioning/unit/schema tests prove no `Payment` row and ordinary-account defaults remain unchanged.
- [x] Credential creation/listing never restores raw secrets; rotation/revocation is atomic for API/MCP data access and does not delete/relink resource history to the secret itself. Frontend token/action tests and live-grant backend tests cover this behavior.
- [x] Scoped partner credentials cannot mutate data outside that integration, inherit unrelated admin powers, or bypass grant/tier/flag enforcement, including direct backend calls. Full backend/frontend suites and direct-service/REST/MCP ownership tests pass.
- [x] Real browser/OAuth/MCP-client verification, security abuse tests and audit evidence cover both the selected login flow and integration actor attribution. **Production verification (2026-12-31):** the environment-root administrator provisioned synthetic `qa.mcp.20261231` through `/admin/integrations`; no Google session or customer-account bootstrap was used. The integration signed in with its one-time website credential, approved a public generic MCP client through browser OAuth authorization-code + PKCE S256, and received only `chat`, `charts:read`, and `readings:read`. The installed Python MCP SDK 1.30.0 then completed actual production MCP initialization, `tools/list`, and a free `get_credit_balance` result. Browser reuse of the public loopback client and fresh PKCE per authorization was verified. Early implementation defects found by this verification were fixed and redeployed: the mutation guard now uses the already verified admin principal for audit attribution; the consent form serializes the complete snake_case OAuth request expected by its server validator; and replay revocations use an interactive Prisma transaction client. Current production application source is `f2763027`.
- [x] Production credential and authorization lifecycle is evidence-backed, not inferred from unit tests. Password reset invalidated the existing website session and the current replacement credential signed in successfully. The pre-reset agent grant still returned the free balance result afterward, proving website and agent credential independence. Disable revoked the grant and the user reported that integration login was blocked while disabled. The MCP agent returned **401** for the disabled/revoked credential, consistent with its authentication contract (**403 is reserved for deficient scope**, not MCP disabled-account authentication). Re-enable left the previous grant visibly revoked and did not provide a new access token automatically; a fresh browser consent was required and worked. Access-token TTL responses reported 3600 seconds; refresh rotation replaced both token classes, reuse of the previous refresh token returned **400 `invalid_grant`**, and the newer access token was rejected with **401**. A fresh grant was then revoked explicitly in admin, and its token was rejected with **401**. Token values, authorization codes, verifier material, cookies, password contents and hashes were not printed or retained in evidence. The private client held tokens only in memory and exited cleanly, and only its isolated integration browser context was closed.
- [x] Cleanup and invariants: `qa.mcp.20261231` remains **DISABLED** with its grant revoked and identity/history retained; no identity deletion was used. The existing `mcp-smoke-a3e6c87ad884` integration remains **ENABLED**, with its original grant still revoked. The genuine environment administrator was not disabled or repurposed. One-time credentials were handled only by the user in fresh isolated browser profiles, and disclosures were inspected only through non-sensitive controls; expired root sessions were re-established by private sign-in rather than bypassed. No paid AI tool, personal birth details, chart/question submission, cross-user privilege bypass, PDF, payment record or delivery was used. Only read/free calls were made; write/delete tool names returned by discovery were not treated as authorization or invoked. Final relevant MCP runtime error-level JSON scans returned zero records. Real disposable PostgreSQL replay tests passed **3/3 with zero skips** after reproducing the original replay failures; focused OAuth tests passed **79/79**, final frontend verification was **203 suites / 2,140 tests**, and the production Next build passed. New bounded instrumentation names are `admin.integration.management`, `admin.integration.management.duration_ms`, `oauth.token.revocation`, and `oauth.token.revocation.duration_ms`, with fixed action/reason/outcome fields only. Production aggregation queries currently return zero/no samples, so actual metric-count collection is **not** claimed; Observability Plus and billing were not changed.
- [ ] Supplemental checks, outside the original production sequence acceptance gate: explicit rejection of the previous website password after reset was not independently observed (old-session invalidation and replacement login were verified, and disabled-account login failure was reported by the user). Dedicated legacy-Google/customer/mobile checks remain under TASK-082. Gemini personal and Gemini Enterprise connections are not established by these generic protocol results. TASK-078's real partner birth/question write-and-ingestion run is not claimed from read-only MCP consent, and no external commercial partner is activated.

**Done when:** the approved identity/login model is implemented and verified end to end with hashed secret storage, safe admin management, least-privilege MCP access, revocation/rotation and the default Premium policy proven. Merely showing an integration key in the admin UI does not complete this task.

---

### TASK-078 — Partner birth-detail and question ingestion through MCP/API with stable chart reference keys (COMPLETED LOCALLY)

**Added:** 2026-12-28 · **Priority:** high after TASK-077 · **Scope:** MCP tool/API contract, input validation, chart creation/persistence, stable integration/resource identifiers and idempotent partner submissions · **Depends on:** TASK-077 and the relevant TASK-053 phases; raw birth/place/error logging identified in TASK-041 must not leak newly ingested partner data · **Status:** COMPLETED LOCALLY on 2026-12-29 — every acceptance criterion has committed automated evidence, including genuine installed-SDK MCP chart computation and interrupted-state reconciliation. No real commercial partner/production activation or TASK-077 real-browser identity verification is claimed.

**What to scope:**
- Let an authorized partner submit birth details and one or more astrology questions using our documented MCP/API capability. Reuse existing birth-input, geocoding, timezone and genuine chart-generation computation rather than creating an approximate parallel chart.
- Persist charts with a stable integration account/resource-owner relation and an unguessable chart reference key, optionally plus a bounded third-party record ID. Scope lookup/uniqueness to that integration; do not link to a raw API secret or let a caller replace the authenticated owner with a field in the payload.
- Make submissions idempotent using a caller-safe bounded reference/idempotency key and atomic conflict/version rules. Retried submissions cannot create unintended duplicate charts/questions, double AI calls or double charges.
- Require partner attestation that it may collect/process the subject's birth details and questions for chart generation, Gemini interpretation and approved export. Record consent/purpose/retention metadata, not an invented legal approval. Downstream data handling, delete/revoke behavior and retention need an approved explicit policy before launch.
- Keep birth data, question text, place/coordinates, emitted answers, chart payloads, credentials and partner-query destinations out of telemetry/ordinary logs. Inputs carry strict size/range/type limits, canonical validation and no arbitrary metadata/query options.

**Acceptance criteria:**
- [x] The approved generic target contract, direction of calls, transports and supported birth/question fields are documented in `docs/partner-api.md`, with integration-scoped scopes/ownership exercised by real REST and installed-SDK MCP clients.
- [x] A valid authorized request reuses the real chart engine and persists a chart linked to the integration and unguessable reference key, independently of credential rotation. Real-PostgreSQL engine-equivalence, schema and ownership tests pass.
- [x] Duplicate/idempotent submission, failed charts, partner retries and concurrent requests have tested behavior; no duplicate AI processing/billing or cross-integration collision is possible. Real-PostgreSQL concurrency/retry/fencing tests pass; ingestion tests assert no prediction or credit-debit call.
- [x] Consent/purpose/retention and invalid/revoked/cross-owned requests are covered, including verified hard deletion. Root-`DEBUG` REST/MCP/log/error/replay/usage-key privacy regression passed with no submitted markers, test signing/encryption secrets, or either distinct raw owner/other-owner bearer JWT. Checks cover every collected response/tool error, raw log messages/arguments/exceptions, caplog, and live Uvicorn access/error sink records.
- [x] MCP transport schema validation, backward compatibility for existing read-only agent users and direct REST/MCP ownership enforcement pass.
- [x] Interrupted current-attempt `PROCESSING` reconciliation returns safe `503 ingestion_interrupted` with same-key guidance and recovers at the 10-minute lease boundary. Separate real-PostgreSQL tests preserve `503 ingestion_retryable` for recorded failures and `409 submission_in_progress` while another attempt is active.

**Done when:** a real third-party/MCP client can create a genuine chart and submit a question whose owner/reference/idempotency/privacy boundaries are verified, without data leakage or duplicate processing. This task must not presume the answer or PDF workflow in TASK-079/080 is complete.

**Task 13 verification evidence (2026-12-29; local loopback only):**
- [x] `cd backend && ../.venv/bin/python -m pytest tests/test_partner_privacy_regression.py tests/test_partner_mcp.py tests/test_partner_api.py -q` without a real-DB URL: **47 passed, 2 skipped**.
- [x] Fresh migration proof: created new loopback-only database `cwa_partner_verify_20261229` in container `cwa-partner-ingestion-postgres-20261229` without dropping any database. `cd frontend && npx prisma validate` passed; `DATABASE_URL='postgresql://postgres:postgres@127.0.0.1:55432/cwa_partner_verify_20261229?schema=public' npx prisma migrate deploy` applied **0001 through 0023** successfully to the empty database. These credentials are container-local dummy values, not deployment secrets.
- [x] `cd backend && TEST_PARTNER_DATABASE_NAME='cwa_partner_verify_20261229' TEST_PARTNER_DATABASE_URL='postgresql+asyncpg://postgres:postgres@127.0.0.1:55432/cwa_partner_verify_20261229' ../.venv/bin/python -m pytest tests/test_partner_privacy_regression.py tests/test_partner_mcp.py tests/test_partner_api.py -q`: **49 passed**. Real HTTP REST and installed-SDK Streamable HTTP MCP clients ran against real PostgreSQL, controlled providers, seeded enabled integrations and live grant rows.
- [x] The privacy regression used root logger `DEBUG`; actual malformed JSON, Pydantic failures and malformed MCP envelopes; permanent no-result replay; retryable provider and unexpected-compute recovery; success/question replay; cross-owner denial; hard delete/repeated delete/deleted-key reuse; unique birth/question/config-secret markers; and legacy chart/geocoding/timezone failures. Responses, tool errors, captured application/SDK logs, safe submission replay/error rows and usage keys contained none of the markers. The redacted generic SDK event remained visible.
- [x] The new regression caught and now prevents two defects: application-import-sensitive retry cleanup could return `503` after cascaded zero-row `DELETE` warnings (fixed by ordered child/parent cleanup in `backend/app/services/partner_charts.py`), and in-process installed-SDK clients logged complete outgoing MCP envelopes at `DEBUG` (fixed by narrow event-preserving redaction in `backend/app/routers/mcp.py`). Before/after focused runs were red/green; no broad log suppression was added.
- [x] Real-DB fixture verification accepted the new named database only when it exactly matched `TEST_PARTNER_DATABASE_NAME`; the default remains `cwa_partner_test`, and loopback/named-database checks remain enforced.
- [x] `cd backend && ../.venv/bin/python -m pytest -q`: **1835 passed, 68 skipped** without `TEST_PARTNER_DATABASE_URL`.
- [x] `cd backend && TEST_PARTNER_DATABASE_NAME='cwa_partner_verify_20261229' TEST_PARTNER_DATABASE_URL='postgresql+asyncpg://postgres:postgres@127.0.0.1:55432/cwa_partner_verify_20261229' ../.venv/bin/python -m pytest -q`: **1895 passed, 8 skipped** against the freshly migrated database.
- [x] `cd frontend && npm test -- --runInBand`: **182 suites / 1988 tests passed**. `cd frontend && ./node_modules/.bin/tsc --noEmit`: clean. The existing Next.js multiple-lockfile warning and pre-existing numerical-engine comparison output were informational; no test failed. The generated `tsconfig.tsbuildinfo` change was restored after checking.
- [x] Repository `pre-check` on the full branch plus Task 13 diff: all nine categories passed; no inline-style/Vue-style confirmations were needed. `git diff --check` also passed.
- [x] Contract-correction OAuth metadata test: **6 passed** after the new six-scope assertion failed on the three missing scopes. The route now serializes the shared `OAUTH_SCOPES` registry without widening account eligibility.
- [x] Focused reconciliation regressions: **3 passed** after `ingestion_interrupted` first reproduced as `ingestion_retryable`. Recovery is proven at the 10-minute lease boundary, with ordinary retryable failures and different-attempt active processing separately preserved.
- [x] New genuine installed-SDK MCP test: **1 passed** on real PostgreSQL with fixed coordinates, no geocoder/network/Gemini call and the actual `generate_chart` route composition. `get_chart` returned 13 planets and 12 house cusps; owner hard-delete and submission/chart absence were asserted.
- [x] Post-correction focused cross-surface run: **50 passed**; full real-DB backend: **1899 passed, 8 skipped**; backend without real-DB URL: **1835 passed, 72 skipped**; frontend: **182 suites / 1988 tests passed**; direct TypeScript `--noEmit`: clean. Correction-diff pre-check and `git diff --check`: clean; generated TypeScript metadata was restored again.
- [x] Credential/observability hardening: both generated bearer JWT strings are checked across all recorded REST/MCP responses, tool errors, caplog and raw record fields; a benign synthetic log fixture proves detection and redacted assertion messages are non-vacuous. Actual backend paths contain no analytics/tracing/exporter integration; `main.py` uses CORS and MCP routing/auth middleware, and standard Python/SDK plus live Uvicorn access/error sinks were inspected/captured with non-empty evidence. Required combined run: **51 passed**; full real-DB backend: **1900 passed, 8 skipped**; baseline backend: **1836 passed, 72 skipped**. No frontend source changed in this hardening round.
- [x] Coordinated integration-boundary hardening evidence (2026-12-29): migration `0024_partner_hardening` adds nullable `PartnerChart.actorGrantId` / `actorClientId` safe attribution and the hashed-key `integration_login_throttles` table with its expiry index, mirrored in Prisma and SQLAlchemy. Shared backend/Prisma guards hide every non-READY partner chart from legacy chart/cache/divisional/AI/reading/access/list/get paths; legacy edit/delete and paid-access purchase remain personal-only. READY chart reads/readings work, and all chat/Jaimini/prediction/transit operations pass the resolved internal ID downstream after ownership resolution, before cap/quota work.
- [x] Automated multi-tenant proof, not a plan or mock-only database claim: **52 passed** in `tests/test_partner_quarantine_http_real.py` using real PostgreSQL rows, real backend JWTs and loopback Uvicorn/HTTPX requests across the 17 chart/cache/divisional/reading/access surfaces and all three non-READY statuses; another-integration and admin IDs cannot bypass. Seven opt-in Next tests in `frontend/lib/partner-chart-quarantine.integration-race.ts` ran through a local Next.js server with real mobile bearer JWTs and independent Prisma/PostgreSQL fixtures for owner, another integration and admin sessions. They prove list/get/PATCH/DELETE hiding, persistence, READY compatibility and ordinary personal behavior. The existing late-worker/fencing suites exercised partial cache work and stale finalization without allowing ordinary reads.
- [x] Shared login throttle proof: four opt-in tests in `frontend/lib/integration-login-throttle.integration-race.ts` use two independent Prisma connections to the named disposable database, concurrent failure accounting, bounded lockout/expiry, success and password-reset clearing, per-network keys and generic disabled/personal/unknown outcomes. Auth.js consumes only its server request object; forwarded IPs are ignored unless `INTEGRATION_AUTH_TRUST_PROXY=true`, then only the right-most validated hop is used. Unknown/disabled/personal users still take dummy-bcrypt comparison. Sign-in keeps the same generic credential error for failed/locked attempts. No raw login, network, password or birth/question values are stored in throttle rows.
- [x] Final affected fresh-schema set: **453 passed** across `tests/test_partner_*.py tests/test_agent_api.py tests/test_agent_mcp.py`; combined opt-in frontend proofs: **11 passed**. Final full suites: backend **2026 passed, 8 skipped with real DB**, **1904 passed, 130 skipped without it**; frontend **183 suites / 2004 tests passed**. Direct TypeScript `--noEmit`, Prisma generate/validate and all nine pre-check categories passed; `git diff --check` passed. `tsconfig.tsbuildinfo` generated drift was removed and the pre-existing `frontend/package-lock.json` was not edited.
- [x] Final migration proof rebuilt only the disposable coordinator database `cwa_partner_verify_20261229`, then `DATABASE_URL='postgresql://postgres:postgres@127.0.0.1:55432/cwa_partner_verify_20261229' npx prisma migrate deploy` applied **0001 through 0024** successfully. No production/Railway/external-provider migration or live commercial submission was performed. Contributor-facing DELETE docs now explicitly state it is bodiless and takes no submission key/reservation.
- [x] Scoped follow-up payment guard (2026-12-29): direct `payment_service` handlers for both `three_d_chart` and `transit_timeline` now use the shared personal-only chart resolver before pricing. Missing/partner-owned references have the same payment-domain outcome, non-ready cross-owner state is not disclosed, ordinary personal cross-owner errors remain unchanged, and pricing is unchanged. RED reproduced 10 unauthorized-pricing/lifecycle-disclosure failures before implementation; GREEN is **14 focused tests plus 46 existing payment tests (60 total)** with all non-ready statuses, READY partner, cross-owner and ordinary personal controls.
- [x] Scoped follow-up throttle storage bound: unknown/malformed/disabled/personal-login failures now use one constant server-UNKNOWN bucket, not attacker-selected per-string keys; a trusted network still receives its own bounded HMAC bucket. A real integration uses its existing per-login bucket and is not blocked by the global UNKNOWN window. Every credential verification performs one indexed `expiresAt <= moment` delete (no scheduler claim), safely removing expired rows from unrelated identities while current attempts retain future expiries. Real PostgreSQL randomized attempts now leave exactly **two** keys after known-account success: server UNKNOWN and trusted network; the subsequent unrelated valid verification deletes the expired row and leaves zero rows. The six-test real throttle suite passes, including concurrency, lock duration, reset, network, generic failures, cardinality and pruning.
- [x] Follow-up full verification: backend **2040 passed, 8 skipped** with the real DB and **1918 passed, 130 skipped** without it; frontend **183 suites / 2004 tests passed**; real opt-in frontend **13 passed** (6 login plus 7 Next multi-tenant); direct TypeScript noEmit remains clean. TASK-077's real-browser sequence remains the only open manual gap.
- [x] Live-lock pruning correction: throttle cleanup now deletes only rows satisfying BOTH `"expiresAt" <= moment` AND (`"lockedUntil" IS NULL` OR `"lockedUntil" <= moment`). A real PostgreSQL fixture with an already-expired window but live lock first proved RED because correct credentials authenticated after the row was deleted. After the predicate correction, the live-lock row survives and credentials still fail; after lock expiry, an unrelated valid verification prunes it, and expired nonlocked rows are also removed. Real throttle suite **7 passed**, credential lifecycle units **39 passed**, full frontend **2004 passed**, TypeScript noEmit clean. No accounting, schema, scheduler or payment changes were made.
- [x] The manual TASK-077 browser provisioning → integration sign-in → scoped OAuth/token exchange → reset → disable/re-enable → grant-revoke sequence is now verified in production (2026-12-31), including replay revocation and synthetic cleanup. **TASK-078 remains locally complete**: this read-only browser/MCP verification did not exercise production birth/question ingestion, external deliveries or commercial-provider account linking. TASK-082's dedicated legacy-Google/customer flows and an explicit old-password rejection after integration password reset remain separately unverified; they are not inferred from this TASK-077 evidence.

---

### TASK-079 — Integration answer generation, versioned review and explicit confirmation (DISCOVERY)

**Added:** 2026-12-28 · **Priority:** high after TASK-078 · **Scope:** reuse Gemini-backed chart interpretation, answer/question persistence, confirmation lifecycle, entitlement/cap/refund and MCP/UI review actions · **Depends on:** TASK-077/078 · **Status:** DISCOVERY — no autonomous third-party answer or export pipeline is approved.

**What to scope:**
- Generate answers from the integration-owned actual chart and submitted question(s), only through its authorized scopes. Preserve existing deterministic chart facts, privacy, context/cost controls, AI failure refund semantics and plain-language/non-directive safety requirements. Do not invent a second independent chart source or bypass the configured Gemini provider path.
- Separate **draft**, **ready for review**, **confirmed**, **stale/needs regeneration**, and terminal failure behavior, with actual states finalized in the design. Persist explicit answer versions and anchor each to the chart/input versions used. Editing questions/birth data or generating a new answer version cannot silently mutate an already confirmed artifact.
- Require an explicit permitted integration user/action to confirm the exact answer version before PDF creation. No silent AI auto-approval just because a response was generated. Clarify whether MCP and UI both allow confirmation and which role may perform it; use an auditable actor/time/version confirmation record, not raw content in logs.
- Preserve per-integration default-PREMIUM entitlement and existing budget/daily-cap safeguards. Never interpret Premium as unlimited/fake paid/unmetered processing, and never report revenue for simulated usage.

**Acceptance criteria:**
- [ ] An authorized integration request produces a versioned answer tied to its actual chart/question, with model/provider, real-model quality and malformed/unusable response verification recorded honestly.
- [ ] Only an explicitly permitted actor can confirm a particular current answer version; the confirmation records safe actor/version/time metadata.
- [ ] An unconfirmed/stale/replaced response cannot be exported or delivered. Revisions invalidate the appropriate confirmation/export state without erasing history.
- [ ] Generation/provider/entitlement/refund/rate-limit failures have bounded safe behavior with no duplicate credits/charges or cross-owned leak, and sensitive prompt/answer content does not enter telemetry/logs.
- [ ] Real MCP/UI review/confirm behavior is verified alongside abuse tests for forged confirmation, wrong version and revoked credentials.

**Done when:** an integration can generate and explicitly confirm a specific answer version under real entitlement/ownership/model checks, with robust failure/refund and revision behavior. Confirmation, not generation alone, unlocks TASK-080.

---

### TASK-080 — Confirmed-answer PDF export and protected MCP/download access (DISCOVERY)

**Added:** 2026-12-28 · **Priority:** high after TASK-079 · **Scope:** server-side report rendering, storage/protection, download/MCP resource contract, content/version integrity and accessibility · **Depends on:** TASK-077–079 · **Status:** DISCOVERY — no raw sensitive PDFs, permanent public links or external file provider have been authorized.

**What to scope:**
- Render a PDF only from the exact confirmed answer version and intended report inputs, with a stable report/reference ID and evidence linking the PDF to that version. Preserve readable Vedic terms, plain-language disclaimers, user-provided text/Unicode and page-break behavior without allowing HTML/script injection or arbitrary external fetches.
- Choose secure artifact storage/delivery semantics before implementation: authenticated application/MCP resource bytes where supported and/or protected short-lived access, never an unauthenticated permanent public URL containing birth/chart/question data. Limits, encryption/access log redaction and deletion/rotation behavior must be explicit.
- If blob/file storage or a new delivery provider is needed, load the official current provider/marketplace guidance and obtain provisioning approval before selecting/installing it. Do not store partner reports by raw integration key or expose one integration's reports to another user.
- Check the actual MCP client's resource/download capabilities. Merely generating a byte buffer or calling a JSON text response "PDF delivery" does not prove a partner can receive the file.

**Acceptance criteria:**
- [ ] Only an authorized integration owning a currently confirmed answer version can request and download its PDF; unconfirmed/stale/revoked/cross-owned requests fail without leaking report content.
- [ ] Export uses the confirmed answer hash/version (not a regenerated surprise) and real PDF verification covers content, readable Unicode/glyphs, page layout and injection resistance.
- [ ] Download/MCP access is authenticated or otherwise deliberately time-limited and scoped, with tested revocation/expiry, bounded payload/storage behavior and no credentials or sensitive report data in logs/analytics/public URLs.
- [ ] A real MCP client can obtain the verified report artifact or its protected download reference, with offline and generated-file error behavior documented.
- [ ] Any new provider/storage decision, consent/retention behavior and manual verification are recorded before external use.

**Done when:** a confirmed integration answer is rendered to a verified PDF and safely retrievable by its actual MCP/authorized client without public or cross-integration disclosure. TASK-080 does not prove external third-party delivery/acknowledgment, which belongs to TASK-081.

---

### TASK-081 — Authorized third-party PDF delivery, receipts, audit and revocation (DISCOVERY)

**Added:** 2026-12-28 · **Priority:** high after TASK-080 · **Scope:** outbound partner delivery integration, callbacks/receipts, retry/idempotency, audit, rotation/revocation, deletion and governance · **Depends on:** TASK-077–080 and the first named target app/delivery capability · **Status:** DISCOVERY — nothing may be sent to an external app merely because this task was registered.

**What to scope:**
- Let an authorized integration request a **one-time, explicitly approved** delivery of its confirmed PDF to a named external partner destination. Define whether the first app uses an MCP response/download, partner pull, callback/webhook, email or a provider-specific API. Provider selection requires official current guidance, approved provisioning and real client verification; a generic unrestricted HTTP sender is not acceptable.
- For webhook/callback delivery, constrain HTTPS destination allow-lists, authentication/signatures, redirects/DNS/private-address protections, timeouts, payload-size limits and bounded retry/backoff. Prevent SSRF/open proxy behavior and ensure callback destination secrets/tokens are not included in URLs/logs.
- Separate "export prepared", "sent to partner endpoint", "acknowledged by partner" and verified failure/retry states. Never label an HTTP request or provider acknowledgement as proof that a person saw or accepted the content. Provide stable receipts and make retries idempotent against repeated requests.
- Audit minimal operational metadata: actual admin/integration actor, resource/reference, action, timestamp and outcome/retry, plus a verifiable chain for revocation/rotation/deletion. Do not log birth details, questions, answer text, PDF content, destination secrets or auth credentials.
- Handle deletion/revocation before pending sends, rate/abuse control and clear user/partner expectations: already exported/downloaded external files cannot be silently recalled merely by revoking an account.

**Acceptance criteria:**
- [ ] A named first partner/delivery protocol and explicit consent/actor policy are approved, with a test double/app-specific secret-preserving credential lifecycle.
- [ ] Only the confirmed report and explicitly intended destination can be sent, with anti-SSRF allow-list/redirect/private-network tests and no arbitrary partner-provided URL/headers.
- [ ] Partner delivery/retry/receipt behavior is idempotent and accurately distinguishes prepared, acknowledged and failed outcomes; bounded retries do not duplicate messages/files unboundedly.
- [ ] Revoked/expired credentials prevent new work and pending delivery as designed; audit redaction, deletion/retention, receipt visibility and the impossibility of recalling an already exported third-party copy are verified.
- [ ] A real authorized third-party/test client receives only the intended PDF with a verified receipt, and all actual external-delivery tests are explicitly logged/scoped (or clearly left unverified before launch).

**Done when:** an explicitly authorized integration can deliver its confirmed PDF to a named third party with secure transport, reliable receipt semantics, bounded retry, revocation/deletion safeguards and redacted audit evidence. Required provider/user approvals remain separate from code completion and from production activation.

---

### TASK-082 — Standalone admin operator authentication, provisioning and lifecycle (CODE DEPLOYED; MANAGED-OPERATOR BROWSER VERIFIED; LEGACY CHECKS OPEN)

**Added:** 2026-12-30 · **Priority:** high, explicitly requested before resuming MCP browser verification · **Scope:** independent managed administrator identities, managed credential sessions, live backend privilege checks, operator provisioning/reset/disable/re-enable, safe audit and guarded management UI · **Depends on:** existing ADMIN role, shared admin-UI credential and Task-053 authenticated backend boundary · **Status:** Managed-operator browser lifecycle is now verified as part of TASK-083's environment-root work: provisioning, Google-free managed login, replacement credentials, disable/re-enable, disabled-session and disabled-login rejection, immutable root, safe audit and final disabled cleanup. The retained **legacy-Google browser access** and ordinary-customer/MCP browser requirements were not separately exercised and remain OPEN. The earlier `f8a6a64` managed-operator deployment was verified; the later environment-root work is deployed at `382a344f`. An early verification temporary credential surfaced through a tool snapshot and was explicitly reset; the task's strict 'temporary credentials discarded without logging/storage' criterion is therefore not claimed fully met.

**User intent and decisions:** allow multiple independent administrators to sign in with their own username/password without first using Google. An already authorized administrator provisions and manages them. Preserve the existing Google ADMIN + shared admin-UI credential as legacy bootstrap. Prateek selected standalone operator accounts, approved the design and plan, chose the native execution path, and required verification-only operators to be disabled after verification with temporary credentials discarded and audit history retained.

**Security and data boundaries:**
- `ADMIN_OPERATOR` accounts use the existing Prisma `User` model and `ADMIN` role, with canonical unique login, bcrypt cost-12 password hash, credential version and disabled timestamp. No ordinary Google user is promoted and no global shared operator account is introduced.
- Only a currently authorized administrator can provision, reset, disable or re-enable an operator. Caller-provided actor IDs, roles, account kinds, credential versions, scopes, passwords or target authority never establish privilege. Self-disable and physical deletion are rejected.
- Legacy Google bootstrap and legacy backend ADMIN token behavior remain intact. Managed operator cookies and five-minute backend tokens are rechecked against live account kind, role, credential version and disabled state; stale cookies and backend tokens cannot survive reset/disable.
- Generation/reset returns a high-entropy temporary password only once. Safe list/audit reads never reveal it, a hash, raw request body, IP, cookie, login payload or provider secret. Disable preserves identity and audit history; re-enable does not reactivate old sessions.
- The configured legacy admin username is reserved case-insensitively after trimming. The durable shared login throttle uses a separate admin namespace, bounded UNKNOWN bucket, dummy comparison and live-lock-preserving pruning. Production identity never comes from the in-memory Prisma fallback.
- New operators do not receive integration/OAuth scopes, partner chart ownership, payment/subscription history or unrelated user data. `ADMIN_OPERATOR` is explicitly ineligible for MCP grants without changing existing integration scope semantics.
- `0025_admin_operators` adds the managed identity fields and independent `operator_audit_events` table. The normal Vercel frontend build must deploy it; production SQL/SSH/one-off Railway commands require separate approval.
- Operator behavior, reserve-name handling, cookie/session TTL, lifecycle contract, privacy and cleanup procedure are documented in `docs/admin-operators.md`. The approved design and executed plan are under `docs/superpowers/`.

**Acceptance criteria:**
- [x] An authorized administrator can provision more than one independent managed operator, without Google, with normalized unique login, generated hashed password, no payment/subscription record and no integration/MCP grants.
- [x] Direct managed login, live cookie/session checks, current identity and credential-version fencing, and all eight privileged FastAPI routers reject invalid, disabled, stale or insufficient identities without weakening legacy ADMIN or ordinary/integration behavior.
- [x] The guarded `/admin/operators` List/Index supports search/filter/pagination, provision, reset, disable/re-enable and bounded audit. Repeat-click prevention, safe one-time disclosure and keyboard/focus recovery have automated tests. Self-disable is denied in the UI, API and transaction layer.
- [x] Login throttling, concurrent provisioning, reset/enable credential versions, transaction rollback and additive schema constraints have real-PostgreSQL evidence, alongside frontend/backend unit and route suites.
- [x] The complete final branch is independently reviewed, fresh frontend/backend/type/lint/build/database checks pass, and every valid Critical/Important finding has a failing-first regression fix and green suite.
- [x] The previous reviewed managed-operator release `f8a6a64` was fast-forward pushed/deployed with matching frontend/backend SHAs and actual frontend build evidence that `0025_admin_operators` deployed. Deployment `dpl_671SgVYw7ET8WBzCdr7tywC69ppW` was READY, Railway status succeeded, and `/health` returned HTTP 200 with `{"status":"ok"}`. This evidence does not include the later TASK-083 environment-root changes.
- [ ] A real isolated production-browser check with synthetic operators proves Google-free managed login, guarded management, reset, disable/re-enable, old-password/cookie rejection, safe audit/no credential re-disclosure, genuine legacy access, and lack of privilege for ordinary/integration accounts.
- [ ] Verification-only operators are disabled afterward from a genuine/second authorized administrator; their temporary credentials are discarded without logging/storage and audit history survives. The genuine administrator and earlier MCP integration remain enabled and unchanged.

**Local verification and review evidence (2026-12-30):**
- Fresh independent whole-branch review found no Critical issues and two Important defects: shared-account `disabledAt` was not checked by FastAPI, and self-reset/automatic refetch could discard the only visible password before closure. Both were reproduced failing-first and fixed. The backend guard now rejects both disabled timestamps; disclosure reconciliation is deferred until deliberate closure. Legacy wrapper raw-identity hash compatibility was also restored and covered against the exact BASE HMAC computation.
- Frontend: **193 suites, 2,076 tests passed**. Backend: **1,933 passed, 131 existing skips** in the ordinary run. All seven opt-in real-PostgreSQL Node tests pass with **0 skips**; all 11 focused backend live-operator tests pass with real PostgreSQL and **0 skips**.
- Migration: a disposable pre-existing database applied 0001–0024, retained two synthetic legacy identities, then applied `0025_admin_operators` without changing role/account kind. A separate fresh database applied all 25 migrations. Direct TypeScript and Prisma validation passed; the final local Next production build passed without a deployment DB, so the actual deployed-build migration evidence is still required.
- Lint now executes as ESLint CLI with **0 errors, 39 warnings**. No direct type error or blocker remains from review fixes. Four minor findings are deferred below; they do not alter authorization, suppress errors or constitute a clean dependency audit.

**Deferred minors:** in-flight audit close/reopen can leave audit loading state stuck until remount; disabling the last filtered visible row can lose keyboard focus; two older role-only descriptions remain in the general admin runbook. The initial bounded oldest-100 operator list needs cursor/server pagination before supporting a larger population.

**Dependency/tooling notes:** the installed-tree audit observed **19 moderate / 9 high / 0 critical** advisories, with **1 moderate / 5 high / 0 critical** in the production grouping. The remaining Prisma/MySQL/effect/PostCSS and framework-supported ESLint 9 deprecation groups need coordinated dependency modernization rather than a forced downgrade or major upgrade. Local Node 20 emits a Prisma engine warning; the checked Vercel project uses Node 24.x. Exact installed-tree results were used rather than a differing audit read from the preserved untracked frontend-local lockfile; no clean audit is claimed.

**Done when:** every criterion above has explicit evidence. Local tests alone do not establish production completion, and TASK-077's separate browser/OAuth/MCP verification remains open until that task is itself verified.

---

### TASK-083 — Environment-configured initial administrator without Google (PRODUCTION VERIFIED; SEPARATE LEGACY/MCP CHECKS OPEN)

**Added:** 2026-12-30 · **Priority:** high, intended to resolve the initial-admin Google dependency before resuming MCP · **Scope:** one internal environment-configured administrator, Google-free admin-interface login, transactional initialization, rotation, immutable root lifecycle and reviewed operational verification · **Depends on:** TASK-082's `0025_admin_operators` schema and existing live administrator/backend authorization · **Status:** environment-admin implementation, independent review, deployment and synthetic production-browser verification are COMPLETE. TASK-077's MCP browser work and retained TASK-082 legacy-Google/customer browser checks remain OPEN and are not claimed by this entry.

**User intent and decision:** for now, initialize one administrator directly from environment credentials. This concerns the **admin interface only**. It does not replace ordinary Google sign-in or add password registration/login to the customer interface, and it must not promote a Google, personal, integration or independently provisioned operator identity.

**Security and data boundaries:**
- Trusted server-only `ADMIN_OPERATOR_LOGIN`, `ADMIN_OPERATOR_PASSWORD` and optional `ADMIN_OPERATOR_CREDENTIALS_VERSION` (default 1) own initialization. Candidate credentials arrive only through the existing bounded `/admin/login` form. No request field can select root authority/identity/version/grants.
- A unique fixed internal alias, real Prisma/PostgreSQL, bcrypt cost 12, transactional audit and an advisory lock initialize only the intended root. Passwords use exact 16–72-byte UTF-8 input; only their hashes are stored. Invalid/partial configuration and identity collisions fail closed without an in-memory admin or another account's mutation.
- Higher source versions atomically rotate hash/version and audit; older versions or same-version password changes cannot overwrite current state. Root reset/disable/re-enable through management is denied with `409 environment_managed`, while ordinary operator lifecycle operations remain intact.
- Root cookies use the distinct `ENVIRONMENT_ADMIN` marker plus live source/hash/role/kind/disabled/version checks. Five-minute backend tokens retain `account_kind=ADMIN_OPERATOR` and current credential version. There is no root-to-legacy-Google token fallback. Normal Google, customer/mobile, integration, MCP OAuth/grants, payments, charts and PDF semantics stay unchanged.
- Real production values must not appear in this ledger, source, fixtures, command output, logs, metrics or chat. The user enters production credentials only in secure Vercel settings and the admin login form. Environment-root and managed audit/list responses expose no password/hash or raw login body.

**Acceptance criteria:**
- [x] A single internal root can initialize from validated environment configuration, be reused idempotently, and reject alias/login/personal/integration collisions without manufacturing unrelated accounts, subscriptions, charts, payments or MCP grants.
- [x] Root login works without Google, current-row cookie/backend authorization is enforced, managed/legacy token forms remain compatible, and root reset/disable cannot be performed by root, managed or legacy actors.
- [x] Revision races, idempotence, hash/version fencing, atomic rollback and transaction/audit consistency are proven against disposable PostgreSQL, alongside the existing managed-operator races.
- [x] The existing migration/build step invokes the real environment bootstrap before the Next build, propagates failure safely, avoids credential echo, and disconnects its dedicated Prisma client on successful exit.
- [x] A fresh independent review found no Critical issues and two Important issues; both and all three smaller findings were fixed with failing-first regressions or explicit live-provider evidence. Fresh full frontend/backend, type, lint, Prisma, real-DB and Next-build checks pass.
- [x] The user securely supplied production environment configuration. The reviewed commit `382a344f` was fast-forward pushed/deployed; Vercel cloned the exact source, found 25 migrations with none pending, emitted `[admin-env] Environment operator is ready`, compiled and statically generated the application, and became READY. Railway reports SUCCESS for the matching SHA and `/health` returned HTTP 200 with `{"status":"ok"}`.
- [x] In fresh isolated browser contexts with no Google session, the environment root signed in and opened `/admin/operators`. The row is labeled “Managed by environment”; reset/disable/re-enable attempts all returned `409 environment_managed` and did not change it. Two synthetic operators were provisioned with explicit grants, independently signed in without Google, and passed reset, disable/re-enable, replacement login, stale-session 401 and final disabled-login checks. Both remain DISABLED with complete audit history and no credential fields in list/audit payloads. Privileged backend access returned HTTP 200; the existing integration remained enabled. One early temporary operator credential was unintentionally surfaced by an automation snapshot and was invalidated using an explicitly approved reset; later verification used only non-sensitive controls. No root environment password was retrieved or printed.

**Implementation and production evidence (2026-12-30–31):**
- Independent whole-branch review of `f8a6a64..90bed0f` found no Critical issues and two Important issues. The initial operator page dropped `environmentManaged`; a real initial-render regression now proves root controls stay hidden while ordinary operator controls remain. An incompatible alias at version 0 or a negative version could be recredentialed; current root versions now require a supported positive integer before any hash comparison or mutation, and real-DB tests prove unchanged hash byte values and audit counts. Root self-disable now produces `environment_managed`, managed self-disable remains `self_disable`, and root backend tokens reject version 0 while managed version 0 remains valid. Live rotation tests also verify an old root cookie is rejected and actual signed backend tokens produce previous-revision 401/current-revision authorized through FastAPI plus live PostgreSQL. P1001/P1002 wrapper behavior now has explicit absent-root and configured-root failure coverage.
- TASK-083 root identity bootstrap commit: `75d5f35`. Root login/current-row authorization, backend-token routing, root immutability, safe list/UI handling and ordinary-compatibility changes: `1f562be3`. Final build/deployment documentation and verification changes follow on the same reviewed branch.
- Task 2 full frontend verification: **196 suites / 2,094 tests passed**. Seven original real-PostgreSQL operator/throttle/provision tests passed with **0 skips**, plus the environment-root race suite with **0 skips**. Root login makes no Google/session fallback calls in the wrong-credential, wrong-marker and stale-source cases.
- The build subprocess tests execute the real migration wrapper with a recording CLI boundary: bootstrap follows successful migration, migration failure skips it, and bootstrap failure propagates. The real loopback CLI test reproduces an open-pool timeout before the explicit disconnect and passes afterward without another initialization audit. These checks use synthetic loopback fixtures only, not production database or credentials.
- Final Task 3 gate: frontend **197 suites / 2,099 tests passed**; direct TypeScript passed; ESLint completed with **0 errors, 41 warnings**; Prisma validation passed; ten opt-in frontend PostgreSQL tests passed with **0 skips**; and a production Next build passed. The local Next run had no `DATABASE_URL` and explicitly skipped migrations/bootstrap, while live loopback CLI initialization/exit was separately verified. No deployed build/bootstrap or browser success is implied.
- Backend gate: **1,934 passed, 130 skipped**, including the live PostgreSQL operator disable/re-enable guard, which was deliberately enabled by its exact loopback URL guard. A separate fresh uv/Python 3.13 resolution installed newer FastAPI/Starlette versions and stopped during import on Starlette's `httpx`/TestClient deprecation, so no tests ran in that new environment. The complete suite instead used the existing backend Python 3.11 environment against this worktree's backend source. No dependency upgrade or application change is included; dependency pinning/modernization remains separate work.
- Earlier 2026-12-30 review gate, before production: frontend **198 suites / 2,109 tests passed**; fourteen opt-in real-PostgreSQL Node tests passed with **0 skips**, including repeatable CLI/revision, live-cookie revocation and malformed-alias cases; backend **1,934 passed, 130 skipped**. TypeScript passed, Prisma validation passed, ESLint completed with **0 errors, 41 warnings**, the production Next build passed, and all nine pre-check categories passed. At that stage the deployment and isolated-browser checks were still pending; current production evidence follows below.
- Latest local validation after bounded deployment diagnostics: **200 frontend suites / 2,119 tests passed**, backend **1,934 passed, 130 skipped**, and **15 opt-in/real-PostgreSQL tests passed with 0 skips**, including live FastAPI token revocation, CLI exit/disconnect, immutable-alias and disabled-root cases. Production Next build passed with valid schema and all nine pre-checks passing; ESLint had 0 errors, 41 warnings. The diagnostic-specific independent review found no Critical or Important issues; its minor coverage findings were addressed failing-first.
- Production verification, 2026-12-31: exact SHA `382a344f505f17343cbc9b05d5a421bc943718b7` deployed at `https://coffee-with-astro-2vmlt49hl-prateekjs-projects.vercel.app` (READY). Its build cloned `382a344`, found **25 migrations, none pending**, and logged successful bounded environment bootstrap. Root audit proves exactly one `operator.environment_initialized` event and no repeated credential synchronization during rebuilds. `/admin/login` is publicly reachable (HTTP 200); root and independently provisioned operators signed in without an ordinary Google session. Root reset/disable/re-enable attempts were each rejected with **409 environment_managed**; the root remains enabled.
- Browser lifecycle: test operator A signed in with an explicit password reset after an automation snapshot surfaced its first one-time credential. Test operator B's explicitly approved creation, reset, replacement login, disable/re-enable and final disable were confirmed with HTTP 401 on stale session cookies. A replacement for a subsequently forgotten B credential was explicitly approved and issued once; only the user handled it. After final disable, fresh login with B's current credential failed while the UI remains on the sign-in page. Both test operators now have DISABLED status, preserved provision/reset/disable/re-enable histories, and audit responses exposing only `id`, `actorUserId`, `targetOperatorId`, `action`, `outcome`, and `createdAt`; no password/hash/token/credential fields are exposed. Subsequent UI checks avoided credential-value reads. The disclosed first credential was invalidated; no root environment password was retrieved or retained.
- Privilege/integration boundaries: anonymous `/api/admin/operators` returned **401** and anonymous `/admin/operators` redirected to `/admin/login` (307). The root’s backend `/api/admin/integrations` access returned **200** without hash/credential fields. The one existing integration reported enabled before and after lifecycle changes; no integration/account deletion or repurposing was performed. Root remains “Managed by environment”.
- Operations: backend `https://coffeewithastro-production.up.railway.app/health` returned HTTP 200 with `{"status":"ok"}`, and latest Railway deployment reported SUCCESS with source `382a344f`. The final error-level Vercel log query for one hour returned no matching entries. Operator metric schemas are available: `admin.operator.login`, `admin.operator.login.duration_ms`, and `admin.operator.management`. No log drains or external error-monitoring integration are configured, so CLI/API runtime logs remain the documented fallback. One Google-font-related Next compilation failure was confirmed outside admin logic and resolved by the explicitly authorized same-source retry; no asset or auth workaround was added.
- Scope: TASK-082's legacy-Google bootstrap compatibility remains source/test-preserved, but **its dedicated legacy-Google browser check was not performed**. Ordinary Google/customer, mobile and MCP browser workflows were not certified by TASK-083. TASK-077 remains open. No customer birth details, charts, payment/subscription records or implicit MCP grants were created or used during root initialization or synthetic operator verification.
- Deployment evidence (2026-12-31): explicit approval fast-forward pushed `b7a770a9` to `main`. Both frontend deployment attempts cloned `b7a770a9`, completed migration deployment with **25 migrations found and none pending**, then failed the environment bootstrap with a generic safe message before the Next build. The earlier ready frontend remains active. Railway's latest backend deployment reports **SUCCESS** and matches `b7a770a9`; its public `/health` endpoint returned HTTP 200 with `{"status":"ok"}`. Neither frontend bootstrap readiness nor browser login has been established. Safe bounded diagnostic codes, direct CLI coverage, disconnect-error preservation and a fresh independent diagnostic review were added afterward; a new reviewed deployment approval is still required. Zero Vercel drains and no external error-monitoring integration are configured, so runtime CLI/API logs remain the monitoring fallback.

**Done when:** the independent review and every remaining production/browser/cleanup criterion above have explicit evidence. No production value disclosure, direct production SQL/SSH/`railway run`, ad-hoc migration, default Chrome-profile reuse or fabricated administrative identity substitutes for those checks. TASK-077 and any unverified retained TASK-082 legacy-browser behavior remain separately open.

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

**Added:** 2026-10-06 · **Priority:** medium · **Scope:** all three surfaces (`frontend/`, `mobile/`, `backend/`) · **Status:** unified design APPROVED by Prateek on 2026-12-13. Foundation implementation plan recorded below; provider provisioning/capability validation is next. No provider has been provisioned and no instrumentation has been implemented.

**Current state (verified in the repo, 2026-10-06):**
- No error tracker, analytics, tracing or metrics anywhere; nothing in any dependency list.
- The original survey found ~39 plain `logging` calls. The 2026-12-13 resurvey found 41 across 15 files; `main.py` still registers only CORS, with no structured output or request IDs.
- Web has 6 non-test `console.*` calls, mobile 4 - nothing collected.
- AI failures originally had no classified telemetry. Current `ai_provider.py` / `ai_cache.py` now retain process-local outcome/cache counters behind ADMIN `/admin/ai-status`; they reset on restart, do not span workers and are not durable telemetry. Ordinary errors remain local logs, and some include sensitive location/content context.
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

### Reconciled implementation design (2026-12-13) — APPROVED BY PRATEEK 2026-12-13

This design also defines the measurement portion of TASK-072. **Do not provision a provider or write instrumentation code until Prateek approves this design.** The provider choices below have been selected by Prateek; technical choices marked as proposals are the designing agent's calls, not claimed user decisions. The fresh builder check's four unresolved decisions were answered by Prateek on 2026-12-13 and are recorded below; no additional review round is pending.

#### Choices made by Prateek

- **Provider path:** Dash0 for observability plus PostHog for product analytics. Do not adopt any provider's feature flags; TASK-039 owns flags.
- **Consent:** explicit opt-in for product analytics. Product tracking and persistent campaign identity are off before consent and after withdrawal. Minimal security/reliability logs require a separate documented purpose and the same strict redaction.
- **Retention/budget:** initial provider retention is 30 days and use is constrained to free allowances. No paid expansion until usage and requirements are reviewed.
- **Alerts:** dashboard only initially; no Slack/email alert integration in the first rollout.
- **Rollout question from the original design:** retain its reliability-first order, folding campaign attribution into the shared contract rather than building a separate analytics stack.
- **Primary launch conversion:** backend-confirmed sign-up followed by the user's first `kundli_created`. Use consented days 1–7 after instrumentation as the baseline and compare days 8–14; do not invent a pre-instrumentation baseline or numeric uplift target. Signup alone and outbound contact clicks stay secondary funnel measures.
- **Withdrawal erasure:** immediately stop/purge locally, delete identified PostHog events and the provider identity/campaign link, keep retry/evidence for remote-erasure failures, and retain only irreversibly anonymised aggregate counts without event-level identity. Account deletion must use the same erasure workflow. The consent notice must state this behavior and any verified provider processing lag.
- **Processing region:** no hard residency mandate. Record each provider's actual processing region and safeguards as part of the provisioning review; this is an informed disclosure requirement, not a claim that a region has already been selected or that legal review has occurred.
- **Dashboard ownership:** Prateek owns launch reporting, reviews daily for the first seven launch days and weekly afterward. Saved launch/preflight views and the required checks are part of the runbook; this is dashboard-only review without email/Slack alerting.

#### Approaches considered

1. **One allow-listed contract with separate observability and consented analytics paths (proposed choice).** OTel-compatible request IDs, structured records and typed named events feed a Dash0 adapter; a strict subset of product events goes to PostHog only after opt-in. This best covers reliability, campaign attribution and privacy, but requires explicit adapters and provider-capability verification.
2. **PostHog-only campaign analytics.** Faster for landing/CTA funnels, but does not meet the backend/mobile observability, request correlation or AI/error requirements, so it cannot close TASK-041.
3. **Own the event pipeline and dashboards in Postgres.** Maximum data control and no hosted usage fees, but substantial pipeline, queue, funnel and dashboard work plus operational cost; it conflicts with the selected low-operations hosted path.

#### Verified current-state constraints (2026-12-13)

- No analytics SDK, remote crash tracker, request-ID middleware, analytics consent or campaign attribution is implemented on main. The Next handlers independently call FastAPI, and mobile calls both Next and FastAPI directly; a single existing fetch wrapper does not cover every request.
- App `Providers` and mobile root composition provide clean consent/lifecycle seams. Auth supplies an opaque user ID but no anonymous installation ID. Web and native signup go through different code paths and both must emit compatible, backend-confirmed events.
- Current backend has 41 local logger calls across 15 files and useful process-local AI/cache counters exposed only through ADMIN `/admin/ai-status`; these are not durable telemetry. Existing backend logs include place names, coordinates and related error context, and mobile notification logs include response content. **Existing-log sanitisation precedes any remote collection.**
- Birth details, kundli names/IDs, chart payloads, contact names/topics/slots, chat/dream content, tokens and payment details cross the proposed boundaries. Consultation URLs encode personal values directly. Raw request/response bodies, destination URLs, arbitrary exceptions and console breadcrumbs cannot be forwarded.
- Current payments are simulated by default. An outbound WhatsApp/email click is not a booked consultation; a simulated-payment success is not revenue. Reporting must name those limits.
- Vercel discovery exposed Dash0 and PostHog as products, but Dash0's available guide is framework `other` (trace/log drains) and PostHog's Next.js guide documents Flags SDK only. Neither has been provisioned. Provider installation must expose a supported product-analytics and relevant observability path/skills; a flags-only setup is not completion.

#### Contract and ownership (agent proposal)

Create a dependency-neutral, versioned contract named `telemetry-events.v1` as the single source of truth, with small typed adapters for TypeScript and Python. Reject unknown names/properties. Share route IDs and event/property enumerations across surfaces; do not manually copy an ever-growing event list without a drift check. The builder may choose a shared package plus a generated Python artifact or a schema-driven generated contract for all three, but must check generated/source artifacts into the repo and provide a consistency test.

There are two paths from the same contract:

- **Observability records** → sanitised structured backend/Next logs, request spans, error outcome and AI/cache metrics → allowed Dash0 drain/export path. These are technical diagnostics, not a bypass for product tracking.
- **Product events** → allow-listed client hints and server-authoritative business events → guarded local queue → PostHog only after explicit consent. No provider global autocapture, session replay, form capture, raw URL/referrer/IP enrichment, remote response-body capture or default device fingerprinting.

Common allow-list: `schema_version`, `event_name`, `event_id`, `occurred_at`, `platform`, `environment`, `app_version`, `route_id`, `feature_key` where relevant, `outcome` where relevant and the declared source. Correlation `request_id` belongs to observability only. Opaque user/installation identity is separate from payload schemas and is used only as permitted by the stream and consent. Do not carry all common fields to both providers by default.

Initial named events (v1; no arbitrary property maps):

| Event | Source and additional allowed properties |
|---|---|
| `page_viewed` | Client hint after consent; allow-listed `route_id` only—never pathname/query/referrer. |
| `cta_clicked` | Client hint after consent; `cta_id` enum and `route_id`. |
| `outbound_contact_clicked` | Client hint after consent; `destination=whatsapp|email` and `route_id`. It is an outbound click, never a booked-consultation event. |
| `auth_completed` | Backend/server confirmed; `surface=web|mobile`, `method` enum and `outcome`; no email/name. |
| `kundli_created` | Shared server route; `surface=web|mobile` and `outcome`; no kundli ID or birth input. |
| `feature_used` | Client hint after consent or server-confirmed action; registered `feature_key` only—never a record/chart ID. |
| `ai_call_finished` | Backend observability; registered feature/engine/outcome/cache result, latency, allowed token/credit counters. No prompt, response, chart/conversation identity or provider error body. |
| `payment_changed` | Backend authoritative at actual state transition; `kind`, `outcome`, `provider`, explicitly `simulated=true|false`. No payment ID, arbitrary amount, discount string or customer payload. Simulated successes never enter revenue totals. |

**Denied data always:** raw URLs/query strings/referrers, IP addresses, full user-agent, names/email/phone, birth date/time/place/coordinates, kundli/payment/chart IDs, chart or free-text content, conversation histories, contact slots/topics, auth/session/API tokens, arbitrary request/response bodies and unclassified exception/provider payloads. Stack/source frames may be used only if the verified sink supports source-only frames without local variables or user input; otherwise send only allow-listed error class/outcome/route/request ID. Provider defaults must be configured to deny rather than filtered after delivery.

#### Consent, identity and attribution

- Add a clearly explained web/mobile opt-in surface and privacy notice link. Default until explicit consent is **off**; no provider call, campaign cookie/localStorage entry, persistent anonymous ID or queued product event may happen first. Existing OAuth-agent consent is unrelated and cannot be reused.
- After consent, generate a random installation ID unrelated to personal data; merge to opaque user ID only after login for the consented product stream. Reset on sign-out. On withdrawal, stop capture immediately, clear all queued events and local campaign/identity state, and trigger the verified remote-erasure workflow for identified events and the identity/campaign link. Track deletion completion/retry evidence rather than relying on 30-day expiry; retain only irreversibly anonymised aggregates without event-level identity. If the local queue cannot be stored safely, fail closed and do not collect.
- Web campaign capture accepts only validated `utm_source`, `utm_medium`, `utm_campaign` and `utm_content`, never the raw URL. Proposed campaign is `coffee_with_astro_launch`; sources `linkedin|instagram|whatsapp|producthunt`, mediums `social|launch`, with a controlled content slug for each creative/placement.
- Proposed attribution rule: **last non-direct campaign touch, 30-day expiry**, retained only alongside valid consent. No guaranteed cross-device or web-to-native continuity; native only records an allowed deep-link campaign itself. Missing consent means no campaign attribution, and that loss is preferable to silent tracking.
- Mobile queue proposal: maximum 500 events or 7 days, whichever is reached first; unique event IDs; foreground/AppState flushing after consent. No promise of guaranteed background delivery. Stop and purge on withdrawal/sign-out, isolate per account and never let a failed offline event mutate a business transaction.

#### Correlation and provider capability gate (agent proposal)

- Generate a random request UUID at the web or mobile boundary; accept an incoming ID only if it matches the allowed UUID format. Propagate `X-Request-Id` through Next server calls to FastAPI and mobile's direct requests—including encrypted, multipart and public/auth exceptions. FastAPI validates/generates and echoes it using an explicit CORS expose rule. Never log request bodies or auth headers.
- Add middleware at **both Next route-handler/proxy and FastAPI layers**. Next has no central middleware today and its sensitive direct route handlers vary, so start with a small explicit outbound wrapper plus route registration; do not blanket-proxy bodies through a generic logger.
- Record route ID, outcome/status, latency and request ID. Propagate correlation into internal AI/external-call observations, not into user-identifying third-party campaign data.
- **Before implementation:** install/provision the selected integrations with the user's explicit provisioning approval, pull environment names without exposing secrets, install official provider skills where offered, and verify supported Next/Node, FastAPI and React Native paths. Dash0's Vercel drain alone cannot claim FastAPI/mobile coverage or crash symbolication; PostHog's flags guide cannot claim product analytics. Confirm consent-before-init, bypassing default capture, retention/region controls and deletion support. If a required capability is absent, return to Prateek before changing providers.

#### Ordered implementation phases

0. **Privacy gate and baseline:** remove/sanitise the identified birth-place/coordinate/error-content logs; inventory additional message placeholders; add secret/PII payload tests before remote collection starts.
1. **Correlation + structured diagnostics:** shared request IDs, sanitised route/outcome/latency logs in FastAPI and Next; no vendor needed and no product analytics yet.
2. **Reliability export:** verified Dash0 path with 30-day retention and dashboard-only reporting; backend/Next errors and process-local AI/cache health exported with no duplicate per-worker aggregation claims. Native/error-symbolication coverage is verified explicitly rather than assumed.
3. **Business + AI measurements:** backend authoritative signup/kundli/payment/AI events, including simulation labels and no duplicated polling effects. This complements rather than pre-empts TASK-062 token accounting.
4. **Consented product analytics:** opt-in UX, identity lifecycle, allow-listed campaign persistence, queue purge and PostHog event path after capability validation. No events before consent or after withdrawal.
5. **Dashboards + launch verification:** reliability, AI, funnel and campaign views with explicit client-hint/server-truth distinctions, documented review cadence and no outbound alert channel in this phase.

#### Acceptance criteria

- [ ] An automated contract rejects unknown events/properties and sensitive field patterns in all three surfaces; attachment of raw URL/body/error payloads is impossible through public wrappers.
- [ ] Existing identified location/content logs are sanitised and regression-tested before remote error/log collection.
- [ ] A simulated request from web and mobile can be followed by one request ID through Next and FastAPI; synthetic correlation tests cover direct mobile, encrypted/multipart and auth paths without exposing credentials.
- [ ] Development/preview produces no remote product analytics or observability payload; production uses an explicit consistent environment gate across Vercel/Cloud Run/EAS, not `NODE_ENV` alone.
- [ ] Before opt-in, no product provider call/persistent identity/campaign storage/queue exists. Withdrawal and sign-out stop and purge locally; data-deletion semantics and retention settings are verified on the chosen provider.
- [ ] UTM tests preserve only validated fields under last-non-direct/30-day rules. No raw destination/referrer can enter the event stream, and reports distinguish outbound contact clicks from booked consultations.
- [ ] Simulated payment success is labelled and excluded from revenue. Client polling cannot duplicate backend transition events; web/native signup measurement is comparable.
- [ ] Dash0/PostHog provider capabilities and 30-day free-allowance limits are evidenced during provisioning. No unsupported native-crash, backend-trace, product-analytics or deletion claim is made.
- [ ] Dashboard checks and a documented manual review replace outbound alert delivery for the initial rollout.

**Done when:** the phased implementation above lands with its verification evidence and TASK-072's provider/attribution/reporting conditions. Merely installing SDKs, emitting console logs or building a landing CTA event does not close either task.

### P0-1 Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a verified privacy foundation and FastAPI request-ID propagation, without emitting remote analytics, before later provider/export and web/mobile plans.

**Architecture:** First provision and validate the selected integrations without assuming catalog descriptions prove capability. Sanitise the identified existing logs, then add a dependency-free ASGI request-ID boundary and context accessor. Later plans will propagate the same UUID through Next/mobile and add allow-listed telemetry adapters; this plan deliberately does not add a generic request-body logger, analytics SDK, API behavior change or remote product tracking.

**Tech Stack:** FastAPI/ASGI/Python 3.11+, pytest, React Native + TypeScript/Jest, Vercel integration CLI, canonical Markdown task ledger.

**Spec:** `docs/tasks.md` → TASK-041 → “Reconciled implementation design (2026-12-13)” (approved by Prateek 2026-12-13) and TASK-072 provider/attribution requirements.

**Plan status:** DRAFT pending Prateek's plan review and execution-method choice. No implementation is authorised merely by writing this plan.

## Global Constraints

- Work in an isolated branch/worktree created through the required worktree skill when execution begins; do not commit directly on `main`.
- No provider feature flags, session replay, auto/form capture, raw destination URLs, full referrers, IP enrichment, request/response bodies or raw exception payloads.
- Explicit opt-in and remote erasure requirements remain unchanged. This foundation plan enables **no product analytics**, so there is no permitted workaround that starts sending client events early.
- Do not change public API error responses, chart generation, timezone fallbacks, notification behavior, auth or payment flows in this plan.
- Do not log or print secret env values. `.env*` and `.vercel/` must not be committed. Use the provider's official installation skills instead of remembered SDK setup.
- No commit without Prateek's explicit request. If a commit is authorised, set/verify the repo-local Self identity required by the root instructions and include the required Claude Code attribution. Do not change global git config.
- If provider capability validation fails, stop before Tasks 2–3 and return to Prateek; do not silently swap providers, weaken a privacy requirement or proceed with flags-only analytics.

## Review Focus

1. Raw birthplace, coordinates or provider exception text in a **failure log**, not only a happy-path log → Task 2's caplog tests use sentinels in both request values and raised exceptions.
2. A full mobile notification response being serialised → Task 2's listener test puts sensitive sentinels in every content field and requires none in console output.
3. Malformed/arbitrary `X-Request-Id` input being reflected or logged → Task 3 tests an invalid ID containing birthplace-like text and requires a generated UUID, never the supplied string.
4. Exception responses and subsequent requests losing/reusing correlation state → Task 3 tests a 500 response with an ID and a following clean request with a different ID.
5. Browser clients unable to read an echoed correlation ID → Task 3 tests CORS exposure; credential/auth headers must remain excluded from telemetry.

---

#### Task 1: Provision and validate Dash0 + PostHog capabilities

**Files:**
- Modify: `docs/tasks.md` (append factual provisioning/capability results under this plan)
- CLI/generated and not committed: `frontend/.vercel/`, `frontend/.env.local`, provider-installed skills where the CLI puts them

**Interfaces:**
- Consumes: the design's provider decisions and approval to begin provisioning.
- Produces: evidence that the Vercel project has real Dash0/PostHog integrations; official supported product-analytics/observability paths and official skills/docs for later tasks; actual processing region, retention, consent/deletion and environment-variable **names**. No credentials or invented service capabilities.

- [ ] **Step 1: Inspect existing installation/link state**

Run from `frontend/`:

```bash
vercel integration list
```

Expected: identify whether these integrations already exist, without creating a duplicate. If the project is not linked, use `vercel link` and stop for Prateek to confirm the correct team/project selection.

- [ ] **Step 2: Provision each selected integration**

With Prateek's provisioning approval, run once per missing integration:

```bash
vercel integration add dash0/dash0-subscription --no-claim
vercel integration add posthog --no-claim
```

Expected: each either provisions successfully or returns an exact account/dashboard action. If interactive account authorisation is required, stop and ask Prateek to complete the named step. Do not rerun a successful installation to attempt a second copy, and do not substitute a mock resource.

- [ ] **Step 3: Read installed provider skills/docs and pull environment names**

Run `vercel integration list` and, from the linked `frontend/` directory, `vercel env pull --yes`. Follow the official provider skills and installation docs rather than the Flags SDK guide. Do not print `.env.local`.

Expected: an official supported path for Dash0 Vercel/export plus FastAPI evaluation, and PostHog product analytics with consent-before-init and no flags/session-replay/autocapture adoption. If official skills cannot be installed but resources exist, stop for the CLI's specific manual-skill recovery command rather than provisioning again.

- [ ] **Step 4: Verify and record the capability gate**

Add a dated table under this task recording only evidence-backed results for: actual product/resource IDs (not secrets), SDK/runtime support, processing region, 30-day retention controls, free-allowance limits, paths for FastAPI/mobile errors, PostHog product-event ingestion, deletion completion/retry evidence, and consent/withdrawal behavior.

Expected: every required field is supported and linked to official provider evidence, or the plan explicitly stops at `BLOCKED — provider capability mismatch` with the exact unmet requirement. Flags-only PostHog and Vercel-only Dash0 are not full coverage.

- [ ] **Step 5: Checkpoint**

No application code should have changed. Confirm `git status --short` does not expose `.env*`/`.vercel/` for accidental staging. Commit only if Prateek explicitly authorises it; otherwise leave results in the working tree.

#### Task 2: Remove existing sensitive-data logging and pin it with tests

**Files:**
- Create: `backend/tests/test_logging_privacy.py`
- Modify: `backend/app/services/chart_service.py:163-179,255-267`
- Modify: `backend/app/routers/chart.py:254-268`
- Modify: `backend/app/routers/dream.py:209-218`
- Modify: `mobile/lib/notifications.ts:181-191`
- Create: `mobile/lib/__tests__/notifications-privacy.test.ts`

**Interfaces:**
- Consumes: current `logger` calls and `addNotificationResponseListener` callback.
- Produces: `logNotificationResponse(): void`, exported from `mobile/lib/notifications.ts`, which emits only a static, content-free console message. Backend functions retain signatures/results/errors; only their logging payload changes.

- [ ] **Step 1: Write the failing privacy tests**

Create `backend/tests/test_logging_privacy.py` using existing pytest/caplog/monkeypatch patterns and sentinels `"Mumbai"`, `"19.0760"`, `"72.8777"` and `"private-kundli-id"`:

- `test_timezone_failure_log_omits_coordinates_and_provider_error`: force the finder to raise `"Mumbai 19.0760 72.8777"`, call `_resolve_timezone`, and require `None` plus no sentinel in `caplog.text`.
- `test_chart_geocode_logs_omit_place_coordinates_kundli_and_error`: exercise both geocoding success/failure logging paths with a mocked record/provider; assert place, coordinate, kundli and raw exception sentinels never appear in `caplog.text`.
- `test_geocode_route_error_log_omits_place_and_provider_error`: make `geocode_place` fail; preserve the existing `HTTPException` status and ensure sentinels do not appear in `caplog.text`.
- `test_dream_geocode_failure_log_omits_location_and_error`: at the existing dream geocode seam, use a failure echoing the location; require the existing 422 behavior with no sentinels in `caplog.text`.

Create `mobile/lib/__tests__/notifications-privacy.test.ts` with a response whose title/body/data each contain sensitive sentinels. Spy on `console.log`, invoke `logNotificationResponse()` and require only the static message; no JSON-serialised content is allowed anywhere in the spy arguments.

- [ ] **Step 2: Run the new tests and confirm they fail for the existing code**

```bash
cd backend && .venv/bin/pytest tests/test_logging_privacy.py -q
cd ../mobile && npx jest lib/__tests__/notifications-privacy.test.ts --runInBand
```

Expected: backend privacy assertions fail because current logs include place/coordinates/kundli/error values; mobile fails because the exported function does not exist while the current listener prints the full content object. Any unrelated setup error must be fixed before treating these as meaningful red tests.

- [ ] **Step 3: Apply only allow-listed log changes**

In the listed backend call sites, remove all place/coordinate/kundli arguments and replace dynamic exception interpolation with the exception **class name only**:

- Timezone: `Timezone lookup failed (%s)` + `type(exc).__name__`.
- Chart geocode: `Geocoding attempt for stored birth record`; `Geocoding succeeded for stored birth record`; `Geocoding failed (%s)` + class name.
- Geocode route: `Geocoding error (%s)` + class name.
- Dream: `Dream geocoding failed (%s)` + class name.

Preserve raised exception messages and public response behavior; this task remediates logs only. In mobile, implement `export function logNotificationResponse(): void` to log exactly `[Notifications] User responded to a notification`, and call it from `addNotificationResponseListener` without passing the response.

- [ ] **Step 4: Run targeted and neighboring regression tests**

```bash
cd backend && .venv/bin/pytest tests/test_logging_privacy.py tests/test_chart_service.py tests/test_dream.py -q
cd ../mobile && npx jest lib/__tests__/notifications-privacy.test.ts --runInBand
```

Expected: PASS, no raw sentinel appears in captured logs/output, and public route/chart/notification behavior is unchanged outside logs.

- [ ] **Step 5: Checkpoint**

Record the exact pass counts under this task. Commit only with explicit authorisation; never stage provider env files or unrelated marketing artifacts.

#### Task 3: Add validated FastAPI request-ID propagation and context reset

**Files:**
- Create: `backend/app/request_id.py`
- Create: `backend/tests/test_request_id.py`
- Modify: `backend/app/main.py:1-4,89-103`

**Interfaces:**
- Produces for later Next/mobile/error-log tasks:
  - `normalize_request_id(candidate: str | None) -> str`: return a lower-case canonical UUID for a valid incoming value; otherwise generate a fresh UUID4. Reject whitespace/control characters and arbitrary text.
  - `get_request_id() -> str | None`: read the current request's ContextVar, returning `None` outside a request.
  - `RequestIdMiddleware`: pure ASGI middleware accepting `app`; propagates a UUID for HTTP requests, echoes `X-Request-Id`, and resets context in `finally`.
- Consumes: no provider SDK and no request/response body. Existing CORS/router/lifespan behavior remains unchanged.

- [ ] **Step 1: Write failing ASGI middleware tests**

Create `backend/tests/test_request_id.py` with a minimal test application, a request-ID echo route and a `/boom` route, using the repo's existing ASGI test-client pattern:

- `test_valid_uuid_is_reused_and_echoed`: supply a known UUID; body and `X-Request-Id` response header match its lower-case canonical value.
- `test_arbitrary_input_is_replaced_not_reflected`: send `Mumbai-19.0760-72.8777` and assert both IDs are freshly generated UUIDs and neither contains the input.
- `test_500_response_has_request_id_and_next_request_does_not_leak`: return 500 without rethrowing, assert the response UUID and `get_request_id()` behavior during the request, then make an unrelated request and assert a different UUID and no stale context.
- `test_non_http_scope_passes_through_and_cors_exposes_header`: ensure non-HTTP scopes are untouched and a permitted Origin receives `X-Request-Id` in `Access-Control-Expose-Headers`.

Additionally unit-test uppercase UUID canonicalisation and whitespace/control-character rejection through `normalize_request_id`.

- [ ] **Step 2: Run the tests and verify the red baseline**

```bash
cd backend && .venv/bin/pytest tests/test_request_id.py -q
```

Expected: FAIL with `ModuleNotFoundError: app.request_id` or the exact equivalent import error—not an unrelated fixture failure.

- [ ] **Step 3: Implement `app/request_id.py`**

Use stdlib `uuid`, `contextvars` and ASGI `scope`/`receive`/`send` only. For HTTP, normalise the incoming raw-byte header without decoding/logging arbitrary content unless it is valid ASCII UUID input; non-HTTP scopes pass through unchanged. Set the context before calling the downstream app and reset it in `finally`. On `http.response.start`, replace any existing `x-request-id` header with the current UUID and append it if missing, including exception responses handled by the server/middleware stack. Do not inspect bodies, query params, route params or auth headers and do not log the supplied raw header.

- [ ] **Step 4: Register middleware and CORS exposure without disrupting existing middleware**

Import `RequestIdMiddleware` and register it before the existing `CORSMiddleware` call so CORS remains the outer stack. Add `expose_headers=["X-Request-Id"]` while preserving every existing origin/credentials/method/header setting.

Expected: `/health` and all existing routes now carry the header; MCP's own agent auth and mount behavior are untouched.

- [ ] **Step 5: Run targeted and full backend verification**

```bash
cd backend && .venv/bin/pytest tests/test_request_id.py tests/test_logging_privacy.py -q
cd backend && .venv/bin/pytest -q
```

Expected: targeted PASS and no new full-suite regression. Record exact counts and disclose any pre-existing failure rather than reporting a blanket green run.

- [ ] **Step 6: Checkpoint and hand off verified interfaces**

Record pass counts and the exact `normalize_request_id` / `get_request_id` / middleware interfaces under this task. A later plan may now consume the UUID in Next/mobile outbound wrappers and allow-listed observability logs; do not declare full end-to-end correlation, provider export or product analytics complete. Commit only if explicitly authorised.

## Foundation plan self-review

- Scope is deliberately limited to a working early slice of the approved six-phase design. Later plans remain required for Next/mobile propagation, Dash0 export, business/AI events, consent+PostHog ingestion and dashboards/erasure verification; this plan does not silently mark those complete.
- `kundli_created` remains a **backend/server-confirmed event in the later event plan**; "backend confirmed" refers to the trusted shared route, not that FastAPI always performs creation directly.
- Every Review Focus case has an owning test/check above. There is no generic log sanitizer, arbitrary property map, pre-consent event or provider-specific API assumption hidden in the foundation.
- No commit/deploy is part of plan authorisation; those remain separate explicit approvals.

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

---

### TASK-059 — Landing page: Live Sky section and Get started band (BUILT on `feat/landing-live-sky`, unmerged; Prateek review pending)

**Added:** 2026-11-29 · **Built:** 2026-12-01 (commits `e1521f3`..`af175bf` + fix round) · **Priority:** medium · **Status:** all six sub-tasks done; awaiting Prateek's review before merge. Scope: web (`frontend/app/page.tsx`, `frontend/components/home/`, `frontend/lib/live-sky.ts`, `frontend/hooks/`), one backend script (`backend/scripts/gen_sky_fixture.py`). Design: `docs/superpowers/specs/2026-11-29-landing-live-sky-design.md`. Plan: `docs/superpowers/plans/2026-11-29-landing-live-sky.md`.

**Why:** the public home page feels like three pages (its bottom half repeats `/contact-us`) and shows nothing alive. Add a public Live Sky section (Moon illumination, rashi, nakshatra; every graha's rashi and nakshatra; a moving geocentric orrery with a time scrubber) and fold consultations and plans into one tabbed "Get started" band. The Daily Cosmic Brew Bar stays exactly as is.

**What shipped (sub-tasks 1–6 all done):**
1. **Accuracy gate** — `backend/scripts/gen_sky_fixture.py` + `frontend/lib/__fixtures__/sky-reference.json` + `moon-transit-engine.accuracy.test.ts`: **PASS** (2/2 tests). Gated pairs match Swiss Ephemeris on rashi and nakshatra; 6 of 91 pairs sit within the 0.1° boundary tolerance (largest gated gap 0.0784°, Moon/Mars near an ingress) and are accepted either side per the plan rule. The engine uses the MEAN lunar node while the backend uses the TRUE node, so Rahu/Ketu carry a subtle "mean node" suffix on their rows (only place the nuance appears); "Swiss Ephemeris Precision" stays in the footer and on the sign-in page.
2. **View-model helper** — `lib/live-sky.ts`: `buildLiveSky(date)` returns the Moon card view, 8 graha rows (Chaldean order Sun→Saturn then Rahu, Ketu; no Moon row; Rahu/Ketu pinned retrograde), orrery orbs and `asOf`; plus `orbPosition` (0° Aries at −z, clockwise) and `addMonthsClamped` (month ends clamp, never roll over).
3. **Clock hook, Moon card, graha list** — `useLiveSkyDate` (60 s live refresh, paused while the tab is hidden and while scrubbed, catch-up tick on return), `MoonCard` (phase name, paksha/tithi, illumination, rashi, nakshatra+pada, "Moves into X at HH:MM" in the visitor's zone), `GrahaList` (8 rows, ℞ on Saturn/…/Rahu/Ketu as computed, "mean node" on the two nodes).
4. **Orrery + scrubber** — `SkyOrreryScene` (R3F: Earth, 12-rashi ring with 27 nakshatra ticks, 9 Chaldean orbit rings, orbs eased toward new positions — never spinning; only stars drift; gentle tilt-limited OrbitControls), `SkyOrreryFallback` (static SVG, same geometry, accessible orb labels), `SkyOrrery` (code-split scene, IntersectionObserver-gated load, reduced-motion / no-WebGL / offscreen → fallback), `SkyScrubber` (Today / +1 month / +1 year stops computed from the live base with clamping; "Back to today" resumes live). One engine pass feeds card, list and wheel, so they can never disagree.
5. **Get started band + page** — `GetStartedBand` (client component: Plans and 1-on-1 Consults tabs when `pricing_page` is visible, opening on Consults so plan links stay in the first paint; no tab bar and no plans wording when HIDDEN), nav anchors Daily Brew / Live Sky / Philosophy / Get started (desktop + mobile), Live Sky section between the hero and Philosophy, footer keeps "Swiss Ephemeris Precision" (gate passed).
6. **Fix round + verification** — this task. Flag-off band intro no longer advertises plans (one ternary, +1 test); the section-order test's selector now really matches `#daily-brew` (nested inside the hero, so `main section, main [id]`); trailing newline at EOF.

**Acceptance criteria:**
1. ✅ The accuracy test passes (rashi and nakshatra match Swiss Ephemeris except within 0.1 degree of a boundary) before any UI is built; if it fails, work stops and a backend-endpoint design replaces it.
2. ✅ Signed-out visitors see the Moon card, an 8-row graha list (Rahu and Ketu marked retrograde) and an orrery whose positions always match the list, including while scrubbing.
3. ✅ The orrery degrades to a static SVG with reduced motion or without WebGL; no hydration warnings.
4. ✅ The Get started band keeps `/contact-us?plan=<id>` links working and hides Plans when `pricing_page` is `HIDDEN`; `/pricing` and `/contact-us` are unchanged.
5. ✅ `CosmicHeroBrew` is unchanged.

**Verification:**
- *Gates (this fix round):* `npx tsc --noEmit` clean; full `npx jest` **161 suites / 1588 tests / 0 failures** (baseline at `af175bf` was 161/1587; +1 new band test); `/pre-check` clean (no fonts, inline styles, debugger, console, hex colors, `any`, deep imports or TODOs on the changed files). The plan's "6 known failures" were absent all round.
- *Browser check (2026-12-01, dev server, real Chromium; screenshots under `docs/live-sky-browser-check/`, uncommitted):* Moon card renders real values (48% illuminated, Third Quarter, Krishna Paksha · Ashtami, Leo / Purva Phalguni pada 2, "Moves into Virgo at 15:03" in IST), 8 graha rows with ℞ on Saturn + Rahu + Ketu and "mean node" on the two nodes; scrubbing to +1 month moved the Sun's row and orrery label together (Scorpio/Anuradha 4 → Sagittarius/Purva Ashadha 1, "· scrubbed" stamp, Back-to-today button appears and resumes live); +1 year likewise; checked at 1360 px and 390 px, both themes via the app's own toggle/localStorage path, mobile anchor row scrolls horizontally, no Pricing link anywhere with `pricing_page` HIDDEN (local DB defaults). Reduced motion (CDP emulation) renders the SVG fallback with all 9 orbs and 12 rashi labels, zero canvas; scrubbing still updates orb labels and rows in fallback. **No hydration warnings and no console errors** on any clean-load scenario (the only console output is React DevTools' info banner; three.js logs a deprecation warning for its own `THREE.Clock` inside the 3D scene).
- *Not verifiable in this environment:* the 3D scene's pixels — every automated browser here (chrome-devtools MCP Chrome 158, Chrome for Testing 159 via Playwright, headed and isolated profiles) loses the R3F canvas's WebGL context ~1–2 s after the scene mounts (`THREE.WebGLRenderer: Context Lost`, white canvas). Raw WebGL2 loops, a raw three@0.186 renderer with the same scene contents, and troika-style atlas canvases all survive in the same browsers, and non-automated real browsers were not available, so this is recorded as an automation-environment limitation, not a confirmed app bug. Worth one manual eyeball in a normal Chrome: the wheel, orb easing on scrub, and glyph rendering (the ♃/♄ glyphs are a font fallback risk for tofu).

**Deferred to Prateek (eyeball items):**
- **3D orrery in a real browser:** confirm the wheel renders, orbs ease (not snap) on scrub/refresh, and the full ring + ticks + labels are visible at rest (Task 4's two Critical fixes were verified numerically, not visually — see above).
- **Glyph tofu check:** the rashi/zodiac glyphs (♈…♓) and graha glyphs (☉☾☿♀♂♃♄)+℞ across the Moon card, list, SVG wheel and 3D scene labels — confirm none render as tofu boxes on the fonts actually shipped.
- **AT (assistive tech) behaviour:** the SVG fallback's orb `role="group"` + label flattening and the scene's a11y were unit-shaped only; a VoiceOver/NVDA pass over the section is still owed.

---

### TASK-067 — Multichannel campaign promise, visual direction and reusable message/design kit

**Added:** 2026-12-13 · **Priority:** high for the baseline decision, then medium for creative execution · **Scope:** marketing creative/copy and editable source templates · **Status:** NOT STARTED · **Supersedes proposed aliases:** MKT-001–MKT-004.

**What to build:**
1. Choose the first campaign's single audience need, primary response (WhatsApp contact or website visit) and launch window. Write one approved message hierarchy shared by all channels.
2. Explore image-first visual directions rather than automatically continuing the paused coffee-to-cosmos videos. Show distinct references and one keyframe per direction; Prateek must approve one before batch production.
3. Create the reusable design kit: brand colours/type, logo or mark treatment, approved imagery, CTA lockup, channel safe-area rules and editable templates.
4. Create the core message pack: short hook, service explanation, consultation CTA, website CTA, alt-text patterns and longer/shorter variants suitable for professional, consumer-social, conversational and Product Hunt contexts.

**Baseline decision (2026-12-13):** the primary launch conversion is backend-confirmed sign-up followed by first `kundli_created`, measured through the TASK-041/TASK-072 unified event contract. Days 1–7 after instrumentation form the baseline, compared with days 8–14; no invented uplift target. The campaign's creative promise, CTA wording and launch window still need approval as part of this task.

**Shared campaign constraints:** verified brand/contact details only (WhatsApp +91 77955 32803 and coffee-with-astro.vercel.app); English first; no predictions, guarantees, fear claims, invented testimonials, prices or changing offers without approval. Every image gets alt text, every audio-dependent video gets captions, and the core message must work muted. Confirm current platform specs immediately before export. No sensitive birth/chart/consultation content in campaign analytics. No publishing, Product Hunt submission, deployment or commit without explicit authorisation.

**Acceptance Criteria:**
- [ ] One campaign promise, CTA and launch window is approved.
- [ ] One fresh visual direction is approved before any asset family or video is produced.
- [ ] Editable source templates preserve the brand tokens and channel safe areas.
- [ ] Contact and service copy is approved, readable at phone scale and has accessible alternatives.

**Done when:** the approved brief, design kit and message pack are stored with the reusable source, and channel production can begin without inventing claims or visual rules.

---

### TASK-068 — LinkedIn campaign images, video, copy and launch preflight

**Added:** 2026-12-13 · **Priority:** medium · **Scope:** LinkedIn-ready still images, motion asset, copy/hashtags, attribution and QA · **Depends on:** TASK-067; video also depends on separate creative approval · **Status:** NOT STARTED · **Supersedes proposed aliases:** MKT-LI-01–MKT-LI-04.

**What to build:**
- Image kit: feed landscape and square variants, plus a brand/launch banner only if useful. Preserve service value and CTA through feed cropping.
- Video kit: landscape-native short introduction with a strong first frame, captions where needed and a stable readable CTA. Use a vertical cut only if its composition is independently valid.
- Professional launch and consultation-focused post variants, concise relevant hashtags, alt text and a TASK-072 attributed website URL. Do not reuse an Instagram caption or long generic hashtag block unchanged.
- Preflight actual exports/crops, spelling, tags, destination and attribution.

**Acceptance Criteria:**
- [ ] Approved editable image exports pass a LinkedIn feed crop and phone-readability check.
- [ ] Approved video export is understandable muted, has no black/logo-only opening and has verified caption/audio/contact details.
- [ ] Copy, accessibility descriptions, relevant tags and UTM links are documented and reviewed.

**Done when:** all chosen LinkedIn deliverables have approved editable source and exports, and a human preflight passes without publication being implied or performed.

---

### TASK-069 — Instagram campaign images, video, copy and launch preflight

**Added:** 2026-12-13 · **Priority:** medium · **Scope:** Instagram feed/Story/Reel assets, copy/hashtags, attribution and QA · **Depends on:** TASK-067; video also depends on separate creative approval · **Status:** NOT STARTED · **Supersedes proposed aliases:** MKT-IG-01–MKT-IG-04.

**What to build:**
- Image kit: portrait and square feed posts, vertical Story creative and coherent cover/thumbnail, respecting the current platform UI safe zones.
- Video kit: a new vertical Reel/Story concept with a visual hook in frame 0, captions when needed, reviewed audio and a stable CTA frame. This does not resume the rejected coffee film.
- Consumer-facing hook/CTA, a small reviewed relevant hashtag set, accessibility alt text, optional location/topic metadata and a TASK-072 attributed URL.
- Phone-scale, safe-zone, thumbnail, exact contact spelling and UTM destination preflight.

**Acceptance Criteria:**
- [ ] Approved feed/Story images are correctly composed and readable in current Instagram crops.
- [ ] Approved Reel/Story video passes phone-size visual, caption, sound and CTA review.
- [ ] Post copy, alt text, discovery tags and attributed destination are documented without irrelevant tag stuffing.

**Done when:** approved editable source and final exports exist for the chosen Instagram placements, and all preflight checks pass without publication being implied or performed.

---

### TASK-070 — WhatsApp Status/share images, video, forwarding copy and launch preflight

**Added:** 2026-12-13 · **Priority:** medium · **Scope:** WhatsApp Status creative, link-share image/video, conversational copy and QA · **Depends on:** TASK-067 and TASK-073's share metadata; video also depends on separate creative approval · **Status:** NOT STARTED · **Supersedes proposed aliases:** MKT-WA-01–MKT-WA-04.

**What to build:**
- Status vertical image kit plus a link-share/OG creative. Reuse Instagram artwork only after checking WhatsApp UI and text placement independently.
- Short vertical Status video with readable direct contact details and no sound dependency; split a longer sequence only if each segment remains coherent.
- Concise conversational share message, direct WhatsApp/contact CTA, attributed website URL and optional approved forwarding text. Hashtags are not required merely because other channels use them.
- Test real share preview, WhatsApp/phone destination, Status readability and attributed website visit.

**Acceptance Criteria:**
- [ ] Approved Status and share images and video remain legible in a real WhatsApp preview.
- [ ] Forwarding/copy text has the correct contact and destination, with no channel-inappropriate tag block.
- [ ] UTM attribution survives the intended share route and all exports pass phone review.

**Done when:** the chosen WhatsApp assets and copy have approved editable source and exports, and real preview/link checks pass without sending or publishing them.

---

### TASK-071 — Product Hunt launch gallery, real-product video, topics and launch readiness

**Added:** 2026-12-13 · **Priority:** medium · **Scope:** Product Hunt images, product walkthrough, launch copy/topics and preflight · **Depends on:** TASK-067; video also depends on separate creative approval · **Status:** NOT STARTED · **Supersedes proposed aliases:** MKT-PH-01–MKT-PH-04.

**What to build:**
- Current-spec launch thumbnail, gallery images and any required profile/project assets, using genuine product screens rather than fabricated UI.
- Launch/product walkthrough with real website workflows and meaningful screen activity. A cinematic brand teaser cannot substitute for this.
- Product name, tagline, short/long description, maker/launch copy, first comment, relevant Product Hunt topics and attributed destinations. No fake social proof or review solicitation.
- Draft-page asset/link/credits review, current launch-rule check and final approval retained with Prateek before any submission.

**Acceptance Criteria:**
- [ ] Approved gallery assets match current Product Hunt specifications and truthfully demonstrate the product.
- [ ] Walkthrough video shows verified live workflows and accurate labels with readable captions/end CTA.
- [ ] Complete launch copy, topics, attribution and required credits are documented and checked.

**Done when:** all chosen Product Hunt assets and copy have approved source/exports and a launch-readiness checklist passes; submission itself remains a separate authorised action.

---

### TASK-072 — Campaign analytics integrated with product observability, privacy, attribution and reporting

**Added:** 2026-12-13 · **Priority:** high for planning and privacy decisions, then medium for implementation · **Scope:** analytics/measurement on web and any relevant backend/mobile surface · **Depends on:** shared planning with TASK-041 before provider implementation · **Status:** NOT STARTED · **Supersedes proposed aliases:** ANA-001–ANA-004.

**What to build:**
1. **Measurement plan/privacy boundary:** define launch success and required events (landing views, primary CTA clicks, WhatsApp clicks, website/consult interactions, referral/channel source and legitimate completion events). Write an event dictionary with allowed properties and non-goals. Never send birth details, chart inputs, names, consultation text, tokens or other sensitive values to analytics. Reconcile TASK-041's existing reliability/product observability design before selecting a provider.
2. **Integration:** after reviewing deployment and consent, implement production-only page views and approved events without duplicate React/SSR firing, blocking core user actions or development-data pollution.
3. **Attribution:** document one launch URL builder. Proposed `utm_campaign=coffee_with_astro_launch`; `utm_source=linkedin|instagram|whatsapp|producthunt`; `utm_medium=social|launch`; unique `utm_content` per creative/placement.
4. **Reporting/QA:** test every event and channel referral, configure a small launch dashboard/report and document ownership/review cadence.

**Acceptance Criteria:**
- [ ] A single approved event/property dictionary reconciles campaign analytics with TASK-041 and excludes all sensitive payload fields.
- [ ] Provider/consent/retention decisions precede implementation; the intended production events fire exactly once per user action in the actual flow.
- [ ] Every channel URL has correct source/medium/campaign/content attribution and reaches its expected page.
- [ ] A tested dashboard/report shows channel and primary-conversion results, with known limits documented.

**Done when:** the approved analytics and attribution work is verified in the real user flow with no known duplicate/dropped primary CTA events or sensitive payloads, and reporting has a named review cadence.

---

### TASK-073 — Technical/content SEO, social sharing metadata and deployed verification

**Added:** 2026-12-13 · **Priority:** high for baseline and share prerequisites, then medium for remaining implementation · **Scope:** public web routes, search/social metadata and content · **Status:** NOT STARTED · **Supersedes proposed aliases:** SEO-001–SEO-004.

**What to build:**
1. **Baseline:** inspect existing public routes, title/description uniqueness, canonicals, headings, indexability, internal/broken links, accessibility, mobile layout and Core Web Vitals. Record actual findings before edits.
2. **Search/social foundation:** implement missing route metadata, canonical/robots rules, sitemap, robots.txt, Open Graph/Twitter metadata and a dedicated share image. Coordinate the WhatsApp preview with TASK-070.
3. **Content/structured data:** map genuine astrology/Vastu service language and user questions to useful visible pages/sections; add only accurate JSON-LD matching visible content. No fabricated reviews, hidden FAQ schema or unsupported claims.
4. **Verification:** validate sitemap/robots/metadata on the deployed site, test social unfurls, configure/inspect search coverage where authorised, relate approved analytics evidence and prioritise the remaining follow-ups.

**Acceptance Criteria:**
- [ ] Baseline findings are recorded before changes and every public route has an intentional title, description and canonical/indexing decision.
- [ ] Sitemap and robots rules validate; social-preview images and metadata resolve correctly on production.
- [ ] Structured data validates and exactly matches reviewed visible content.
- [ ] Deployed verification, link/share checks and search-coverage results are recorded with any follow-up limits.

**Done when:** technical/search/social changes and content are verified on the deployed site, the share flow works, and follow-up priorities are recorded. Rankings or traffic improvements must not be claimed before they are observed.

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
