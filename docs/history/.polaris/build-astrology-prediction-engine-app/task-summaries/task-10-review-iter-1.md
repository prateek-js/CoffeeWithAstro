## Verdict
REQUEST_CHANGES

## Summary
Reviewed commit 8c5bf2f (Task 10: kundli CRUD API routes + management UI). The API routes, validation, and ownership-enforcement logic are solid and all eight acceptance criteria are met; the Jest setup and the two additional support files (`lib/kundli-validation.ts`, `components/kundli/DeleteKundliButton.tsx`) are correctly scoped auto-fixes, consistent with the precedent set in Task 9's review for `auth.config.ts`. The one real bug is a timezone-dependent date-of-birth display defect in `KundliCard.tsx` and the detail page — `toLocaleDateString` is called without pinning to UTC on a UTC-midnight `Date`, which will render the wrong day whenever the rendering server's local timezone is behind UTC. For an astrology product where the birth date is the single most load-bearing piece of user input, this is worth fixing before merge rather than deferring.

## Verification
- Tests: PASS — `npx jest` → 2 suites, 12 tests, all passing (reran independently).
- Lint: NOT_RUN — no ESLint config in `frontend/` (confirmed no `.eslintrc*`/`eslint.config.*`, no `lint` script), consistent with Task 2/Task 9 precedent.
- Typecheck: PASS — `npx tsc --noEmit` reports 0 errors.
- Build: PASS — `npm run build` compiles successfully; `/api/kundli`, `/api/kundli/[id]`, `/dashboard/kundlis`, `/dashboard/kundlis/[id]`, `/dashboard/kundlis/[id]/edit`, `/dashboard/kundlis/new` all appear as dynamic routes; `route.test.ts` files correctly excluded from the manifest.

## Requirements Check
- [x] `POST /api/kundli` creates a kundli owned by the authenticated user; geocodes and stores lat/lng on success — `frontend/app/api/kundli/route.ts:27-73`, tested.
- [x] `GET /api/kundli` returns only the authenticated user's kundlis — `frontend/app/api/kundli/route.ts:12-22`, `where: { userId: session.user.id }`, tested.
- [x] `PATCH /api/kundli/[id]` updates if owned, 403 otherwise — `frontend/app/api/kundli/[id]/route.ts:43-95`, tested (403 path only, see Suggestions).
- [x] `DELETE /api/kundli/[id]` deletes if owned, 403 otherwise — `frontend/app/api/kundli/[id]/route.ts:110-129`, tested (403 path only, see Suggestions).
- [x] Kundli list page displays name, DOB, place — `frontend/app/dashboard/kundlis/page.tsx` + `KundliCard.tsx` (DOB display has a bug, see Important).
- [x] Create form validates name/DOB/time(HH:MM)/place(≥2 chars) — `frontend/lib/kundli-validation.ts`, shared by route handlers and `KundliForm`.
- [x] Create form shows loading state, redirects to detail page on success — `frontend/components/kundli/KundliForm.tsx:37-63` ("Saving..." + `router.push`).
- [x] Detail page shows fields + "View Chart" button — `frontend/app/dashboard/kundlis/[id]/page.tsx:56-79`.
- [x] Testing spec honored: `frontend/app/api/kundli/route.test.ts` and `frontend/app/api/kundli/[id]/route.test.ts` assert ownership enforcement (403 for a kundli owned by another user, on `GET`/`PATCH`/`DELETE`, with explicit assertions that `update()`/`delete()` are never called) plus 401/404 boundary cases.

## Findings

### Critical
None.

