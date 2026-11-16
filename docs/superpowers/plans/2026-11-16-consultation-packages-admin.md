# Admin-Configurable Consultation Packages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the admin portal add, edit, delete and reorder the consultation cards shown on `/contact-us` and the home page, with today's five cards as seeded defaults.

**Architecture:** New `consultation_packages` Postgres table (Prisma migration seeds the five cards). FastAPI admin-only CRUD + reorder, mirroring credit packs. Next proxy routes + an admin page. Public pages read the table via Prisma in server components and pass packages to `ContactConsultations` as a prop; the hardcoded array becomes an error-only fallback.

**Tech Stack:** Next.js App Router + Prisma 7 + Jest/RTL (frontend), FastAPI + SQLAlchemy async + pytest (backend).

**Spec:** `docs/superpowers/specs/2026-11-16-consultation-packages-admin-design.md`

## Global Constraints

- Do NOT `git commit` unless Prateek asks. If he does: repo is under `/Users/pdesai/Coding/Self/**`, so `git config user.email` must be `prateekdesai1990@gmail.com` (set repo-locally if not); never touch global config. Commit messages end with `Co-Authored-By: Claude Code <noreply@anthropic.com>`.
- Seeded card ids and prices (exact): `general-phone` 250, `deep-dive` 502, `marriage-compatibility` 502, `couple-analysis` 1006, `family-analysis` 2005. All other seed text is copied verbatim from `frontend/lib/contact-config.ts:63-139`.
- Contact email/phone/WhatsApp stay env-based. No hide toggle. No mobile changes.
- Style: Tailwind classes only, no inline styles, no new `any`, no `console.log`; follow the credit-packs files for structure.
- Column names are camelCase in the DB (`priceInr`, `sortOrder`, `createdAt`, `updatedAt`), table `consultation_packages`; Python/JSON fields are snake_case (`price_inr`, `sort_order`).

## Review Focus

1. Empty list: `/contact-us` and `/` render an empty state with no crash (no selected card, no `CONSULTATION_PACKAGES[0]` access). Tested in Tasks 4 and 5.
2. DB error falls back to the defaults, but an empty table does NOT. Tested in Task 4.
3. Invalid input: price negative/non-integer, blank title/duration/scope/summary, blank bullet lines (dropped) get rejected/cleaned. Tested in Task 2.
4. `?plan=<deleted-id>` falls back to the first card. Tested in Task 4.
5. Reorder with missing, extra or duplicate ids returns 400 and changes nothing. Tested in Task 2.

---

### Task 1: Table, Prisma model, seeded migration

**Files:**
- Modify: `frontend/prisma/schema.prisma` (add model after `CreditPack`, ~line 435)
- Create: `frontend/prisma/migrations/0018_consultation_packages/migration.sql`
- Test: `frontend/lib/consultation-packages-seed.test.ts`

**Interfaces:**
- Produces: Prisma model `ConsultationPackage` (`prisma.consultationPackage`): `id String @id`, `title String`, `priceInr Int`, `duration String`, `scope String`, `summary String`, `includes String[]`, `sortOrder Int`, `createdAt DateTime @default(now())`, `updatedAt DateTime @updatedAt`, `@@map("consultation_packages")`.

- [ ] **Step 1: Write failing test** `consultation-packages-seed.test.ts`: reads the migration SQL with `fs`, asserts for every entry of `CONSULTATION_PACKAGES` (from `@/lib/contact-config`) that the SQL contains its `id`, `title`, `summary`, each `includes` string, and that the INSERT lists prices in order `250, 502, 502, 1006, 2005` with `sortOrder` 0..4.
- [ ] **Step 2: Run** `cd frontend && npx jest lib/consultation-packages-seed.test.ts`. Expected: FAIL (file not found).
- [ ] **Step 3: Add the Prisma model and write `migration.sql`** following `0008_credit_packs/migration.sql` (CREATE TABLE with `includes TEXT[] NOT NULL`, then INSERT of the five rows, escaping `'` as `''`; titles contain `—` and `'` in "partners'").
- [ ] **Step 4: Run** the test (PASS), then `npx prisma validate && npx prisma generate`. Expected: valid schema, client generated.

### Task 2: Backend model, schemas, service, admin router

**Files:**
- Create: `backend/app/models/consultation_package.py`, `backend/app/schemas/consultation_package.py`, `backend/app/services/consultation_package_service.py`, `backend/app/routers/consultation_packages.py`
- Modify: `backend/app/models/__init__.py` (register), `backend/app/main.py` (`include_router`, next to line 127)
- Test: `backend/tests/test_consultation_packages.py` (conventions of `test_task_g_credit_packs.py`: `FakeDB`, `override_app_with_db`, `make_test_client`, `make_authenticated_user`)

