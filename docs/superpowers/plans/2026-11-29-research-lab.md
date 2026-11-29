# Research Lab (public charts), Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let any astrologer publish a kundli as an anonymized public chart (with a consent caption), and let Premium astrologers browse and filter those charts read-only in a Research Lab.

**Architecture:** Publishing copies an allowlisted, anonymized snapshot into a separate `public_charts` table; viewers only ever read that table. All access rules are enforced in the Next API routes (Prisma-direct, like the admin routes) through one access helper. The existing kundli and chart ownership checks are not touched.

**Tech Stack:** Next.js 15 route handlers, Prisma + PostgreSQL, Auth.js session via `resolveSession`, jest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-11-29-research-lab-and-audience-ladder-design.md`. Ledger: TASK-058 in `docs/tasks.md`.

**Branch:** implement on a new branch from `main` (suggest `feat/research-lab`), not on `docs/feature-designs`.

## Global Constraints

- Work in `Coding/Self/CoffeeWithAstro` (personal git identity). Never touch global git config.
- **Publish:** ASTROLOGER profile and kundli owner only, any tier. **Un-publish:** the owner at any time regardless of profile (revoking consent must never be blocked, for example after an admin flips the user to GENERAL), plus admins.
- **Browse and detail:** ASTROLOGER profile **and** PREMIUM tier. **Count:** ASTROLOGER profile, any tier, returns a number only. A GENERAL user, a signed-out visitor, and a free astrologer get no chart data. An admin with a GENERAL profile is refused by the research API too; admins moderate through the admin routes.
- Tier is resolved exactly as the backend does it (`subscription_service.get_subscription_tier`): admin role gives PREMIUM; otherwise the subscription row's `tier`; no row means FREE. The backend does not check `expiresAt`; mirror it and record the gap in the ledger rather than inventing a rule.
- The snapshot is built from an allowlist. A viewer never receives a name, email, user id, kundli id, coordinates, or any free-text field. Place is city level. Chart labels are neutral ("Chart A7F3").
- Existing endpoints stay owner-only exactly as hardened; no existing route learns about public charts, except `PATCH /api/kundli/[id]` which un-publishes on a birth-data change and `GET /api/kundli` which adds a boolean `isPublic` for the owner.
- Caption text (version 1): "Making this chart public means it will be visible to Premium astrologers on CoffeeWithAstro for research purposes. Your name and the owner's name are never shown." plus the checkbox "I confirm the person this chart belongs to has agreed to this." Consent is stored with the caption version.
- Editing birth date, time, place or coordinates on a public kundli un-publishes it and says so; a name-only edit does not. Deleting the kundli or account removes the public chart (database cascade).
- No export, download, bulk or "all" route. List page size at most 50. Daily caps are counted from `research_view_logs`: `RESEARCH_DAILY_DETAIL_CAP = 200` detail views and `RESEARCH_DAILY_LIST_CAP = 300` list requests per user, tunable constants; over the cap returns 429.
- Flag `research_lab`: when `HIDDEN` or `DISABLED`, the research API and the publish route also refuse (kill switch for personal data), not only the UI. Shipped default is **`HIDDEN`** (a deliberate change from the spec's PREMIUM default, so nothing goes live before the legal review of the caption); an admin sets it to PREMIUM after that review.
- Tailwind and tokens only, no `any`, no new `console.log`. Run `/pre-check` and `tsc` before pushing. Frontend jest has 6 known pre-existing failures; no new ones.

## Review Focus

- Publishing the same kundli twice, or two requests racing: one row, one event per real change, no duplicate error shown to the user.
- A name-only edit must not un-publish; a latitude or longitude change must; the PATCH response says when it un-published.
- Hostile list queries: `limit=100000`, negative or non-numeric cursor, unknown filter values, many filters at once: clamped or rejected with 400, never a 500 or a full dump.
- A chart is un-published while another astrologer has its detail page open: the next request is a clean 404 and the page shows "no longer public".
- An owner who was flipped to GENERAL after publishing: can still un-publish; their charts stay visible to Premium astrologers until they do (owner's choice), and the ledger notes it.

---

### Task 1: Schema and migration

**Files:**
- Modify: `frontend/prisma/schema.prisma`
- Create: `frontend/prisma/migrations/<next number>_public_charts/migration.sql` (0021 at the time of writing; use the next free number)
- Test: `frontend/lib/public-chart-schema.test.ts`

**Interfaces:**
- Produces (Prisma models):
```prisma
model PublicChart {
  id String @id @default(cuid()); kundliId String @unique; publishedAt DateTime @default(now()); captionVersion Int
  birthDate DateTime @db.Date; birthTime String; placeCity String
  ascSignIndex Int; moonSignIndex Int; moonNakshatraIndex Int; mahadashaLord String
  planets Json; dashaSummary Json; placementKeys String[]
  kundli Kundli @relation(fields: [kundliId], references: [id], onDelete: Cascade)
  @@index([ascSignIndex]) @@index([moonSignIndex]) @@index([moonNakshatraIndex]) @@index([mahadashaLord])
  @@index([placementKeys], type: Gin) @@map("public_charts")
}
model PublicChartEvent { id String @id @default(cuid()); userId String; kundliId String; action String; captionVersion Int?; createdAt DateTime @default(now()); @@index([createdAt]) @@map("public_chart_events") }   // no foreign keys, survives deletion
model ResearchViewLog { id String @id @default(cuid()); userId String; kind String; publicChartId String?; createdAt DateTime @default(now()); @@index([userId, createdAt]) @@map("research_view_logs") }
```
  `Kundli` gains `publicChart PublicChart?`. `action` is one of `PUBLISH`, `UNPUBLISH`, `AUTO_UNPUBLISH`, `ADMIN_UNPUBLISH`; `kind` is `list` or `detail`.

- [ ] **Step 1: Write a failing schema test** that reads `schema.prisma` and asserts the `PublicChart.kundli` relation has `onDelete: Cascade`, `kundliId` is `@unique`, and `PublicChartEvent` has no `@relation`.
- [ ] **Step 2: Run to confirm failure.** `cd frontend && npx jest lib/public-chart-schema.test.ts`; expected FAIL.
- [ ] **Step 3: Edit the schema; generate the SQL** with `prisma migrate diff` between the previous and new schema and save it as the migration, as migrations 0019 and 0020 were; run `npx prisma generate`. It is not applied locally; the Vercel build applies it via `scripts/migrate-deploy.js`.
- [ ] **Step 4: Run the test to confirm pass; `npx tsc --noEmit`.**
- [ ] **Step 5: Commit.** `git add frontend/prisma frontend/lib/public-chart-schema.test.ts && git commit -m "feat(research): public chart tables and migration"`

### Task 2: Caption, anonymizer and city level

**Files:**
- Create: `frontend/lib/public-chart-caption.ts`, `frontend/lib/public-chart.ts`
- Test: `frontend/lib/public-chart.test.ts`

**Interfaces:**
- Consumes: `ChartData`, `ChartPlanet` (`types/chart.ts`); `summaryFromBackendTree`/`DashaSummary` if the Chart Lab plan has landed, otherwise read `chart.dashas[0].lord` directly.
- Produces:
```ts
export const CAPTION_VERSION = 1;
export const CAPTION_TEXT: string;      // exact text in Global Constraints
export const CONSENT_LABEL: string;
export interface PublicPlanet { name: string; signIndex: number; house: number; nakshatraIndex: number; pada: number; retrograde: boolean; degreeInSign: number }
export interface PublicChartSnapshot { birthDate: Date; birthTime: string; placeCity: string; ascSignIndex: number; moonSignIndex: number; moonNakshatraIndex: number; mahadashaLord: string; planets: PublicPlanet[]; dashaSummary: unknown; placementKeys: string[] }
export function buildPublicSnapshot(input: { kundli: { dateOfBirth: Date; timeOfBirth: string; placeOfBirth: string }; chart: ChartData }): PublicChartSnapshot
export function toCityLevel(place: string): string
export function chartLabel(publicChartId: string): string      // "Chart A7F3": stable, 4 hex characters from a hash of the id
```
  `placementKeys` has `"<Planet>:sign:<signIndex>"` and `"<Planet>:house:<house>"` for every planet.

- [ ] **Step 1: Write failing tests:** `buildPublicSnapshot` output keys equal the allowlist exactly (sorted `Object.keys`); `JSON.stringify(snapshot)` does not contain the kundli's name, id, latitude or longitude (build the input from a chart that contains them); `placementKeys` for Saturn in sign 6, house 7 contains `"Saturn:sign:6"` and `"Saturn:house:7"`; `toCityLevel("Andheri West, Mumbai, Maharashtra, 400058, India")` is `"Mumbai, India"`, `toCityLevel("Mumbai, India")` is `"Mumbai, India"`, `toCityLevel("Paris")` is `"Paris"`, and a postcode-only or empty segment is never returned; `chartLabel` is stable across calls and differs for different ids.
- [ ] **Step 2: Run to confirm failure.** `cd frontend && npx jest lib/public-chart.test.ts`; expected FAIL.
- [ ] **Step 3: Implement.** `toCityLevel`: split on commas, trim, drop empty and digits-only segments, then return the segment before the region plus the last segment when there are 4 or more, else the segments joined; keep the rule inside this one function so it can be tuned.
- [ ] **Step 4: Run to confirm pass; commit.** `git add frontend/lib && git commit -m "feat(research): consent caption and anonymizing snapshot builder"`

### Task 3: Access helpers

**Files:**
- Create: `frontend/lib/subscription-tier-server.ts`, `frontend/lib/research-access.ts`
- Test: `frontend/lib/subscription-tier-server.test.ts`, `frontend/lib/research-access.test.ts`

**Interfaces:**
- Consumes: `resolveSession(request)`, `prisma`, `loadFeatureModes` (`lib/feature-flags-server.ts`), `defaultProfileFor` (`lib/user-profile.ts`).
- Produces:
```ts
export async function getUserTier(userId: string, role: string): Promise<"FREE" | "PREMIUM">
export type ResearchDenial = "unauthorized" | "astrologer_profile_required" | "premium_required" | "feature_disabled";
export type ResearchAccess = { ok: true; userId: string; role: string } | { ok: false; status: 401 | 403; reason: ResearchDenial };
export async function resolveResearchAccess(request: Request, level: "browse" | "count" | "publish"): Promise<ResearchAccess>
```
  `browse` needs ASTROLOGER and PREMIUM; `count` and `publish` need ASTROLOGER only; every level refuses when the `research_lab` flag is `HIDDEN` or `DISABLED`.

- [ ] **Step 1: Write failing tests** for `getUserTier` (admin gives PREMIUM; PREMIUM row; FREE row; no row gives FREE) and for `resolveResearchAccess` across this matrix at every level: signed out (401), GENERAL free, GENERAL premium, free astrologer, premium astrologer, admin with ASTROLOGER profile, admin with GENERAL profile (refused), and the flag HIDDEN/DISABLED (403 `feature_disabled`). Assert exact `status` and `reason`.
- [ ] **Step 2: Run to confirm failure; implement;** read `profileType` from the database row, not the session token (as `lib/profile-guard.ts` explains).
- [ ] **Step 3: Run to confirm pass; commit.** `git add frontend/lib && git commit -m "feat(research): server-side tier and research access helpers"`

### Task 4: Publish and un-publish routes

**Files:**
- Create: `frontend/app/api/kundli/[id]/publish/route.ts`
- Modify: `frontend/lib/feature-flags.ts` (add `research_lab`, `defaultMode: "HIDDEN"`, group "Features", `platforms: ["web"]`, a note that it exposes personal data)
- Test: `frontend/app/api/kundli/[id]/publish/route.test.ts`, `frontend/lib/feature-flags.test.ts` (pinned flag list)

**Interfaces:**
- Consumes: `resolveResearchAccess(request, "publish")`, `buildPublicSnapshot`, `CAPTION_VERSION`, `getBackendToken`, `decryptChartPayload`, `attachHouseNumbers`, `assertSameOrigin`.
- Produces: `POST /api/kundli/[id]/publish` body `{ consent: true, captionVersion: number }` returns `{ publicChartId, label }`; `DELETE /api/kundli/[id]/publish` returns 204. Both write a `PublicChartEvent`.

- [ ] **Step 1: Write failing tests:** cross-origin gives 403; signed out 401; GENERAL profile 403 on POST but **allowed on DELETE for the owner**; non-owner gets 404 for an unknown kundli and 403 for someone else's (same ordering as `app/api/kundli/[id]/route.ts`); `consent` missing or not exactly `true` gives 422 and creates nothing; `captionVersion` different from `CAPTION_VERSION` gives 409; success upserts exactly one `PublicChart` (a second POST updates rather than duplicating) and writes a `PUBLISH` event; the stored row contains no name or coordinates; DELETE removes the row and writes `UNPUBLISH`; DELETE of an unpublished kundli is idempotent (204); an unreachable backend returns 502 and writes nothing; the route is refused when the flag is HIDDEN.
- [ ] **Step 2: Run to confirm failure; implement** (fetch `GET {API}/chart/{id}` server-side with the backend token, decrypt with the kundli id, build the snapshot, upsert on `kundliId`).
- [ ] **Step 3: Add the flag and update the pinned flag tests; run all three test files; expected PASS.**
- [ ] **Step 4: Commit.** `git add frontend && git commit -m "feat(research): publish and un-publish routes behind the research_lab flag"`

### Task 5: Lifecycle: un-publish on birth-data edit, `isPublic` flag for owners

**Files:**
- Modify: `frontend/app/api/kundli/[id]/route.ts` (PATCH), `frontend/app/api/kundli/route.ts` (GET)
- Test: `frontend/app/api/kundli/[id]/route.test.ts`, `frontend/app/api/kundli/route.test.ts`

**Interfaces:**
- Produces: PATCH response gains `unpublished: boolean`; GET list items gain `isPublic: boolean` (from `publicChart`), for the owner's own kundlis only.

- [ ] **Step 1: Write failing tests:** a PATCH changing `dateOfBirth`, `timeOfBirth`, `placeOfBirth`, `latitude` or `longitude` on a public kundli deletes the `PublicChart` and writes `AUTO_UNPUBLISH` in the same transaction and returns `unpublished: true`; a PATCH changing only `name` leaves it public and returns `unpublished: false`; a PATCH on a private kundli returns `unpublished: false`; GET `/api/kundli` returns `isPublic` true only for kundlis with a public chart; existing tests in both files still pass untouched.
- [ ] **Step 2: Run to confirm failure; implement** inside the existing handlers without changing their ownership checks.
- [ ] **Step 3: Run both test files to confirm pass; commit.** `git add frontend && git commit -m "feat(research): un-publish on birth-data edit and expose isPublic to owners"`

### Task 6: Research API (list, detail, count)

**Files:**
- Create: `frontend/app/api/research/charts/route.ts`, `frontend/app/api/research/charts/[id]/route.ts`, `frontend/app/api/research/count/route.ts`, `frontend/lib/research-query.ts`
- Test: `frontend/lib/research-query.test.ts`, `frontend/app/api/research/charts/route.test.ts`, `frontend/app/api/research/charts/[id]/route.test.ts`, `frontend/app/api/research/count/route.test.ts`

**Interfaces:**
- Consumes: `resolveResearchAccess`, `chartLabel`, Prisma models from Task 1.
- Produces:
```ts
export interface ResearchFilters { ascSign?: number; moonSign?: number; moonNakshatra?: number; dashaLord?: string; placements?: { planet: string; sign?: number; house?: number }[] }
export function parseResearchQuery(searchParams: URLSearchParams): { filters: ResearchFilters; limit: number; cursor?: string } | { error: string }
export interface ResearchListItem { id: string; label: string; birthDate: string; birthTime: string; placeCity: string; ascSignIndex: number; moonSignIndex: number; moonNakshatraIndex: number; mahadashaLord: string; mine: boolean }
export const RESEARCH_DAILY_DETAIL_CAP = 200; export const RESEARCH_DAILY_LIST_CAP = 300;
// GET /api/research/charts -> { items: ResearchListItem[]; nextCursor: string | null }
// GET /api/research/charts/[id] -> ResearchListItem & { planets: PublicPlanet[]; dashaSummary: unknown }
// GET /api/research/count -> { count: number }
```
  `mine` is true when the chart's kundli belongs to the caller (checked by a join that never returns the owner's id).

- [ ] **Step 1: Write failing `parseResearchQuery` tests:** defaults (`limit` 20), clamps `limit` to 1-50, rejects non-numeric or out-of-range signs (0-11), nakshatras (0-26), houses (1-12), unknown planet names, and a malformed cursor, each returning `{ error }`; accepts `placement=Saturn:sign:6` and `placement=Moon:house:2` (repeatable).
- [ ] **Step 2: Implement `parseResearchQuery`; run its test.**
- [ ] **Step 3: Write failing route tests:** each principal in the access matrix gets the right 401/403 with no data; filters return the right fixtures (each filter alone and combined, using `hasEvery` on `placementKeys`); paging returns `nextCursor` and then null; the response JSON never contains `kundliId`, `userId`, `name`, `latitude` or `longitude` (assert on `JSON.stringify`); detail for an unknown or un-published id is 404; the 201st detail view of a user in a day is 429 and the 301st list request is 429; each successful call writes a `ResearchViewLog` row; the count route returns only `{ count }` for a free astrologer; there is no route for export or bulk (assert the route modules export only `GET`).
- [ ] **Step 4: Implement the three routes;** run their tests.
- [ ] **Step 5: Commit.** `git add frontend && git commit -m "feat(research): list, detail and count API with server-side access checks"`

### Task 7: Publish control on kundlis

**Files:**
- Create: `frontend/components/kundli/PublishChartControl.tsx`
- Modify: the kundli list page and the kundli detail page (find them under `frontend/app/dashboard/kundlis/`), and the kundli edit flow's save handler to show the un-publish notice
- Test: `frontend/components/kundli/PublishChartControl.test.tsx`

**Interfaces:**
- Consumes: `CAPTION_TEXT`, `CONSENT_LABEL`, `CAPTION_VERSION`, `useProfile` from `components/profile/ProfileProvider.tsx`, the publish routes.
- Produces: `export function PublishChartControl(props: { kundliId: string; isPublic: boolean; onChange(isPublic: boolean): void }): JSX.Element | null`; a "Public" badge component used in the list.

- [ ] **Step 1: Write failing tests:** renders nothing for a GENERAL profile unless the kundli is already public (then only "Make private"); for an ASTROLOGER, "Make public for research" opens a dialog with the exact caption and an unchecked checkbox; the confirm button stays disabled until the box is checked; confirming POSTs `{ consent: true, captionVersion: 1 }` once even on a double click and shows the badge; "Make private" DELETEs and removes the badge; a PATCH response with `unpublished: true` shows "Edited birth details, so this chart is no longer public".
- [ ] **Step 2: Run to confirm failure; implement; run to confirm pass.**
- [ ] **Step 3: Commit.** `git add frontend && git commit -m "feat(research): publish control, badge and un-publish notice on kundlis"`

### Task 8: Research Lab page

**Files:**
- Create: `frontend/app/dashboard/research-lab/page.tsx`, `frontend/components/research/ResearchLab.tsx`, `frontend/components/research/ResearchFilters.tsx`, `frontend/components/research/PublicChartView.tsx`, `frontend/components/research/ResearchTeaser.tsx`
- Modify: `frontend/lib/dashboard-tabs.ts`, `frontend/lib/user-profile.ts`
- Test: component tests next to each file, `frontend/app/dashboard/research-lab/page.test.tsx`, plus the pinned `user-profile.test.ts`, `dashboard-tabs.test.ts`, `command-palette.test.ts`

**Interfaces:**
- Consumes: the research API (Task 6), `getUserTier`, `NorthIndianChart`/`SouthIndianChart`, `ChartLabResult`'s planet table pattern if available.
- Produces: tab `{ name: "Research Lab", href: "/dashboard/research-lab", feature: "research_lab" }`; registry entry `{ href: "/dashboard/research-lab", label: "Research Lab", audience: "astrologer", description }`; `export function ResearchTeaser(props: { count: number }): JSX.Element`.

- [ ] **Step 1: Write failing tests:** the page redirects a GENERAL profile to `/dashboard` (registry gate) and a signed-out user to sign-in; a free astrologer sees `ResearchTeaser` with the count and an upgrade link and **no chart data was fetched** (assert the list route was not called); a Premium astrologer sees the list with filters (ascendant, Moon sign, Moon nakshatra, running Mahadasha lord, planet in sign or house), paging, and opening a chart shows the read-only North/South view, planet table and dasha; own charts show a "Yours" marker; a 404 on detail shows "This chart is no longer public"; a 429 shows the daily limit message; the filters never expose export controls.
- [ ] **Step 2: Run to confirm failure; implement the page and components;** the page decides teaser versus lab from `getUserTier`, and the flag.
- [ ] **Step 3: Update the registry, tabs and pinned tests deliberately; run all; expected PASS.**
- [ ] **Step 4: Commit.** `git add frontend && git commit -m "feat(research): Research Lab page with Premium list and free teaser"`

### Task 9: Admin moderation

**Files:**
- Create: `frontend/app/api/admin/public-charts/route.ts`, `frontend/app/api/admin/public-charts/[id]/route.ts`, `frontend/app/admin/(panel)/research-lab/page.tsx`
- Test: route tests and `frontend/app/admin/(panel)/research-lab/page.test.tsx`

**Interfaces:**
- Consumes: the admin guard chain used by the other `/api/admin/*` routes (same-origin, session, ADMIN role, admin UI password session; read `lib/admin-guard.ts` and one existing admin route first).
- Produces: `GET /api/admin/public-charts` returns `{ count, items: { id, label, publishedAt }[], events: { action, createdAt }[] }` (no owner identity beyond what the audit needs: event rows carry `userId` and `kundliId` for admins only); `DELETE /api/admin/public-charts/[id]` removes the chart and writes `ADMIN_UNPUBLISH`.

- [ ] **Step 1: Write failing tests:** the guard order matches the other admin routes (401 before 403); a non-admin gets nothing; GET returns the count, recent items and events; DELETE removes the row and writes an `ADMIN_UNPUBLISH` event; DELETE of an unknown id is 404; the page shows the count, a list with an Unpublish button, and a note that the kill switch is the `research_lab` flag in Feature flags.
- [ ] **Step 2: Run to confirm failure; implement; run to confirm pass.**
- [ ] **Step 3: Commit.** `git add frontend && git commit -m "feat(research): admin moderation of public charts"`

### Task 10: Verification, launch gate, ledger

**Files:**
- Modify: `docs/tasks.md`, `docs/ui-features-web.md`

- [ ] **Step 1: Quality gates.** `/pre-check`, `cd frontend && npx tsc --noEmit && npx jest` (only the 6 known failures).
- [ ] **Step 2: End-to-end check in a browser** with four accounts (GENERAL, free astrologer, Premium astrologer, admin) and the flag set to PREMIUM locally: publish with and without the consent box, list and filter as the Premium astrologer, confirm the free astrologer sees only the count, confirm the GENERAL account cannot reach the page or the API (call the API directly with that session), edit a public kundli's birth time and see it un-publish, unpublish as a GENERAL owner, unpublish as admin. Confirm no response contains a name, email or id of the owner.
- [ ] **Step 3: Launch gate.** Leave the shipped default `HIDDEN`. Record in the ledger that the caption wording and the data shown need a legal review (for example India's DPDP Act 2023, and GDPR if you have users in Europe) before an admin sets the flag to PREMIUM; note the `expiresAt` gap in tier resolution and the owner-flipped-to-GENERAL behaviour.
- [ ] **Step 4: Ledger and docs.** Update TASK-058 and add the new pages and routes to `docs/ui-features-web.md`.
- [ ] **Step 5: Commit and push the branch.**
```bash
git add docs/tasks.md docs/ui-features-web.md
git commit -m "docs(research): ledger and surface inventory for Research Lab"
git push -u origin HEAD
```
