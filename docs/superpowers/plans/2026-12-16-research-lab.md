# Research Lab Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let any astrologer publish an allow-listed chart with explicit, versioned consent, and let Premium astrologers browse reduced-precision public charts while retaining immediate revocation and admin moderation.

**Architecture:** Build on the completed Chart Lab plan. Publishing computes a chart through the existing owner-only backend path, derives a city from structured reverse-geocoding, and stores only a reduced `PublicChart` snapshot. Research routes read that table through one server-side profile/tier/launch-gate helper; original kundli/chart routes never become public read paths.

**Tech Stack:** Existing Next.js route handlers, Auth.js, Prisma/PostgreSQL, TypeScript, OpenStreetMap Nominatim, Jest/Testing Library and Tailwind tokens.

**Spec:** `docs/superpowers/specs/2026-11-29-research-lab-and-audience-ladder-design.md`

**Prerequisite:** Complete `docs/superpowers/plans/2026-12-16-chart-lab-completion.md`, including `showPlanetHoverDetails={false}` support in both shared chart renderers.

## Global Constraints

- Public snapshots contain birth year and city, no exact birth date/time, no coordinates and no owner/name/account/kundli identifiers.
- Public planets contain only name, sign, house, nakshatra, pada and retrograde. Public dasha is only the immutable birth Mahadasha lord, with no dates, balances or nested periods.
- The city comes only from structured Nominatim reverse `address.city`, `address.town` or `address.municipality`, plus `address.country`; saved/free-text addresses and provider `display_name` never enter the snapshot.
- Publishing requires ASTROLOGER and ownership, any tier. Browsing/detail require ASTROLOGER + PREMIUM. Count requires ASTROLOGER and returns a number only.
- `research_lab` defaults HIDDEN and permits only PREMIUM/DISABLED/HIDDEN. HIDDEN/DISABLED block count/browse/new publish. Owner and admin un-publishing always work regardless of profile, tier or flag.
- One publish produces one snapshot and one event; idempotent repeated publish adds neither. Existing ownership checks remain unchanged except lifecycle un-publishing on birth-data edits.
- No export, download, bulk/all route or social graph. Page size 1–50; caps are 300 successful list and 200 successful detail views per user per UTC day.
- No TypeScript `any`, inline styles, hardcoded colors, new `console.log` or unapproved dependencies. Do not commit or push unless explicitly instructed.
- The shipped flag remains HIDDEN. Implementation, tests and legal-review preparation do not constitute legal approval or permission to launch.

## Review Focus

- Raw chart JSON contains dates, longitudes, owner ids, coordinates and nested dashas: tests assert none survive any public snapshot or response.
- Missing/rural/ambiguous reverse-geocoding fails closed without storing arbitrary address text or a partial snapshot.
- A profile flip or feature kill switch never prevents an owner from revoking publication.
- Two publish/edit/delete races cannot produce duplicate snapshots or leave changed birth data public.
- Precise-looking renderer hover placeholders are suppressed; viewers see only the reduced fields actually disclosed.

---

### Task 1: Reduced public schema and migration 0021

**Files:**
- Modify: `frontend/prisma/schema.prisma`
- Create: `frontend/prisma/migrations/0021_public_charts/migration.sql`, `frontend/lib/public-chart-schema.test.ts`

**Interfaces:**
- `PublicChart`: internal `id`/`kundliId`, `publishedAt`, `captionVersion`, `birthYear Int`, `placeCity`, `ascSignIndex`, `moonSignIndex`, `moonNakshatraIndex`, `birthMahadashaLord`, `planets Json`, `placementKeys String[]` and cascading `kundli` relation; no exact birth timestamp/time/coordinates/generic dasha tree.
- `PublicChartEvent`: actor `userId`, internal `kundliId`, action, optional caption version and timestamp; no Prisma relation so deletion/retention policy can be managed separately.
- `ResearchViewLog`: viewer `userId`, kind, optional public chart id and UTC timestamp for quota accounting.
- Add `Kundli.publicChart PublicChart?`, filter indexes and a GIN index for `placementKeys`; use next migration name `0021_public_charts` because 0020 is current HEAD.

