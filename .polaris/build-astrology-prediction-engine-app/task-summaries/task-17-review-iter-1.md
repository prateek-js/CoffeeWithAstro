# Task 17 Review — Iteration 1

## Verdict
REQUEST_CHANGES

## Summary
Reviewed commit `363ca49` (Task 17: Admin Control Panel) against `plan.md` lines 469-493 and the engineer's own task summary. The locked backend-call pattern, the `admin-guard.ts` gap-closing claim, and the `condition_tree` stripping claim all check out correctly, and all verification numbers (115 tests / 20 suites / tsc clean / build clean / 17-file diff) are accurate. However, one explicit acceptance criterion — "new categories appear in the rule builder's category dropdown" — is not met: the rule builder never fetches or passes categories to the dropdown at all, so it always shows only "Uncategorized" regardless of what exists in the database. The task summary's claim that this works "by construction" is false and was not actually verified by the implementer.

## Verification
- Tests: PASS — `npx jest` in `frontend/`: 115 passed, 0 failed, 20 suites (matches claimed counts exactly)
- Lint: NOT_RUN — no ESLint config exists in `frontend/`
- Typecheck: PASS — `npx tsc --noEmit`: no errors
- Build: PASS — `npm run build`: compiles successfully; route table includes `/admin`, `/admin/categories`, `/admin/condition-types`, `/admin/rules`, `/api/admin/categories`, `/api/admin/condition-types`, `/api/admin/rules`

## Requirements Check
- [x] Navigating to `/admin` as a User role returns 403 — `frontend/middleware.ts:27-29` + `app/admin/layout.tsx:36-38` defense-in-depth mirror
- [x] Admin layout sidebar with links to Condition Types, Categories, All Rules
- [x] Condition types page: list + "Add New" form; new type appears without reload
- [ ] **Categories page: new categories appear in the rule builder's category dropdown — UNMET.** See Critical finding below.
- [x] All-rules page lists every rule across all users with owner email attribution, no edit/delete controls
- [x] `SchemaEditor` validates JSON is parseable before allowing submission

## Findings

### Critical
- **`frontend/components/rule-builder/RuleEditorPage.tsx:194`**: `<RuleMetaForm value={meta} onChange={setMeta} />` never passes a `categories` prop. `RuleMetaForm.tsx:26` defaults `categories = []`, so the rule builder's category `<select>` always shows only "Uncategorized" — no category, whether pre-existing or newly created via this task's `/admin/categories` page, ever appears there. `GET /api/categories` already exists since Task 16 and is fetched successfully elsewhere (`RulesList`), so wiring it into `RuleEditorPage`/`RuleMetaForm` was straightforward and squarely in scope. The task summary's claim that this AC is satisfied "by construction" was not actually checked against `RuleEditorPage.tsx` and is false. This is a directly-listed, explicit acceptance criterion for Task 17 and it is unambiguously unmet.

### Important
None beyond the above.

### Suggestions
- `frontend/app/admin/categories/page.tsx:9`: `CategoryItem` locally redeclares `slug: string` rather than reusing a shared `CategoryResponse` shape from `types/rule-builder.ts` — minor duplication.
- `frontend/lib/slugify.ts:14-16`: slug collisions surface only as a generic "Failed to create..." message with no indication of why — acceptable for scope, worth a UX follow-up.

## Additional Verification Notes
- Bearer-token pattern (Task 11/Amendment 2): confirmed all three new routes call `requireAdminBackendToken()` → `getBackendToken(session)`, never forwarding Auth.js's session cookie.
- `admin-guard.ts` gap claim: confirmed via `middleware.ts:33` matcher `["/dashboard/:path*", "/admin/:path*"]` — does not cover `/api/admin/*`. `admin-guard.ts:32-38` performs a real role check against the real session, matching the `"ADMIN"` string literal used consistently elsewhere — no case-sensitivity/enum bug.
- `condition_tree` stripping: confirmed real in `app/api/admin/rules/route.ts:74-83` (`AdminRuleSummary` mapping never reads `condition_tree`), asserted by `route.test.ts:124`. Backend `backend/app/routers/rules.py` untouched — Task 38 correctly left alone.
- Diff scope: `git diff 363ca49^ 363ca49 --stat` — exactly the 17 claimed files, 1445 insertions, 0 deletions, no `backend/` touches.

## Relevant Files
`frontend/components/rule-builder/RuleEditorPage.tsx`, `frontend/components/rule-builder/RuleMetaForm.tsx`, `frontend/app/admin/categories/page.tsx`, `frontend/app/api/admin/rules/route.ts`, `frontend/lib/admin-guard.ts`, `frontend/middleware.ts`, `task-17-summary.md`.