**Interfaces:**
- Consumes: Task 1 table shape. `require_admin` imported from `app.routers.credit_packs`.
- Produces (HTTP, all ADMIN only, 401/403 otherwise):
  - `GET /admin/consultation-packages` → `list[ConsultationPackageResponse]` ordered by `sort_order`
  - `POST /admin/consultation-packages` body `ConsultationPackageCreate` → 201 response; server generates `id = "pkg-" + uuid4().hex[:8]` and `sort_order = max+1` (0 if empty)
  - `PATCH /admin/consultation-packages/{id}` body `ConsultationPackageUpdate` (all optional) → response; 404 `{"error": "package_not_found"}`
  - `DELETE /admin/consultation-packages/{id}` → 204; 404 as above
  - `PUT /admin/consultation-packages/order` body `{"ids": list[str]}` → full ordered list; 400 `{"error": "invalid_order"}` unless `ids` is exactly the set of existing ids with no duplicates
- Schemas: `ConsultationPackageCreate(title, price_inr: int ge=0, duration, scope, summary: str min_length=1 after strip, includes: list[str])`; a validator strips each `includes` entry and drops blanks. `ConsultationPackageResponse` adds `id, sort_order, created_at, updated_at` (`from_attributes`).
- Service: `list_packages(db)`, `get_package(db, id)`, `create_package(db, data)`, `update_package(db, pkg, data)`, `delete_package(db, pkg)`, `reorder_packages(db, ids) -> list | None` (None when ids invalid, nothing written).

- [ ] **Step 1: Write failing tests**: 401 and 403 on each route; admin list returns rows in order; POST 201 returns `id` starting `pkg-` and `sort_order` one above the current max; POST 422 for `price_inr=-1`, `price_inr=250.5`, and blank `title`; POST drops `["  ", "Call", ""]` to `["Call"]`; PATCH `{"price_inr": 275}` changes only price; PATCH/DELETE unknown id 404; DELETE 204; PUT order success reassigns `sort_order` 0..n-1 in the given order; PUT order 400 for a missing id, an extra id, and a duplicate id, with no commit.
- [ ] **Step 2: Run** `cd backend && pytest tests/test_consultation_packages.py -v`. Expected: FAIL (import errors).
- [ ] **Step 3: Implement** the model (mirror `models/credit_pack.py`; `includes` is `ARRAY(String)`), schemas, service, router (mirror `routers/credit_packs.py`; declare `PUT /order` before `PATCH /{id}`), and register both.
- [ ] **Step 4: Run** the new tests (PASS), then `pytest tests/test_task_g_credit_packs.py tests/test_admin.py -q` to confirm no regression.

### Task 3: Next admin proxy routes

**Files:**
- Create: `frontend/app/api/admin/consultation-packages/route.ts` (GET, POST), `.../[id]/route.ts` (PATCH, DELETE), `.../order/route.ts` (PUT), plus `route.test.ts` beside each
- Create: `frontend/types/consultation-package.ts` exporting `AdminConsultationPackage { id; title; price_inr; duration; scope; summary; includes: string[]; sort_order; created_at; updated_at }`

**Interfaces:**
- Consumes: Task 2 endpoints. Pattern: copy `app/api/admin/credit-packs/route.ts` and `[id]/route.ts` (`requireAdminBackendToken`, 502 `upstream_unreachable`, 400 `invalid_json`).
- Produces: same paths under `/api/admin/consultation-packages`, same status codes passed through.

- [ ] **Step 1: Write failing tests** (copy the mocking scaffold from `app/api/admin/credit-packs/route.test.ts`): each handler returns 401/403 without an admin session and does not call `fetch`; forwards method, body and `Authorization: Bearer <token>` to `${API_BASE_URL}/admin/consultation-packages[...]`; returns 502 when fetch throws; DELETE passes a `204` upstream through as a 204 with an empty body.
- [ ] **Step 2: Run** `npx jest app/api/admin/consultation-packages`. Expected: FAIL.
- [ ] **Step 3: Implement** the three route files. DELETE must return `new NextResponse(null, { status: 204 })` when upstream is 204, since `NextResponse.json(null, {status: 204})` throws.
- [ ] **Step 4: Run** the tests (PASS).

### Task 4: Public loader + `ContactConsultations` takes packages as a prop

**Files:**
- Create: `frontend/lib/consultation-packages-server.ts`, `frontend/lib/consultation-packages-server.test.ts`
- Modify: `frontend/components/contact/ContactConsultations.tsx`, `frontend/components/contact/ContactConsultations.test.tsx`

**Interfaces:**
- Consumes: `prisma` from `@/lib/prisma`; `ConsultationPackage`, `CONSULTATION_PACKAGES` from `@/lib/contact-config`.
- Produces: `loadConsultationPackages(): Promise<ConsultationPackage[]>`: rows ordered by `sortOrder`, mapped with `index = String(position + 1).padStart(2, "0")`; on a thrown error returns `CONSULTATION_PACKAGES`; an empty table returns `[]`. `ContactConsultations` gains prop `packages?: ConsultationPackage[]` (default `CONSULTATION_PACKAGES`, so existing tests keep passing).