- [ ] **Step 1: Write failing schema tests** for cascade, unique kundli relation, retention-independent events, filter indexes and explicit absence of forbidden exact/coordinate/dasha-tree columns.
- [ ] **Step 2: Run `cd frontend && npx jest lib/public-chart-schema.test.ts --runInBand`.** Expected: FAIL before schema changes.
- [ ] **Step 3: Edit schema and generate migration SQL using the repository's Prisma migration-diff pattern; run `npx prisma generate`.** Do not apply it to production or any shared database.
- [ ] **Step 4: Run schema tests and `npx tsc --noEmit`.** Expected: PASS.

### Task 2: Consent constants, structured city resolver and reduced snapshot

**Files:**
- Create: `frontend/lib/public-chart-caption.ts`
- Create: `frontend/lib/public-chart-place.ts`, `frontend/lib/public-chart-place.test.ts`
- Create: `frontend/lib/public-chart.ts`, `frontend/lib/public-chart.test.ts`

**Interfaces:**
- Export `CAPTION_VERSION = 1`, exact spec `CAPTION_TEXT` and `CONSENT_LABEL`.
- `resolveCityLevelPlace(input: { latitude: number; longitude: number; fetchImpl?: typeof fetch }): Promise<{ city: string; country: string; label: string } | null>` uses `reverse?format=jsonv2&addressdetails=1&layer=address&zoom=10`; no owner text enters this function.
- `PublicPlanet = { name, signIndex, house, nakshatraIndex, pada, retrograde }`; `PublicChartSnapshot` carries only schema-reduced fields.
- `buildPublicSnapshot(input: { dateOfBirth: Date; placeCity: string; chart: ChartData }): PublicChartSnapshot`; `chartLabel(publicChartId: string): string` is a stable neutral label unrelated to kundli identity.

- [ ] **Step 1: Write failing city tests** for city/town/municipality precedence, country labeling, network/non-2xx/invalid responses, absent supported locality fields and explicit rejection of village/suburb/road/postcode/display-name-only output.
- [ ] **Step 2: Implement the resolver with the generic CoffeeWithAstro client User-Agent, timeout, numeric coordinate checks and allow-listed parsing.** Run its tests to PASS.
- [ ] **Step 3: Write failing snapshot tests** with hostile source values in names, ids, timestamps, coordinates, raw addresses, longitudes, speeds, house cusps and nested/dates dashas. Assert exact keys and absence across `JSON.stringify(snapshot)`.
- [ ] **Step 4: Pin Moon/Ascendant derivation, whole/natal house values, birth year, first `chart.dashas.dashas[0].lord`, stable neutral labels and `Planet:sign:N`/`Planet:house:N` keys.** Reject incomplete required chart fields rather than publishing a partial chart.
- [ ] **Step 5: Implement the allow-listed builder and run both suites plus `npx tsc --noEmit`.** Expected: PASS.

### Task 3: Server-side tier, profile and launch-gate helpers

**Files:**
- Create: `frontend/lib/subscription-tier-server.ts`, `frontend/lib/subscription-tier-server.test.ts`
- Create: `frontend/lib/research-access.ts`, `frontend/lib/research-access.test.ts`

**Interfaces:**
- `getUserTier(userId: string, role: string): Promise<"FREE" | "PREMIUM">` mirrors current backend semantics: ADMIN is PREMIUM, otherwise subscription tier or FREE without a row; do not invent expiry enforcement.
- `resolveResearchAccess(request, level: "browse" | "count" | "publish")` returns typed success/denial. DB `profileType` is authoritative; every level also requires launch mode PREMIUM.