### Important
- **`frontend/components/kundli/KundliCard.tsx:16-20`, `frontend/app/dashboard/kundlis/[id]/page.tsx:27-32`**: `formatDate`/`formattedDob` call `dob.toLocaleDateString("en-US", { year, month, day })` on a `Date` built from a date-only ISO string (e.g. `"1990-05-12"`), which JS parses as UTC midnight. `toLocaleDateString` without a `timeZone` option formats in whatever timezone the *rendering* environment (these are Server Components, so the Node process) is set to. Verified: `TZ=America/New_York node -e "new Date('1990-05-12').toLocaleDateString('en-US', {...})"` prints **"May 11, 1990"** — one day off from the stored/entered date. Any deployment or local dev environment running in a timezone behind UTC will display every user's date of birth one day earlier than what they entered and than what is stored in Postgres. This doesn't corrupt the underlying data (the edit form's pre-fill in `app/dashboard/kundlis/[id]/edit/page.tsx` uses `.toISOString().slice(0,10)`, which is timezone-safe and round-trips correctly), but the two *display* surfaces (list card, detail page) are wrong. For a product where the birth date is the core input driving chart computation, showing users the wrong DOB back is a real correctness bug, not cosmetic. Fix: pass `{ timeZone: "UTC", ... }` to both `toLocaleDateString` calls (or construct the display string from the UTC year/month/day components directly).

### Suggestions
- **`frontend/app/api/kundli/[id]/route.test.ts`**: The ownership-enforcement suite is thorough for the negative case (403 for `GET`/`PATCH`/`DELETE` on another user's kundli, with `update()`/`delete()` asserted as never called; 404 for a genuinely missing id; 401 before any DB access) but has no test asserting the *positive* path for `PATCH`/`DELETE` — that a user's own kundli is actually updated/deleted successfully (only `GET` has a 200-for-owner case). The task's Testing spec is specifically about ownership enforcement, so this doesn't block, but it leaves the "does PATCH/DELETE actually work when it should" behavior unverified by the test suite.
- **`frontend/app/api/kundli/[id]/route.ts:76-80`**: Re-geocoding triggers on any string-inequality between the trimmed new `placeOfBirth` and the stored value, so a whitespace-only or case-only edit (e.g. "Bengaluru" → "bengaluru") re-hits Nominatim unnecessarily. Minor, given geocoding is already best-effort and rate-limit-tolerant.
- **`frontend/components/kundli/DeleteKundliButton.tsx:18-20`**: Uses a blocking `window.confirm()` for delete confirmation. Functionally correct and matches the task's minimal "delete confirmation" scope, but is untestable via Jest/RTL and is the kind of pattern that typically gets replaced by an in-app modal later — worth keeping in mind if Task 12+ introduces a shared modal component.
- **API routes vs. pages inconsistency**: The API routes (`app/api/kundli/[id]/route.ts`) distinguish 404 (missing) from 403 (wrong owner), while the page-level ownership checks (`app/dashboard/kundlis/[id]/page.tsx`, `.../edit/page.tsx`) collapse both cases to a uniform `notFound()`. Not a bug — the page-level behavior is arguably the safer of the two (no resource-existence leak) — but worth being a deliberate, documented choice rather than an incidental difference, since a future task extending these pages might assume the two layers behave the same way.

Relevant files reviewed: `frontend/app/api/kundli/route.ts`, `frontend/app/api/kundli/[id]/route.ts`, `frontend/app/api/kundli/route.test.ts`, `frontend/app/api/kundli/[id]/route.test.ts`, `frontend/lib/api.ts`, `frontend/lib/kundli-validation.ts`, `frontend/components/kundli/KundliForm.tsx`, `frontend/components/kundli/KundliCard.tsx`, `frontend/components/kundli/DeleteKundliButton.tsx`, `frontend/app/dashboard/kundlis/page.tsx`, `frontend/app/dashboard/kundlis/new/page.tsx`, `frontend/app/dashboard/kundlis/[id]/page.tsx`, `frontend/app/dashboard/kundlis/[id]/edit/page.tsx`, `frontend/app/dashboard/page.tsx`, `frontend/jest.config.ts`, `frontend/package.json`, `frontend/auth.ts`, `frontend/auth.config.ts`, `frontend/middleware.ts`, `frontend/prisma/schema.prisma`, `frontend/tsconfig.json`.
