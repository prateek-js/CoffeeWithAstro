# Task 16 Summary: Rules List + Evaluation Results UI

## What Was Implemented

Implemented the rules list page, the "Run Rules" flow for a kundli, and the evaluation results display per plan.md Task 16 (lines 441-465).

- **`frontend/app/api/evaluate/route.ts`** (NEW) — `POST /api/evaluate`, proxying to FastAPI's `POST /evaluate`. Mints its bearer token via `getBackendToken(session)` (never forwards Auth.js's own session cookie), returning 401 immediately with no token minted and no FastAPI call if there is no session. Applies a local kundli-ownership guard via Prisma (404 if the kundli doesn't exist, 403 if it belongs to a different user) *before* calling FastAPI, mirroring the pattern `app/api/chart/[id]/route.ts` (Task 12) established for the identical class of gap — FastAPI's `/evaluate` endpoint resolves `kundli_id` with no ownership check of its own, the same known BOLA/IDOR-shaped gap tracked for `chart.py`/`rules.py` as Task 38, but Task 38 is explicitly scoped to those two files only, not `evaluate.py`. Since this is a brand-new route being created by this task, applying the already-established local-enforcement pattern here is in-scope hygiene for new code, not an expansion of Task 38.
- **`frontend/app/api/categories/route.ts`** (NEW) — `GET /api/categories` only, proxying to FastAPI's `GET /categories`. `POST /categories` (ADMIN only) is deliberately not proxied here — category creation is Task 17's admin control panel, not this task.
- **`frontend/components/rules/RuleCard.tsx`** (NEW) — presentational card taking a narrow `RuleCardData` prop (`id`, `name`, `categoryName`, `sentiment`, `strength`, `isAdminRule` — no `condition_tree`, per the dispatch's explicit scope constraint) plus a `canModify` boolean. Renders name, an "Admin" badge when applicable, category badge, sentiment badge, strength, and — only when `canModify` — Edit (link to `/dashboard/rules/{id}/edit`) and Delete (confirms via `window.confirm`, then `DELETE /api/rules/{id}`, calling `onDeleted(id)` on success; shows a 403-specific message on failure).
- **`frontend/components/rules/ResultsView.tsx`** (NEW) — reads the evaluation result stashed in `sessionStorage` by `RunRulesForm` (see below), rendering three states: loading, "no results yet" (with a link back to Run Rules), and the results themselves — grouped by category name (already grouped server-side by `POST /evaluate`), each group's rules defensively re-sorted by strength descending client-side, each rendered as a card with name, admin badge, sentiment badge (color-coded), strength, and summary. An empty `results` object renders "No rules matched this chart."
- **`frontend/app/dashboard/rules/page.tsx`** (NEW) — async Server Component doing only the auth guard (redirect to `/signin` if unauthenticated, mirroring `app/dashboard/kundlis/page.tsx`'s pattern), then rendering a "New rule" link and `<RulesList />`.
- **`frontend/app/dashboard/kundlis/[id]/run-rules/page.tsx`** (NEW) — async Server Component with the same collapsed-404 auth+ownership guard as `app/dashboard/kundlis/[id]/chart/page.tsx` (Task 12), rendering `<RunRulesForm kundliId={kundli.id} />`.
- **`frontend/app/dashboard/kundlis/[id]/results/page.tsx`** (NEW) — same guard pattern, rendering `<ResultsView kundliId={kundli.id} />` plus "Run again" / "Back to kundli" links.

### Files created but not in Task 16's literal Files list (supporting files, not an architecture change)

Task 16's Files list names `RuleCard.tsx` and `ResultsView.tsx` as the only new components, but its own acceptance criteria require a rules-list orchestrator (fetch + own/admin split) and a "Run Rules" form (divisional chart selector + submit) that don't correspond to any listed file. Following the same "ordinary decomposition, not an architecture change" precedent Task 15's summary used for its own unlisted supporting files:

- **`frontend/components/rules/RulesList.tsx`** (NEW) — client orchestrator: fetches `GET /api/rules` and `GET /api/categories` in parallel via `Promise.all`, builds a `category_id → name` map, splits rules into "Your rules" (`!is_admin_rule`) and "Admin rules" (`is_admin_rule`) sections, and renders a `RuleCard` grid per section (empty-state text when a section has none). Maps each full `RawRule` down to `RuleCardData` via a local `toCardData()` helper that only reads `id`/`name`/`category_id`/`sentiment`/`strength`/`is_admin_rule` — `rule.condition_tree` is never read or forwarded anywhere in this file, satisfying the dispatch's explicit constraint ("do NOT have the list page pass the full rule object with its condition_tree anywhere it could get rendered/decoded"). Uses `useSession()` (the same pattern `RuleEditorPage.tsx` established in Task 15's fix iteration) to decide `canModify` for the admin-rules section: own rules are always modifiable by their owner; admin rules are only modifiable when the caller's role is `ADMIN`, mirroring `rule_service._assert_can_modify`'s backend rule.
- **`frontend/components/rules/RunRulesForm.tsx`** (NEW) — client form: a divisional-chart `<select>` defaulting to `D1`, populated with the exact 15 divisor names from `backend/app/astro/constants.py`'s `VARGA_DIVISORS` (D1, D2, D3, D4, D7, D9, D10, D12, D16, D20, D24, D30, D40, D45, D60) — deliberately not a literal "D1 through D60" sequential range, since several divisors in that numeric span (D5, D6, D8, etc.) aren't in `VARGA_DIVISORS` and would be rejected by `apply_divisional_chart`/`POST /evaluate` with a validation error. A "Run rules" button POSTs `{kundli_id, divisional_chart}` to `/api/evaluate`, shows a loading state (`isRunning`) while in flight, and on success stashes the response in `sessionStorage` before navigating to the results page for the same kundli.
- **`frontend/lib/sentiment.ts`** (NEW) — `SENTIMENT_LABEL` and `sentimentBadgeClass()` shared between `RuleCard` and `ResultsView` so the positive/negative/neutral label + color-coded badge isn't duplicated in both places.
- **`frontend/types/evaluate.ts`** (NEW) — `MatchedRule` (mirrors `EvaluatedRuleResponse` from `backend/app/routers/evaluate.py` — identical to `RawRule` except `condition_tree` is nullable, since it's redacted for admin rules when the caller isn't admin), `EvaluateResults` (the `POST /evaluate` response shape — category name → matched rules), and `StoredEvaluateResult` + `evaluateResultStorageKey(kundliId)` for the `sessionStorage` bridge described next.

### The `sessionStorage` bridge between Run Rules and Results

`RunRulesForm` (on `/dashboard/kundlis/[id]/run-rules`) and `ResultsView` (on the separate route `/dashboard/kundlis/[id]/results`) are two independent Next.js routes, and this codebase has no client-side state-management library. Re-running `POST /evaluate` from the results page on every visit would either duplicate the backend evaluation call on every page load/refresh or require re-encoding the divisional-chart selection into the URL as a query param (which would also make a plain page refresh silently re-run the (potentially expensive) evaluation rather than showing the last result). Chose `sessionStorage`, keyed by `evaluateResultStorageKey(kundliId)` (`astro:evaluate-result:${kundliId}`), as the dependency-free bridge: `RunRulesForm` writes the full `StoredEvaluateResult` (kundli id, divisional chart used, a `generatedAt` timestamp, and the raw `EvaluateResults`) right before navigating, and `ResultsView` reads it back on mount. This is a new pattern for this repo (confirmed via `grep` that no other file used `sessionStorage`/`localStorage` before this task) but doesn't introduce any new dependency or architectural layer — plain browser API usage scoped to these two files.

### Confirmed already-existing files (not recreated)

Per Task 15's summary's explicit note to check before recreating, confirmed by reading each file that the following four items from Task 16's own Files list already exist (three created as documented Task 15 auto-fixes, one from Task 12) and left them untouched:
- `frontend/app/api/rules/route.ts` (Task 15 auto-fix)
- `frontend/app/api/rules/[id]/route.ts` (Task 15 auto-fix)
- `frontend/app/api/condition-types/route.ts` (Task 15 auto-fix)
- `frontend/app/api/chart/[id]/route.ts` (Task 12)

Only `frontend/app/api/evaluate/route.ts` and `frontend/app/api/categories/route.ts` were genuinely missing and needed creating.

### Discoverability link (small, in-scope addition)

- **`frontend/app/dashboard/kundlis/[id]/page.tsx`** (MODIFY) — added a "Run Rules" link next to the existing "View Chart" button, pointing to `/dashboard/kundlis/[id]/run-rules`. Not in Task 16's Files list as a MODIFY, but without it there is no in-app path into the flow this task built (a user would have to type the URL directly); this mirrors the existing "View Chart" link Task 12 added in the same spot for the same reason.

## Files Modified / Created

Per Task 16's own Files list:
- `frontend/app/dashboard/rules/page.tsx` — NEW
- `frontend/app/dashboard/kundlis/[id]/run-rules/page.tsx` — NEW
- `frontend/app/dashboard/kundlis/[id]/results/page.tsx` — NEW
- `frontend/app/api/evaluate/route.ts` — NEW
- `frontend/app/api/categories/route.ts` — NEW
- `frontend/components/rules/RuleCard.tsx` — NEW
- `frontend/components/rules/ResultsView.tsx` — NEW

Already existed prior to this task (confirmed, not recreated — see above):
- `frontend/app/api/rules/route.ts`
- `frontend/app/api/rules/[id]/route.ts`
- `frontend/app/api/chart/[id]/route.ts`
- `frontend/app/api/condition-types/route.ts`

Additional supporting files (see "Files created but not in Task 16's literal Files list" above):
- `frontend/components/rules/RulesList.tsx` — NEW
- `frontend/components/rules/RunRulesForm.tsx` — NEW
- `frontend/lib/sentiment.ts` — NEW
- `frontend/types/evaluate.ts` — NEW

Discoverability link (see above):
- `frontend/app/dashboard/kundlis/[id]/page.tsx` — MODIFY (added "Run Rules" link)

Tests (see Testing section below):
- `frontend/app/api/evaluate/route.test.ts` — NEW
- `frontend/app/api/categories/route.test.ts` — NEW

## Testing

Task 16's own `Testing:` line says "none — integration-level user flow; covered by acceptance criteria validated in browser," which applies to the page/UI-level flow (rules list, run-rules form, results display). That's consistent with how Task 15's own UI-focused Testing line was read, but every prior proxy-route file in this codebase — including ones created as documented auto-fixes in Task 15, whose Testing line was also UI-focused — has had a `route.test.ts` written for it (`app/api/rules/route.test.ts`, `app/api/rules/[id]/route.test.ts`, `app/api/condition-types/route.test.ts`, `app/api/chart/[id]/route.test.ts`). Following that established convention, wrote tests for the two new proxy routes only:

- **`app/api/evaluate/route.test.ts`** — mirrors `app/api/chart/[id]/route.test.ts`'s conventions (mocked `auth`, `getBackendToken`, `prisma.kundli.findUnique`, `fetch`): 401 with no session (token never minted, FastAPI never called); 400 when `kundli_id` is missing from the body; the backend token is minted via `getBackendToken` and forwarded as `Authorization: Bearer`, with the full JSON body (`kundli_id` + `divisional_chart`) forwarded unchanged; 404 when the kundli doesn't exist; 403 when the kundli belongs to a different user (FastAPI never called in either case); 502 when FastAPI is unreachable.
- **`app/api/categories/route.test.ts`** — mirrors `app/api/condition-types/route.test.ts`'s GET-only proxy conventions: 401 with no session; token minted and forwarded; response body passed through; 502 on unreachable FastAPI.

No UI-level tests (RulesList, RunRulesForm, ResultsView, RuleCard) were written, consistent with Task 16's explicit "none" Testing line for the page/component flow and the browser-validated acceptance criteria below.

## Verification

- **Tests: PASS** — `npx jest` in `frontend/`: **92 passed, 0 failed, 16 suites** (83 baseline from Task 15's fix iteration + 9 new tests across the 2 new suites added by this task; no regressions).
- **Typecheck: PASS** — `npx tsc --noEmit` in `frontend/`: no errors.
- **Build: PASS** — `npm run build` in `frontend/`: compiles successfully. Route table includes all new routes: `/api/categories`, `/api/evaluate`, `/dashboard/rules`, `/dashboard/kundlis/[id]/run-rules`, `/dashboard/kundlis/[id]/results`, alongside all pre-existing routes.
- **Lint: SKIPPED** — no ESLint config exists in `frontend/` (established precedent per prior tasks).
- **Backend (`pytest`): NOT RUN** — Task 16 is frontend-only per its own Files list; no backend files were touched.

Acceptance criteria checked manually against the implementation (not browser-verified live, per the environment available in this session, but traced through the code paths):
- Rules list shows own rules + admin rules with name/category/sentiment/strength badges — `RulesList` splits by `is_admin_rule` and `RuleCard` renders all four fields.
- Edit/Delete buttons — present when `canModify`; Delete confirms via `window.confirm` then calls `DELETE /api/rules/{id}`.
- Divisional chart selector D1–D60 (backend's actual `VARGA_DIVISORS` set) defaulting to D1, with a Run button — `RunRulesForm`.
- Submitting Run Rules calls `POST /api/evaluate` → FastAPI `/evaluate` with a loading state — `handleRun`'s `isRunning` state + button text.
- Results grouped by category, sorted by strength descending, sentiment color indicator — `ResultsView` iterates `Object.entries(stored.results)`, re-sorts each group by strength, and uses `sentimentBadgeClass`.
- No matched rules → empty state — `ResultsView`'s `categoryEntries.length === 0` branch.
- All new proxy routes use `getBackendToken` (not the raw session token) — confirmed by direct code read and by the passing `route.test.ts` assertions on the outbound `Authorization` header.

## Deviations

- **[in-scope, documented]**: Created `RulesList.tsx`, `RunRulesForm.tsx`, `lib/sentiment.ts`, and `types/evaluate.ts` — small supporting files not literally named in Task 16's Files list but required to compose the two components that are named (`RuleCard`, `ResultsView`) into the working list/run-rules/results flow the acceptance criteria describe. Ordinary decomposition, not an architecture change; see "Files created but not in Task 16's literal Files list" above for full rationale on each.
- **[in-scope, small addition]**: Added a "Run Rules" link on the kundli detail page (`frontend/app/dashboard/kundlis/[id]/page.tsx`) next to the existing "View Chart" link, for discoverability into the flow this task built. Not a listed MODIFY, but mirrors the precedent Task 12 set for the analogous "View Chart" link.
- **[design decision, not a Task 38 fix]**: `frontend/app/api/evaluate/route.ts` enforces kundli ownership locally (403/404 via Prisma) before calling FastAPI, exactly like `app/api/chart/[id]/route.ts` does — even though Task 38 (the tracked BOLA/IDOR fix) is scoped only to `backend/app/routers/chart.py` and `rules.py`, not `evaluate.py`. Since this route is new code being created by this task, applying the already-established pattern is in-scope security hygiene, not scope creep into Task 38. Full reasoning in the route's own docstring.
- **[out-of-scope discovery, not acted on]**: Per the dispatch's explicit instruction, did not attempt to fix the separately-tracked backend gap where `GET /rules`/`GET /rules/{id}` return the raw `condition_tree` for admin rules regardless of caller role (scheduled as Task 38). `RuleCard`'s prop type (`RuleCardData`) has no `condition_tree` field at all, and `RulesList.toCardData()` never reads `rule.condition_tree` off the fetched `RawRule` objects — there is no code path in this task's list page that could render or decode it, satisfying the dispatch's explicit constraint.
- **[testing, beyond the literal "none"]**: Wrote `route.test.ts` files for the two new proxy routes (`/api/evaluate`, `/api/categories`) despite Task 16's Testing line saying "none," since that line reads as scoped to the page/UI-level integration flow (its own wording: "integration-level user flow; covered by acceptance criteria validated in browser") and every other proxy route in this codebase — including Task 15's own auto-fix routes under an identically UI-focused Testing line — has had one.
- **[deviation, per iteration-1 review's Suggestion]**: `RunRulesForm.tsx`'s divisional-chart selector intentionally restricts to the 15 backend-supported divisors (`D1, D2, D3, D4, D7, D9, D10, D12, D16, D20, D24, D27, D30, D40, D60` — see `backend/app/astro/constants.py`'s `VARGA_DIVISORS`) rather than a literal sequential D1–D60 range as the AC's wording might suggest. This is called out explicitly here (previously it was only explained via an inline code comment in `RunRulesForm.tsx:15-31`) — restricting to the actually-supported set is correct, since offering the other 45 values would let a user submit a divisor FastAPI's `/evaluate` endpoint cannot compute.

## Fix Iteration 1

Addressed the sole Important finding from the iteration-1 review (`task-16-review-iter-1.md`, verdict REQUEST_CHANGES).

### Finding — `RulesList.tsx`'s "Your rules" section shows every other user's private rules to an ADMIN caller

`RulesList.tsx` split the `GET /rules` response into "Your rules" (`!rule.is_admin_rule`) and "Admin rules" (`rule.is_admin_rule`) with no additional check that a "Your rules" rule actually belongs to the current caller. For a non-admin caller this was harmless, because `rule_service.list_rules`'s non-admin branch only ever returns the caller's own rules plus admin rules. For an ADMIN caller, though, `list_rules`'s admin branch returns *every* rule in the system with no filter — so an admin visiting `/dashboard/rules` saw every other user's personal (non-admin-flagged) rule rendered under "Your rules," mislabeled as their own, with Edit/Delete controls rendered as if usable (Delete would still 403 server-side via `rule_service._assert_can_modify`, so no unauthorized deletion was actually possible — but the UX was broken and misleading).

**Fix — `frontend/components/rules/RulesList.tsx`:**
- Read `backend/app/services/rule_service.py` directly to confirm the actual bucketing/modification rules before changing anything (per the dispatch's instruction not to guess):
  - `create_rule` sets `is_admin_rule = (creator.role == "ADMIN")` at creation time — an admin can never create a "personal" (non-admin-flagged) rule; every rule an admin creates is automatically an admin rule.
  - `_assert_can_modify` lets **any** admin modify **any** admin rule (checked by role only, not by creator identity), and lets only the true owner (`rule.user_id == user.user_id`) modify a non-admin rule.
- Re-bucketed using both fields instead of `is_admin_rule` alone:
  - **"Your rules"** = `!rule.is_admin_rule && rule.user_id === session.user.id` — a caller's own non-admin-flagged rules only. For an admin caller this bucket is correctly empty whenever all their own rules are (as they always will be) admin-flagged; it still correctly shows a rule for a user who created it before being promoted to admin (a legacy `is_admin_rule=false` rule they own) or for any ordinary non-admin user.
  - **"Admin rules"** = `rule.is_admin_rule` — regardless of creator, matching `_assert_can_modify`'s "any admin can modify any admin rule" rule.
  - Any rule that is neither the caller's own non-admin rule nor admin-flagged (i.e., another user's private rule, only ever present in an admin caller's `GET /rules` response) is now excluded from both sections entirely — this is the actual fix: such rules are no longer displayed, mislabeled or otherwise.
- `canModify` for the "Your rules" section stays hardcoded `true` (unchanged), but is now actually correct: bucket membership already guarantees `rule.user_id === session.user.id && !is_admin_rule`, which is exactly `_assert_can_modify`'s non-admin-rule ownership check — added a comment explaining why. `canModify={isAdmin}` for "Admin rules" was already correct (matches `_assert_can_modify`'s admin-rule role check) and is unchanged.
- Session-loading race: bucketing now depends on `session.user.id`, so the component's loading gate was widened from `isFetching` alone to `isFetching || sessionStatus === "loading"` — deciding the split while the session is still resolving (`session.user.id === undefined`) would otherwise show an incorrect, briefly-empty "Your rules" section on first render even for the eventual owner, mirroring the same race `RuleEditorPage.tsx` (Task 15's fix iteration 1) already guards against.
- Refactored the two separate `ownRules`/`adminRules` state arrays into a single `rules` state array, with both sections now derived at render time via `.filter(...)` on every render. This was necessary (not just a style choice): splitting into two state arrays at fetch-completion time, as the original code did, would have permanently frozen the bucketing decision at whatever `session.user.id` happened to be at that instant, with no way to recompute if the session resolved afterward. Deriving both buckets at render time makes them reactive to `session` changes automatically. `handleDeleted` was simplified accordingly to filter the single `rules` array by id.

**Tests added** (`frontend/components/rules/RulesList.test.tsx`, NEW — no test file previously existed for this component, which the review flagged as why the bug wasn't caught):
- Non-admin caller: own rule renders under "Your rules" with Edit/Delete; an admin rule (created by someone else) renders under "Admin rules" without Edit/Delete (regression guard for previously-passing behavior).
- **Admin caller (the reviewed bug)**: given another user's private rule, the admin's own rule (`is_admin_rule=true`), and another admin's rule (`is_admin_rule=true`) all in the `GET /rules` response — asserts the other user's private rule never renders anywhere on the page; "Your rules" renders the empty-state message; "Admin rules" shows both admin rules, each with Edit/Delete (since the viewer is an admin).
- Non-admin caller owning a legacy `is_admin_rule=false` rule (edge case: an own-rule that predates any role change) still renders under "Your rules" with Edit/Delete — guards against a bucketing implementation that assumed ownership alone was insufficient and over-corrected.
- Session still `"loading"`: fetch proceeds (it doesn't depend on session), but the component stays in the loading state and renders no rule card until the session resolves — guards the widened loading-gate fix.

### Files Modified

- `frontend/components/rules/RulesList.tsx` — MODIFY: bucketing now checks `rule.user_id === session.user.id` in addition to `is_admin_rule`; single `rules` state instead of two; loading gate widened to include `sessionStatus === "loading"`; clarifying comments on both `canModify` sites.
- `frontend/components/rules/RulesList.test.tsx` — NEW: 4 tests covering the admin-viewer bug fix and non-admin regression (see Tests added above).
- `.polaris/build-astrology-prediction-engine-app/task-summaries/task-16-summary.md` — MODIFY: added this Fix Iteration 1 section; added the `RunRulesForm.tsx` divisor-restriction note to the Deviations section (per the review's first Suggestion).

### Verification

- Tests: PASS — `npx jest` in `frontend/`: **96 passed, 0 failed, 17 suites** (92 baseline from the iteration-1 review's re-run + 4 new `RulesList` tests in 1 new suite; no regressions).
- Typecheck: PASS — `npx tsc --noEmit` in `frontend/`: no errors.
- Build: PASS — `npm run build` in `frontend/`: compiles successfully; same route table as before (no new routes added by this fix iteration).
- Lint: NOT_RUN — no ESLint config exists in `frontend/` (unchanged precedent).

### Suggestions not acted on (per dispatch discretion — optional, judged non-required)

- **`types/evaluate.ts`'s unused `condition_tree` field on `MatchedRule`**: the reviewer's suggestion to omit it from the frontend type (since no renderer reads it) is reasonable structural hardening, but touches a different file/component (`ResultsView.tsx`'s results flow) than this finding's scope (`RulesList.tsx`'s rules-list flow); left as-is per the dispatch marking it optional.
- **`ResultsView.tsx` missing a "Run at HH:MM" timestamp display**: a UX nicety, not required by any AC; left as-is per the dispatch marking it optional.
