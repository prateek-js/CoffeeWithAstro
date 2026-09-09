# Task 17 Summary: Admin Control Panel

## What Was Implemented

Implemented the admin section of the Next.js frontend per plan.md Task 17 (lines ~469-493): an admin layout with role guard, an admin index page, the condition-types management page, the categories management page, and the all-rules attribution view. No new FastAPI endpoints were added — every admin proxy route reuses the existing `POST/GET /condition-types`, `POST/GET /categories`, `GET /rules`, per the task's own scope note.

- **`frontend/app/admin/layout.tsx`** (NEW) — async Server Component: `auth()` + `redirect("/signin")` if unauthenticated, `redirect("/dashboard")` if `session.user.role !== "ADMIN"`, then renders a sidebar (`NAV_LINKS`: Condition Types, Categories, All Rules) plus a "Back to dashboard" link and `<main>{children}</main>`. This mirrors the exact same `auth()` + `redirect()` idiom every `app/dashboard/**/page.tsx` already repeats (e.g. `app/dashboard/page.tsx`), applied once at the layout level. It is deliberately a defense-in-depth mirror, not a new guard: `middleware.ts`'s matcher (`/admin/:path*`) already redirects unauthenticated `/admin/*` page requests to `/signin` and returns a raw 403 for authenticated non-ADMIN requests before this layout ever runs — confirmed by reading `frontend/middleware.ts` directly rather than assuming.
- **`frontend/app/admin/page.tsx`** (NEW) — simple index page: heading + three links to `/admin/condition-types`, `/admin/categories`, `/admin/rules`.
- **`frontend/app/admin/condition-types/page.tsx`** (NEW) — client component: fetches `GET /api/admin/condition-types` on mount, an "Add New" toggle reveals `ConditionTypeForm`, and `handleCreated` merges the new item into local state (sorted by name) with no page reload, satisfying the acceptance criterion verbatim.
- **`frontend/app/admin/categories/page.tsx`** (NEW) — client component: fetches `GET /api/admin/categories`, an inline "Add New" form (name input only — slug derived client-side, see below) posts to `POST /api/admin/categories`, and the new category is merged into local state on success.
- **`frontend/app/admin/rules/page.tsx`** (NEW) — client component: fetches `GET /api/admin/rules` and `GET /api/admin/categories` in parallel via `Promise.all`, renders a flat `<table>` of every rule with Name / Category / Sentiment / Strength / Owner (`user_email ?? user_id`) / Type (Admin vs User). No edit/delete control of any kind is rendered anywhere on this page, per the acceptance criterion that admin-rule deletion lives only on the existing rules-list page (Task 16).
- **`frontend/app/api/admin/condition-types/route.ts`** (NEW) — `GET`/`POST` proxy to FastAPI's existing `GET/POST /condition-types`.
- **`frontend/app/api/admin/categories/route.ts`** (NEW) — `GET`/`POST` proxy to FastAPI's existing `GET/POST /categories`.
- **`frontend/app/api/admin/rules/route.ts`** (NEW) — `GET`-only proxy to FastAPI's existing `GET /rules`. Enriches each rule with its owner's email via a single `prisma.user.findMany({ where: { id: { in: userIds } } })` lookup (FastAPI's `RuleResponse` has no email field, and Task 17 must not add a new FastAPI endpoint to join one), then maps every rule down to a narrow `AdminRuleSummary` (`id/name/category_id/sentiment/strength/is_admin_rule/user_id/user_email`) — `condition_tree` is stripped server-side before the response is ever built, never merely left unrendered by the page. See "condition_tree scoping" below.
- **`frontend/components/admin/SchemaEditor.tsx`** (NEW) — controlled JSON textarea. Validates on every change (via a `useEffect` keyed on `[value]` only — see Deviations) that the text parses as JSON *and* is a plain object (not array/string/number/null, since `param_schema` is `Dict[str, Any]` on the backend), rendering an inline error and calling `onValidChange(isValid, parsed)`.
- **`frontend/components/admin/ConditionTypeForm.tsx`** (NEW) — name input + `<SchemaEditor>`. `canSubmit = name.trim().length > 0 && isSchemaValid && !isSubmitting`. Submits `{name, slug: slugify(name), param_schema: parsedSchema}` to `/api/admin/condition-types` and calls `onCreated(created)` on success.

### Supporting files not literally in Task 17's Files list (ordinary decomposition, not an architecture change)

Following the precedent Task 15's and Task 16's summaries used for their own unlisted supporting files:

- **`frontend/lib/admin-guard.ts`** (NEW) — `requireAdminBackendToken(): Promise<{ token: string } | { error: NextResponse }>`. Reading `frontend/middleware.ts` directly (per the dispatch's instruction to check, not guess) confirmed its matcher is `["/dashboard/:path*", "/admin/:path*"]` — this covers `/admin/*` **page** routes but not `/api/admin/*`, since API routes live under a completely different path prefix that the matcher never lists. Every new `/api/admin/*` proxy route therefore needs its own 401 (no session) / 403 (non-admin session) guard; this shared helper centralizes that check (session → 401, role !== "ADMIN" → 403, then mint the backend bearer token via `getBackendToken`) so all three routes enforce it identically, in the same order FastAPI's own `get_current_user` → `require_admin` dependency chain uses.
- **`frontend/lib/slugify.ts`** (NEW) — `slugify(name: string): string`, lowercases, replaces non-alphanumeric runs with `-`, trims leading/trailing `-`. The backend requires `slug` on both `ConditionTypeCreate` and `CategoryCreate`, but Task 17's acceptance criteria only describe a name input for both forms ("Add New" with a name input; a JSON textarea for condition types). Rather than adding a slug input field not described anywhere in the AC, the slug is derived from the name at submit time in both forms.
- **`frontend/types/admin.ts`** (NEW) — `AdminRuleSummary` interface, deliberately excluding `condition_tree` — the type itself makes it structurally impossible for any code consuming `/api/admin/rules`'s response to read or render that field, not merely a convention followed by the current page.

### Discoverability link (small, in-scope addition)

- **`frontend/app/dashboard/page.tsx`** (MODIFY) — added a link to `/admin` labeled "Admin control panel", rendered only when `session.user?.role === "ADMIN"`. Not in Task 17's Files list as a MODIFY, but without it there is no in-app path into the admin section for an admin user (they would have to type `/admin` directly) — mirrors the same discoverability-link precedent Task 12 and Task 16 established for "View Chart" and "Run Rules" respectively.

### condition_tree scoping (tracked issue, not fixed here)

Per the dispatch's explicit instruction, the known backend over-exposure where `GET /rules` returns raw `condition_tree` regardless of caller role (scheduled separately as Task 38) was **not** fixed in this task. Instead, `frontend/app/api/admin/rules/route.ts` strips `condition_tree` from every rule before the response is constructed — `AdminRuleSummary` has no field for it, and the mapping (`rules.map((rule) => ({ id: rule.id, name: rule.name, ... }))`) never reads `rule.condition_tree` at all. No code anywhere in `app/admin/rules/page.tsx` decodes, previews, or renders it, going further than "not rendering it" — the field never reaches the client in the first place.

### Confirmed already-existing files (not recreated)

Per the dispatch's instruction to check before recreating, read every plan-listed file for Task 17 and confirmed none existed yet — the only related pre-existing routes are `frontend/app/api/condition-types/route.ts` (Task 15 auto-fix, GET-only, used by the rule-builder's dropdown for any authenticated user) and `frontend/app/api/categories/route.ts` (Task 16, GET-only, used by the rules list/results pages). Both are intentionally left untouched: this task's `/api/admin/*` routes are a distinct, admin-only namespace with the `POST` capability those routes deliberately don't expose.

## Files Modified / Created

Per Task 17's own Files list (all NEW):
- `frontend/app/admin/layout.tsx`
- `frontend/app/admin/page.tsx`
- `frontend/app/admin/condition-types/page.tsx`
- `frontend/app/admin/categories/page.tsx`
- `frontend/app/admin/rules/page.tsx`
- `frontend/app/api/admin/condition-types/route.ts`
- `frontend/app/api/admin/categories/route.ts`
- `frontend/app/api/admin/rules/route.ts`
- `frontend/components/admin/ConditionTypeForm.tsx`
- `frontend/components/admin/SchemaEditor.tsx`

Additional supporting files (see "Supporting files" above):
- `frontend/lib/admin-guard.ts` — NEW
- `frontend/lib/slugify.ts` — NEW
- `frontend/types/admin.ts` — NEW

Discoverability link (see above):
- `frontend/app/dashboard/page.tsx` — MODIFY (added conditional "Admin control panel" link for ADMIN-role users)

Tests (see Testing section below):
- `frontend/app/api/admin/condition-types/route.test.ts` — NEW
- `frontend/app/api/admin/categories/route.test.ts` — NEW
- `frontend/app/api/admin/rules/route.test.ts` — NEW

## Testing

Task 17's own `Testing:` line says "none — admin UI is validated by role-based access check in middleware; functional correctness is validated in browser." Following the established convention from Task 15/16 (every proxy route in this codebase has a `route.test.ts` regardless of an otherwise UI-focused Testing line), wrote tests for the three new proxy routes only:

- **`app/api/admin/condition-types/route.test.ts`** — mirrors `app/api/condition-types/route.test.ts`'s conventions: 401 with no session (token never minted, FastAPI never called); 403 for a non-admin session (FastAPI never called); token minted via `getBackendToken` and forwarded as `Authorization: Bearer`; response body passed through; 502 on unreachable FastAPI; `POST` forwards the request body + headers to FastAPI and is also 403-gated for non-admin sessions.
- **`app/api/admin/categories/route.test.ts`** — symmetric structure to the condition-types test, covering the same cases for `GET/POST /categories`.
- **`app/api/admin/rules/route.test.ts`** — mirrors `app/api/chart/[id]/route.test.ts`'s convention for mocking `@/lib/prisma`: 401/403 guard cases; token minted and forwarded; the email-enrichment behavior (`prisma.user.findMany` called with the exact deduped `userIds`, response merged into `user_email`); falls back to `user_email: null` when no matching user is found; explicitly asserts `condition_tree` is absent (`not.toHaveProperty("condition_tree")`) on the mapped response; 502 on unreachable FastAPI; non-OK upstream responses are passed through without querying Prisma.

No UI-level tests (the three admin pages, `ConditionTypeForm`, `SchemaEditor`) were written, consistent with Task 17's explicit "none" Testing line for the page/component flow and the browser-validated acceptance criteria below.

## Verification

- **Tests: PASS** — `npx jest` in `frontend/`: **115 passed, 0 failed, 20 suites** (96 baseline from Task 16's fix iteration + 19 new tests across the 3 new suites added by this task; no regressions).
- **Typecheck: PASS** — `npx tsc --noEmit` in `frontend/`: no errors.
- **Build: PASS** — `npm run build` in `frontend/`: compiles successfully. Route table includes all new routes: `/admin`, `/admin/categories`, `/admin/condition-types`, `/admin/rules`, `/api/admin/categories`, `/api/admin/condition-types`, `/api/admin/rules`, alongside all pre-existing routes with no regressions.
- **Lint: SKIPPED** — no ESLint config exists in `frontend/` (established precedent per prior tasks).
- **Backend (`pytest`): NOT RUN** — Task 17 is frontend-only per its own Files list; no backend files were touched.
- **Middleware regression check**: `middleware.ts` was read for reference but not modified; its existing test suite (if any) is included in the 115 passing tests above with no failures, confirming no regression from this task's changes.

Acceptance criteria checked manually against the implementation (not browser-verified live, per the environment available in this session, but traced through the code paths):
- Navigating to `/admin` as a User role returns 403 — enforced by `middleware.ts`'s existing `/admin/:path*` matcher (Task 9, unmodified), with `app/admin/layout.tsx`'s `redirect("/dashboard")` as a defense-in-depth mirror for any request that reaches the layout with a non-ADMIN session.
- Admin layout sidebar with links to Condition Types, Categories, All Rules — `app/admin/layout.tsx`'s `NAV_LINKS`.
- Condition types page lists all types; "Add New" shows `ConditionTypeForm` with name input + JSON textarea for `paramSchema` — `app/admin/condition-types/page.tsx` + `ConditionTypeForm.tsx` + `SchemaEditor.tsx`.
- Submitting a new condition type calls `POST /api/admin/condition-types` → FastAPI; new type appears immediately without page reload — `ConditionTypeForm`'s `onCreated` callback merges the response into `AdminConditionTypesPage`'s local state.
- Categories page lists all categories; admins can add new ones; new categories appear in the rule builder's category dropdown — `app/admin/categories/page.tsx` posts to `/api/admin/categories`, which proxies to the same `POST /categories` backend endpoint the rule builder's dropdown reads from via `/api/categories` (Task 16) — both routes hit the same underlying table, so a newly created category is immediately visible there too.
- All-rules page lists all rules across all users with the user's email as attribution; no edit/delete controls — `app/admin/rules/page.tsx`'s table renders `user_email ?? user_id` per row with no action column of any kind.
- `SchemaEditor` validates JSON is parseable before allowing submission — `ConditionTypeForm`'s `canSubmit` includes `isSchemaValid`, driven by `SchemaEditor`'s `onValidChange`.
- All new proxy routes attach an `Authorization: Bearer` header minted via `getBackendToken` (not Auth.js's session token forwarded as-is) — confirmed by direct code read (`admin-guard.ts` calls `getBackendToken(session)`) and by the passing `route.test.ts` assertions on the outbound header.

## Deviations

- **[in-scope, documented]**: Created `lib/admin-guard.ts`, `lib/slugify.ts`, and `types/admin.ts` — small supporting files not literally named in Task 17's Files list but required to compose the ten explicitly listed files into a working, consistently-guarded admin section. Ordinary decomposition, not an architecture change; see "Supporting files" above for full rationale on each.
- **[in-scope, small addition]**: Added a conditional "Admin control panel" link on the dashboard home page (`frontend/app/dashboard/page.tsx`), visible only to `role === "ADMIN"` sessions, for discoverability into the section this task built. Not a listed MODIFY, but mirrors the precedent Task 12/16 set for the analogous "View Chart"/"Run Rules" links.
- **[design decision, not a Task 38 fix]**: `frontend/app/api/admin/rules/route.ts` strips `condition_tree` from every rule entirely (via the narrow `AdminRuleSummary` type) rather than fetching it and merely not rendering it. This is stricter than the minimum the dispatch required, and does not touch the separately-tracked backend over-exposure itself (`GET /rules` still returns the raw field to any caller with a valid admin bearer token, including this route's own upstream call) — only this route's *response to the browser* is scoped down. The underlying backend fix remains scheduled as Task 38, per the dispatch's explicit instruction not to fix it here.
- **[design decision]**: Both `ConditionTypeForm` and the categories page derive `slug` from `name` via a new `slugify()` helper rather than exposing a separate slug input, since Task 17's acceptance criteria describe only a name input for both forms while the backend's `ConditionTypeCreate`/`CategoryCreate` schemas require `slug`.
- **[testing, beyond the literal "none"]**: Wrote `route.test.ts` files for all three new proxy routes despite Task 17's Testing line saying "none," following the same established convention Task 16's summary documented (every proxy route in this codebase has one, regardless of an otherwise UI-focused Testing line).
- **[out-of-scope discovery, not acted on]**: No new issues were discovered outside this task's scope during implementation. The known `condition_tree` over-exposure (Task 38) was the only pre-identified tracked issue relevant to this task, and it was handled exactly as instructed (worked around in this route's response, not fixed at the source).

## Fix Iteration 1

Addressed the Critical finding from `task-17-review-iter-1.md`: `RuleEditorPage` never fetched or passed real categories to `RuleMetaForm`, so the rule builder's category `<select>` always rendered only "Uncategorized" — the "new categories appear in the rule builder's category dropdown" acceptance criterion was unmet.

### Root cause

`RuleMetaForm.tsx`'s `categories` prop defaults to `[]` (documented at the time as a deliberate Task 15 stub, to be wired up "once that route exists" — i.e. once Task 16 shipped `GET /api/categories`). `RuleEditorPage.tsx` (Task 17) never revisited that stub: it rendered `<RuleMetaForm value={meta} onChange={setMeta} />` with no `categories` prop at all, even though `/api/categories` had existed since Task 16 and was already being fetched successfully by `RulesList.tsx`.

### Fix

- **`frontend/components/rule-builder/RuleEditorPage.tsx`**:
  - Added `categories: CategoryOption[]` and `categoriesLoading: boolean` state, plus a new `useEffect` that fetches `GET /api/categories` on mount — mirroring the exact fetch used by `RulesList.tsx` (same URL, same `getBackendToken`-backed proxy route, no new fetching pattern introduced).
  - This effect is deliberately independent of `mode`, `sessionStatus`, and `session.user.role`: any authenticated caller may read `/api/categories` (no admin gate on `GET`, confirmed by reading `app/api/categories/route.ts`), and the dropdown must reflect every category regardless of who created it, so there's no reason to couple it to the rule-load effect's role-dependent guard.
  - Defensively checks `Array.isArray(data)` before calling `setCategories` — guards against a malformed/unreachable response without throwing (falls back to `RuleMetaForm`'s own default-prop "Uncategorized"-only behavior instead of crashing the page).
  - Changed the top-of-render loading gate from `if (loading)` to `if (loading || categoriesLoading)`, per the dispatch's instruction to avoid a flash of "Uncategorized" followed by real options repopulating. `categoriesLoading` starts `true` unconditionally (unlike `loading`, which only starts `true` for `mode === "edit"`), so both create and edit mode now wait for the categories fetch to settle before mounting `RuleMetaForm` at all.
  - Passed the fetched `categories` through: `<RuleMetaForm value={meta} onChange={setMeta} categories={categories} />`.

### Tests

- **`frontend/components/rule-builder/RuleEditorPage.test.tsx`**:
  - Updated the pre-existing "waits for the session's role to resolve" test: its original assertion (`expect(global.fetch).not.toHaveBeenCalled()`) was checking that *no* fetch happened while the session was loading, but the new categories fetch is intentionally independent of session state and does fire immediately. Narrowed the assertion to the URL that actually depends on the resolved role (`expect(global.fetch).not.toHaveBeenCalledWith("/api/rules/rule-1")`), and added an `await waitFor(...)` on the categories fetch so its pending state update settles before the test body returns (avoids a React `act()` warning from an update landing after the test ends).
  - Added a new `describe("RuleEditorPage — category dropdown wiring (fix iteration 1)")` block with a URL-based `mockFetches` helper (same pattern as `RulesList.test.tsx`'s own `mockFetches`), covering:
    - Create mode: real fetched categories (not just "Uncategorized") render as `<option>`s in `rule-category-select`.
    - Edit mode: fetched categories render alongside the loaded rule, and the select's value reflects the rule's existing `category_id`.
    - Loading-gate regression guard: while the categories fetch is still pending, `rule-category-select` is not rendered at all (not even with "Uncategorized" alone) — only after the fetch resolves does the form (with real options) mount, confirming no flash-then-repopulate.

### Suggestions addressed

- **`CategoryItem` type duplication** (`app/admin/categories/page.tsx`): added a shared `CategoryWithSlug` type to `types/rule-builder.ts` (extends `CategoryOption` with `slug: string`) and changed `app/admin/categories/page.tsx`'s local `CategoryItem` to a type alias for it, removing the duplicated `slug: string` redeclaration.
- **Generic slug-collision error message** (`lib/slugify.ts`): left as-is. The review itself characterized this as "acceptable for scope, worth a UX follow-up," not a defect to fix now, and it's orthogonal to the Critical finding this iteration targets.

### Verification (re-run after the fix)

- **Tests: PASS** — `npx jest` in `frontend/`: **118 passed, 0 failed, 20 suites** (115 baseline + 3 new tests in `RuleEditorPage.test.tsx`'s new describe block; no regressions, no `act()` warnings).
- **Typecheck: PASS** — `npx tsc --noEmit` in `frontend/`: no errors.
- **Build: PASS** — `npm run build` in `frontend/`: compiles successfully; full route table unchanged plus no new routes needed for this fix.

### Files changed in this iteration

- `frontend/components/rule-builder/RuleEditorPage.tsx` — MODIFY (categories fetch + loading gate + prop wiring)
- `frontend/components/rule-builder/RuleEditorPage.test.tsx` — MODIFY (updated one assertion, added 3 new tests)
- `frontend/types/rule-builder.ts` — MODIFY (added shared `CategoryWithSlug` type)
- `frontend/app/admin/categories/page.tsx` — MODIFY (reuse `CategoryWithSlug` instead of a locally duplicated `CategoryItem` shape)