- [ ] **Step 1: Write the access matrix tests** for signed out, GENERAL free/Premium, ASTROLOGER free/Premium and ADMIN with either profile at all levels, plus HIDDEN/DISABLED/FREE registry overrides. Premium admins still cannot browse through research routes when their profile is GENERAL.
- [ ] **Step 2: Run tests to verify failure, implement minimal helpers and rerun to PASS.**
- [ ] **Step 3: Add `research_lab` to `frontend/lib/feature-flags.ts` with HIDDEN default, web platform, allowed modes PREMIUM/DISABLED/HIDDEN and a personal-data/legal-gate note; update its pinned tests deliberately.**

### Task 4: Publish/idempotent repeat and always-available revocation routes

**Files:**
- Create: `frontend/app/api/kundli/[id]/publish/route.ts`, `frontend/app/api/kundli/[id]/publish/route.test.ts`

**Interfaces:**
- `POST /api/kundli/[id]/publish` accepts `{ consent: true, captionVersion: 1 }` and returns `{ publicChartId, label }`; DELETE returns 204 whether currently published or not.
- POST uses same-origin, launch/access/ownership checks, consent validation, existing encrypted owner-only `GET /chart/{id}` and the Task 2 builders. DELETE uses same-origin + session + ownership only, never `resolveResearchAccess` and never the flag.

- [ ] **Step 1: Write failing route tests** for guard ordering, unknown-404/other-owner-403, GENERAL POST refusal, GENERAL owner DELETE success even HIDDEN, stale caption 409, absent/false consent 422, backend/geocoder failure with no writes and neutral response shape.
- [ ] **Step 2: Test idempotency and races:** a second publish returns the existing snapshot without a second event; concurrent creates cannot exceed one row/event; DELETE is idempotent and records UNPUBLISH only on actual deletion.
- [ ] **Step 3: Implement with external chart/geocode calls before the database transaction.** If saved coordinates are missing, transiently geocode the private saved place and discard exact coordinates after city derivation. Use the unique relation and a transaction/serialization retry or unique-conflict readback for concurrent publication.
- [ ] **Step 4: Run route/access/place/snapshot tests and `npx tsc --noEmit`.** Expected: PASS; no original kundli read endpoint was made public.

### Task 5: Birth-data lifecycle and owner-only publication state

**Files:**
- Modify: `frontend/app/api/kundli/[id]/route.ts`, `frontend/app/api/kundli/[id]/route.test.ts`
- Modify: `frontend/app/api/kundli/route.ts`, `frontend/app/api/kundli/route.test.ts`

**Interfaces:**
- List/detail owner responses gain `isPublic: boolean`; no public snapshot fields are embedded.
- PATCH responses gain `unpublished: boolean`. Any actual birth date/time/place/coordinate update removes the snapshot and adds AUTO_UNPUBLISH atomically; name-only updates do not.

- [ ] **Step 1: Add failing tests** for every birth field, null/changed coordinates, name-only and private updates, cache invalidation preservation, event creation only when a snapshot existed, response flags and owner list/detail projections.
- [ ] **Step 2: Run the focused existing tests to verify only new expectations fail; implement the transaction without altering 404-before-403 or admin semantics.**
- [ ] **Step 3: Add account/kundli deletion schema/integration assertions** proving cascade removes snapshots while audit rows follow the documented retention policy.
- [ ] **Step 4: Run all Kundli route tests and publish route tests.** Expected: PASS.

### Task 6: Browse/detail/count APIs and durable daily quotas

**Files:**
- Create: `frontend/lib/research-query.ts`, `frontend/lib/research-query.test.ts`
- Create: `frontend/app/api/research/charts/route.ts`, `frontend/app/api/research/charts/route.test.ts`
- Create: `frontend/app/api/research/charts/[id]/route.ts`, `frontend/app/api/research/charts/[id]/route.test.ts`
- Create: `frontend/app/api/research/count/route.ts`, `frontend/app/api/research/count/route.test.ts`