- [ ] **Step 1: Write failing tests.** Loader (mock `@/lib/prisma`): maps rows and pads indexes (`"01"`, `"02"`); prisma rejecting returns exactly the defaults; empty findMany returns `[]`. Component: with `packages=[{id:"a", title:"Chat", priceInr:275, ...}]` renders `₹275` and the WhatsApp href contains `Chat (₹275)` encoded; with `packages=[]` renders the text "No consultation sessions are available right now" plus the contact channels card and does not throw; `initialPackageId="deleted-id"` selects the first card.
- [ ] **Step 2: Run** `npx jest lib/consultation-packages-server components/contact`. Expected: FAIL.
- [ ] **Step 3: Implement** the loader (server-only file; do not import it from client code) and update the component: use `packages` in place of `CONSULTATION_PACKAGES`, `selectedPackage` may be `undefined`, and the booking panel and menu list render only when it exists, otherwise the empty state.
- [ ] **Step 4: Run** the tests (PASS), including the unchanged existing component tests.

### Task 5: Wire `/contact-us` and the home page

**Files:**
- Modify: `frontend/app/contact-us/page.tsx`, `frontend/app/page.tsx` (lines 5-25 and the card map at ~222)
- Test: extend an existing page test if one exists for these pages; otherwise add `frontend/app/contact-us/page.test.tsx`

**Interfaces:**
- Consumes: `loadConsultationPackages()` from Task 4 and `ContactConsultations`' `packages` prop.

- [ ] **Step 1: Write failing tests** (mock `@/lib/consultation-packages-server` and `@/lib/feature-flags-server`): contact-us page passes loaded packages to `ContactConsultations`; home page renders one `/contact-us?plan=<id>` link per loaded package, shows `₹275` after the loader returns a 275 price, and with `[]` renders without throwing and without a default WhatsApp link to a package.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.** `await loadConsultationPackages()` in both server components. In `app/page.tsx`, build `defaultWhatsAppUrl` from the first loaded package; when the list is empty use `https://wa.me/${contactInfo.whatsappDigits}` with no text, and render the empty state instead of the card list.
- [ ] **Step 4: Run** the tests (PASS), then `npx tsc --noEmit` for the changed files' types.

### Task 6: Admin page and nav entry

**Files:**
- Create: `frontend/app/admin/(panel)/consultation-packages/page.tsx`, `frontend/app/admin/(panel)/consultation-packages/page.test.tsx`
- Modify: `frontend/app/admin/(panel)/layout.tsx` (`NAV_LINKS`: add `{ href: "/admin/consultation-packages", label: "Consultations" }` after Credit Packs)

**Interfaces:**
- Consumes: Task 3 routes and `AdminConsultationPackage`. UI structure follows `credit-packs/page.tsx` (client component, `SectionHeading`, `inputClass`, load/error states).
- Produces: page default export `AdminConsultationPackagesPage` with test ids: `package-row-<id>`, `package-title-<id>`, `package-price-<id>`, `package-save-<id>`, `package-delete-<id>`, `package-delete-confirm-<id>`, `package-move-up-<id>`, `package-move-down-<id>`, `package-add-toggle`, `package-new-title`, `package-new-price`, `package-new-duration`, `package-new-scope`, `package-new-summary`, `package-new-includes`, `package-new-submit`.

- [ ] **Step 1: Write failing tests** (copy fetch-mock scaffold from `credit-packs/page.test.tsx`): loads and renders rows from `GET /api/admin/consultation-packages` with load-error text "Failed to load consultation packages."; editing price 250 to 275 and clicking save sends `PATCH /api/admin/consultation-packages/general-phone` with a body containing `price_inr: 275` and shows the new value; delete needs two clicks (delete then confirm) and only the confirm sends `DELETE`, after which the row is gone; a failed delete keeps the row and shows an error; add form posts `{title, price_inr, duration, scope, summary, includes}` with `includes` split on newlines and blanks removed, then the new row appears; move-down on the first row sends `PUT /api/admin/consultation-packages/order` with the swapped id order; the first row's move-up and last row's move-down are disabled.
- [ ] **Step 2: Run** `npx jest "app/admin/(panel)/consultation-packages"`. Expected: FAIL.
- [ ] **Step 3: Implement.** Each row has editable fields (includes as a textarea, one bullet per line) and Save, Delete (inline two-step confirm naming the card), and up/down buttons. Add form is collapsed behind a toggle and requires all of title/duration/scope/summary plus an integer price >= 0. Optimistic update only after a successful response.
- [ ] **Step 4: Run** the page test and `npx jest app/admin/layout-structure.test.ts` (nav list may be asserted). Expected: PASS.

### Task 7: Full verification

- [ ] **Step 1:** `cd frontend && npx jest && npx tsc --noEmit && npm run lint`, and `cd backend && pytest -q`. Expected: all green (report any failure that was already failing on `main`).
- [ ] **Step 2:** Apply the migration to a local DB (`npx prisma migrate deploy`), start backend and frontend, sign in to `/admin`, change "General Consultation on Phone" 250 to 275, add a card, delete a card, reorder; confirm `/contact-us` and `/` reflect each change and the WhatsApp link shows the new price. Report what was and wasn't exercised in the browser.
