# Task 10 Summary: Kundli Management — CRUD API Routes + UI

## What Was Implemented

Implemented full kundli CRUD via Next.js App Router API routes plus the kundli list/create/edit/detail pages, all gated by Auth.js v5's `auth()` session check established in Task 9.

- `GET /api/kundli` — returns kundlis scoped to `session.user.id` only.
- `POST /api/kundli` — validates the payload (name required; date of birth required + parseable; time of birth required + `HH:MM`; place of birth required, min 2 chars), best-effort geocodes the place via the FastAPI `POST /geocode` endpoint (Task 8), and creates the kundli owned by the authenticated user. Geocoding failure (network error, no results, non-2xx) does not block creation — `latitude`/`longitude` are simply left `null`, matching the plan's caching note ("Resolved coordinates stored... after first resolution").
- `GET /api/kundli/[id]` / `PATCH /api/kundli/[id]` / `DELETE /api/kundli/[id]` — all look up the kundli by id first: 404 if the row does not exist, 403 if it exists but `userId !== session.user.id`. `PATCH` re-geocodes only when `placeOfBirth` is actually changing, to avoid an unnecessary Nominatim call on every edit.
- `lib/api.ts` — `geocodePlace()`, a server-side-only helper wrapping the FastAPI `/geocode` call (`NEXT_PUBLIC_API_URL` base), used by both kundli routes.
- `lib/kundli-validation.ts` — `validateKundliInput()`, shared between the API routes (server-side enforcement) and `KundliForm` (client-side error messages), with a `partial` mode for `PATCH` so only the fields present in the request body are validated.
- `components/kundli/KundliForm.tsx` — client component shared by the create and edit pages; validates client-side, shows a "Saving..." loading state while the request is in flight, and redirects to `/dashboard/kundlis/[id]` on success (`router.push`).
- `components/kundli/KundliCard.tsx` — list-item card showing name, formatted date of birth + time, and place.
- `components/kundli/DeleteKundliButton.tsx` — client component with a `window.confirm` gate, used on the detail page (see Deviations — not in the task's file list).
- Pages: `app/dashboard/kundlis/page.tsx` (list), `app/dashboard/kundlis/new/page.tsx` (create form), `app/dashboard/kundlis/[id]/page.tsx` (detail — fields + "View Chart" button linking to the Task 12 chart route + Edit/Delete controls), `app/dashboard/kundlis/[id]/edit/page.tsx` (edit form, pre-filled from Prisma). All are Server Components that call `auth()` directly (redirect to `/signin` if unauthenticated) and query Prisma directly for reads, matching the pattern already established by `app/dashboard/page.tsx` in Task 9 — the middleware from Task 9 already redirects unauthenticated `/dashboard/*` requests, so these are defense-in-depth, same rationale as Task 9's dashboard page.
- Added a "My kundlis" link from `app/dashboard/page.tsx` to `/dashboard/kundlis` (small, in-scope navigation wiring).

The 5-kundli free-tier limit (requirements.md #4b/#28) and its 403 `kundli_limit_reached` response are explicitly scoped to Task 20 in the plan, not this task — not implemented here.

## Files Modified

- `frontend/app/api/kundli/route.ts` — NEW: `GET` (list, scoped to session user), `POST` (create, with geocoding)
- `frontend/app/api/kundli/[id]/route.ts` — NEW: `GET`/`PATCH`/`DELETE`, all with 404-vs-403 ownership enforcement
- `frontend/app/dashboard/kundlis/page.tsx` — NEW: kundli list page
- `frontend/app/dashboard/kundlis/new/page.tsx` — NEW: create form page
- `frontend/app/dashboard/kundlis/[id]/page.tsx` — NEW: detail page (fields, Edit link, Delete button, "View Chart" link)
- `frontend/app/dashboard/kundlis/[id]/edit/page.tsx` — NEW: edit form page
- `frontend/components/kundli/KundliForm.tsx` — NEW: shared create/edit form (client component)
- `frontend/components/kundli/KundliCard.tsx` — NEW: list-item card
- `frontend/lib/api.ts` — NEW: `geocodePlace()` FastAPI helper
- `frontend/lib/kundli-validation.ts` — NEW (additional file, not in task's list — see Deviations): `validateKundliInput()` shared validator
- `frontend/components/kundli/DeleteKundliButton.tsx` — NEW (additional file, not in task's list — see Deviations): client-side delete confirmation control
- `frontend/app/dashboard/page.tsx` — MODIFY: added a "My kundlis" nav link
- `frontend/app/api/kundli/route.test.ts` — NEW: Jest tests (auth gate, user-scoped list, validation, geocode success/failure paths)
- `frontend/app/api/kundli/[id]/route.test.ts` — NEW: Jest tests focused on ownership enforcement (403 vs 404 vs 200, and that `PATCH`/`DELETE` never touch the database when ownership fails)
- `frontend/jest.config.ts` — NEW: Jest config via `next/jest`, `testEnvironment: "node"` (see Deviations — Jest setup)
- `frontend/package.json` / `frontend/package-lock.json` — MODIFY: added `jest`, `@types/jest` devDependencies and a `test` script

## Verification

- Tests: passed — `npx jest` → 2 suites, 12 tests, all passing. Covers: 401 when unauthenticated (for `GET`/`POST` on the collection route and `GET` on the item route, asserting no Prisma calls happen first); the list query is scoped to `where: { userId: session.user.id }`; 422 + no `create()` call for invalid create payloads; successful create stores geocoded `lat`/`lng` and falls back to `null`/`null` when `geocodePlace` returns `null`; and the item-route ownership matrix — `GET`/`PATCH`/`DELETE` all return 403 (and skip `update()`/`delete()`) for a kundli owned by a different user, `GET` returns 404 for a genuinely missing id, and `GET` returns 200 for the owning user.
- Lint: skipped — no ESLint config exists in `frontend/` (confirmed no `.eslintrc*`/`eslint.config.*`, no `lint` script), consistent with Task 2 and Task 9 precedent.
- Typecheck: passed — `npx tsc --noEmit` reports 0 errors (after two fixes described in Deviations).
- Build: passed — `npm run build` compiles successfully; all new routes appear in the route manifest as dynamic (`ƒ`) routes: `/api/kundli`, `/api/kundli/[id]`, `/dashboard/kundlis`, `/dashboard/kundlis/[id]`, `/dashboard/kundlis/[id]/edit`, `/dashboard/kundlis/new`. `route.test.ts` files are correctly excluded from the route manifest (Next only recognizes the exact filename `route.ts`).

## Deviations

- **[auto-fix]**: No Jest/test runner existed in `frontend/` yet (confirmed no `jest.config.*`, no `jest` devDependency, no `test` script — consistent with Task 2's and Task 9's noted absence). This task's Testing spec explicitly requires Jest tests for the API route handlers, so installed `jest` + `@types/jest` and added `frontend/jest.config.ts` using Next's built-in `next/jest` helper (`testEnvironment: "node"`, since these are server route handlers, not React components — no jsdom/`@testing-library` needed for this task's scope) and a `test` script in `package.json`. This is scoped narrowly to what this task's Testing spec requires; it does not add a component-testing setup (jsdom, `@testing-library/react`) since no component tests were in scope here.
- **[auto-fix]**: `jest.MockedFunction<typeof auth>` failed to typecheck in both test files (`TS2345: Argument of type 'null' is not assignable to parameter of type 'never'`) because Auth.js v5's `auth` export is an overloaded function (no-arg session lookup vs. the middleware-wrapper call signature), and TS's `MockedFunction` picks up the wrong overload. Fixed by typing `mockedAuth` as `jest.Mock` instead (`auth as unknown as jest.Mock`) in both `app/api/kundli/route.test.ts` and `app/api/kundli/[id]/route.test.ts`. This is a test-file-only typing workaround; it does not affect the route handlers' own typing.
- **[auto-fix]**: `validateKundliInput`'s parameter was originally typed as `Record<string, unknown>`, which TypeScript rejects when called with a concrete interface type like `KundliInput` (`KundliForm.tsx`'s call site) because interfaces without an index signature aren't structurally assignable to `Record<string, unknown>` targets (`TS2345`). Fixed by widening the parameter to `unknown` and casting internally (`const input = (rawInput ?? {}) as Record<string, unknown>`) — this also makes the function marginally more defensive against malformed JSON bodies. Files: `frontend/lib/kundli-validation.ts`.
- **[auto-fix — additional files beyond the task's explicit list]**: Added two files not named in Task 10's file list:
  - `frontend/lib/kundli-validation.ts` — extracted so the exact same validation logic and error messages are shared between the server-side route handlers and the client-side `KundliForm`, rather than duplicating (and risking drift in) the rules for "name required", "valid date", "HH:MM time", "place ≥ 2 chars" across three places.
  - `frontend/components/kundli/DeleteKundliButton.tsx` — the task's Scope bullet calls out "delete confirmation" as covered UI, but no dedicated file was listed for it. Since the kundli detail page (`app/dashboard/kundlis/[id]/page.tsx`) is an `async` Server Component, the `"use client"` directive needed for the confirm-dialog + `fetch` DELETE call requires a separate client-component file — it cannot be inlined into the same file as the server component. This follows the same "additional file for an Auth.js/Next.js structural requirement" pattern documented in Task 9's summary for `auth.config.ts`.
  - Neither addition changes the approach described in the task — both are conventional, minimal support files for logic explicitly in scope (validation, delete confirmation).
- **[out-of-scope discovery]**: The kundli detail page's "View Chart" button links to `/dashboard/kundlis/[id]/chart`, which does not exist yet — it is built in Task 12 per the plan. This is expected sequencing (mirrors how Task 9's dashboard already existed before Task 10's pages did); not fixed here since building that route is explicitly Task 12's scope.
- **[out-of-scope discovery]**: The 5-kundli free-tier limit and its `kundli_limit_reached` 403 response (requirements.md #4b/#28) are explicitly assigned to Task 20 in the plan ("Add subscription-aware logic... `POST /kundli` checks the user's kundli count..."). Task 10's own acceptance criteria do not mention this limit. Not implemented here to avoid overlapping with Task 20's scope; noting it so Task 20's engineer knows `POST /api/kundli` currently has no limit check to build on top of.

## Fix Iteration 1

## Findings Addressed
- **Important — timezone-dependent DOB display bug** (`KundliCard.tsx:16-20`, `app/dashboard/kundlis/[id]/page.tsx:27-32`): `toLocaleDateString` was formatting a UTC-midnight `Date` (parsed from a date-only ISO string like `"1990-05-12"`) in the rendering server's local timezone, so any server running behind UTC displayed every user's date of birth one day earlier than entered/stored. Fixed by adding `timeZone: "UTC"` to both `toLocaleDateString` calls, pinning the display to the same UTC calendar date the string was parsed as. Verified with `TZ=America/New_York node -e "..."`: before the fix this printed "May 11, 1990" for input `"1990-05-12"`; after the fix it correctly prints "May 12, 1990".
- **Suggestion — missing happy-path tests for PATCH/DELETE**: Added two new tests to `app/api/kundli/[id]/route.test.ts`: "PATCH updates and returns 200 when the kundli belongs to the requesting user" (asserts `prisma.kundli.update` is called with the expected `where`/`data` and the response reflects the update) and "DELETE deletes and returns 204 when the kundli belongs to the requesting user" (asserts `prisma.kundli.delete` is called with the expected `where` and the response is a 204). These complement the existing 403 negative-path tests, so both PATCH and DELETE now have positive- and negative-path coverage, matching the coverage `GET` already had.
- **Suggestion — 404/403 vs. `notFound()` inconsistency**: Reconciled by documenting the choice rather than changing behavior (changing it would either leak resource-existence information at the page level or lose the API's ability to distinguish the two cases for API clients — an approach change, not a low-risk fix). Added a comment at each page-level ownership check (`app/dashboard/kundlis/[id]/page.tsx`, `app/dashboard/kundlis/[id]/edit/page.tsx`) explaining that the collapse to a single `notFound()` for both "missing" and "wrong owner" is a deliberate choice (no resource-existence leak to the browsing user), distinct from the API routes' deliberate 404-vs-403 split (so API clients can tell the two apart).

## Files Modified
- `frontend/components/kundli/KundliCard.tsx` — added `timeZone: "UTC"` to the `toLocaleDateString` call in `formatDate`
- `frontend/app/dashboard/kundlis/[id]/page.tsx` — added `timeZone: "UTC"` to the `toLocaleDateString` call for `formattedDob`; added a comment documenting the deliberate 404-vs-403-vs-`notFound()` collapse
- `frontend/app/dashboard/kundlis/[id]/edit/page.tsx` — added a comment documenting the same deliberate `notFound()` collapse (cross-referencing the detail page)
- `frontend/app/api/kundli/[id]/route.test.ts` — added two happy-path tests: PATCH success (200, `update()` called with expected args) and DELETE success (204, `delete()` called with expected args) when the requester owns the kundli

## Verification
- Tests: passed — `npx jest` → 2 suites, 14 tests, all passing (12 previously existing + 2 new happy-path tests for PATCH/DELETE).
- Lint: skipped — no ESLint config exists in `frontend/` (no `.eslintrc*`/`eslint.config.*`, no `lint` script), consistent with prior task precedent.
- Typecheck: passed — `npx tsc --noEmit` reports 0 errors.
- Build: passed — `npm run build` compiles successfully; all previously listed routes still appear correctly in the route manifest.