**Interfaces:**
- `parseResearchQuery` supports ascendant, Moon sign/nakshatra, birth Mahadasha and repeatable `placement=Planet:sign:N|house:N`; default limit 20, numeric limits clamp to 1–50, malformed values/cursors reject 400.
- List returns neutral ids/labels, birth year/city, filters, `mine` and `nextCursor`; detail adds only reduced planets and birth lord. Count returns `{ count }` only.
- Export `RESEARCH_DAILY_DETAIL_CAP = 200`, `RESEARCH_DAILY_LIST_CAP = 300`.

- [ ] **Step 1: Write failing parser tests** for every valid filter, combined filters, paging, invalid enum/ranges/planets/cursors and hostile oversized/negative/non-numeric limits.
- [ ] **Step 2: Implement parser and run its tests to PASS.** Use parameterized Prisma filters, `placementKeys.hasEvery` and stable descending publication/id cursor order.
- [ ] **Step 3: Write failing route tests** for the full access matrix, no chart data for free/GENERAL/signed-out users, `mine` join without exposing its userId, matching/paging, removed-detail 404 and exact response allowlists without date/time/precision/coordinates/owner fields.
- [ ] **Step 4: Test daily UTC boundaries and 301st list/201st detail 429 responses, concurrent quota attempts and logging of successful calls only.** Implement count+log with a serializable transaction and bounded retry so concurrent requests cannot bypass the cap.
- [ ] **Step 5: Implement three GET-only routes and run all Research query/route tests plus `npx tsc --noEmit`.** Expected: PASS; no export or bulk route exists.

### Task 7: Kundli publication controls and edit feedback

**Files:**
- Create: `frontend/components/kundli/PublishChartControl.tsx`, `frontend/components/kundli/PublishChartControl.test.tsx`
- Modify: `frontend/app/dashboard/kundlis/page.tsx`, `frontend/app/dashboard/kundlis/[id]/page.tsx`, `frontend/components/kundli/KundliForm.tsx` and relevant tests

**Interfaces:**
- `PublishChartControl` receives kundli id, public status, resolved profile and whether new publishing is launched. It always renders Make private for an existing public chart, including GENERAL/HIDDEN states.
- POST body is exactly `{ consent: true, captionVersion: 1 }`; PATCH `unpublished: true` produces the spec notice.

- [ ] **Step 1: Write failing tests** for ASTROLOGER publish dialog, exact itemized caption, initially unchecked consent, disabled confirmation, double-click guard, success badge, private action and no publish control for GENERAL private charts.
- [ ] **Step 2: Add lifecycle UI tests** for GENERAL/HIDDEN owner Make private, non-launched private ASTROLOGER seeing no publish action, birth-edit notice and server errors leaving state truthful.
- [ ] **Step 3: Implement with existing dialog/button/feature primitives and accessible status announcements.** Parents derive `canPublish = profile === ASTROLOGER && researchLabMode === PREMIUM` without using Premium tier for publishing.
- [ ] **Step 4: Run controls, Kundli page/form and publish-route tests and `npx tsc --noEmit`.** Expected: PASS.

### Task 8: Research page, filters and reduced read-only chart view

**Files:**
- Create: `frontend/app/dashboard/research-lab/page.tsx`, `frontend/app/dashboard/research-lab/page.test.tsx`
- Create: `frontend/components/research/ResearchLab.tsx`, `ResearchFilters.tsx`, `PublicChartView.tsx`, `ResearchTeaser.tsx` and focused tests
- Modify: `frontend/lib/dashboard-tabs.ts`, `frontend/lib/user-profile.ts`, pinned registry/palette tests

**Interfaces:**
- Page is `/dashboard/research-lab`, PROFILE audience `astrologer`, tab feature `research_lab`.
- Free astrologers receive only server-fetched count + upgrade teaser; no list/detail request is made. Premium astrologers receive paged filters and a read-only North/South chart.
- Public rendering sets `showPlanetHoverDetails={false}` and displays only reduced planet columns plus `Birth Mahadasha: <lord>`; no balance, calendar periods or degree output.

- [ ] **Step 1: Write failing page/component tests** for sign-in/profile redirects, free count-only teaser without list fetch, premium filters/paging, own-chart marker, North/South toggle, no export and exact visible fields only.
- [ ] **Step 2: Test removed chart 404, daily 429, network and empty states, disabled/hidden modes and mobile layout.** Ensure chart hover has no fabricated degree.
- [ ] **Step 3: Implement page/components using server `getUserTier`, profile gate, FeatureGate and existing cards/buttons/forms.** Client responses are treated as untrusted and never extended from original kundli APIs.
- [ ] **Step 4: Update nav/profile/palette registrations deliberately and run focused plus registry tests.** Expected: PASS.

### Task 9: Admin moderation that survives the launch kill switch

**Files:**
- Create: `frontend/app/api/admin/public-charts/route.ts`, `frontend/app/api/admin/public-charts/route.test.ts`
- Create: `frontend/app/api/admin/public-charts/[id]/route.ts`, `frontend/app/api/admin/public-charts/[id]/route.test.ts`
- Create: `frontend/app/admin/(panel)/research-lab/page.tsx`, `frontend/app/admin/(panel)/research-lab/page.test.tsx`
- Modify: `frontend/app/admin/(panel)/layout.tsx` and its navigation test; do not import a navigation helper that only exists on the unmerged admin-cleanup branch.

**Interfaces:**
- Both routes use `requireAdminBackendToken`; DELETE passes the request for same-origin enforcement. Neither depends on `research_lab` mode.
- GET returns count, neutral recent items and admin-only audit metadata. DELETE records ADMIN_UNPUBLISH only when deleting an existing snapshot.

- [ ] **Step 1: Write failing tests** for 401-before-403, admin-UI-password gate, HIDDEN-mode read/delete access, no non-admin data, neutral item projection, idempotent unknown-404 and audit behavior.
- [ ] **Step 2: Implement routes/page and register the actual current admin navigation.** Page identifies the Feature flags screen as the launch/kill switch and retains moderation while hidden.
- [ ] **Step 3: Run admin route/page/layout tests and `npx tsc --noEmit`.** Expected: PASS.

### Task 10: Real-database verification, legal packet and launch gate

**Files:**
- Create: `docs/research-lab-legal-review.md`
- Modify: `docs/tasks.md`, `docs/ui-features-web.md`

- [ ] **Step 1: Run pre-check, `cd frontend && npx tsc --noEmit && npx jest --runInBand`; compare against the recorded baseline.** No new failure may be dismissed as pre-existing without evidence.
- [ ] **Step 2: Apply migration 0021 only to a disposable local/test PostgreSQL database, then exercise Prisma round trips and cascade behavior.** Never run Railway production migrations or one-off production commands under this task.
- [ ] **Step 3: Exercise the app with GENERAL, free ASTROLOGER, Premium ASTROLOGER and ADMIN test identities in an isolated environment.** Verify consent, reduced responses, free count-only view, direct API denials, city-failure refusal, filters/caps, every revocation path, HIDDEN kill switch and admin moderation. Record blocked account/provider/browser checks explicitly.
- [ ] **Step 4: Prepare the legal packet** with exact caption, reduced data matrix, audience/purpose, Nominatim disclosure, re-identification warning, snapshot lifecycle, consent version/migration rules, event/view-log identifiers and a proposed retention/deletion schedule, scraping controls, applicable-jurisdiction questions and named legal approval/sign-off fields. Mark it REVIEW REQUIRED; do not provide legal advice or invent approval.
- [ ] **Step 5: Update TASK-058 and surface/docs truthfully.** Keep `research_lab` HIDDEN; record subscription `expiresAt` parity, owner-profile-flip behavior, audit-log retention decision and all remaining manual launch requirements.
