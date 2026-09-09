# Task 16 Review — Iteration 1

## Verdict
REQUEST_CHANGES

## Summary
Reviewed commit `0a4e5f5` (Task 16: Rules List + Evaluation Results UI) against `.polaris/build-astrology-prediction-engine-app/plan.md`'s Task 16 spec and the engineer's own summary. The locked backend-token pattern, the new kundli-ownership guard on `/api/evaluate`, and the `condition_tree` non-exposure constraint are all correctly implemented and independently verified against the actual code (not just the summary's claims). However, `RulesList.tsx`'s "Your rules" section is broken for ADMIN callers: it naively splits the `GET /rules` response by `is_admin_rule` alone, so for an admin (whose `GET /rules` returns literally every rule in the system per `rule_service.list_rules`) the "Your rules" section will display every other user's personal rules, mislabeled as the admin's own, with Edit/Delete controls that render as usable but fail server-side. This is a real, unaddressed acceptance-criteria violation, not caught because no UI-level tests exist for `RulesList`.

## Verification
- Tests: PASS — `npx jest` in `frontend/`: 16 suites, 92 tests, 0 failed. Matches the summary's claimed counts exactly.
- Typecheck: PASS — `npx tsc --noEmit` in `frontend/`: no output/errors.
- Build: PASS — `npm run build` in `frontend/`: compiled successfully; route table includes `/api/categories`, `/api/evaluate`, `/dashboard/rules`, `/dashboard/kundlis/[id]/run-rules`, `/dashboard/kundlis/[id]/results`.
- Lint: NOT_RUN — no ESLint config in `frontend/` (consistent with prior tasks; not a gap introduced here).
- Scope check: `git diff 0a4e5f5^ 0a4e5f5 --stat` shows exactly the 14 files the summary claims — no unrelated files touched.

## Requirements Check
- [x] AC: Rules list shows own rules + admin rules, each card shows name/category/sentiment/strength — met for non-admin callers; **unmet for ADMIN callers** (see Findings, `RulesList.tsx`).
- [x] AC: Each rule card has Edit/Delete; Edit → rule builder; Delete calls `DELETE /api/rules/{id}` with confirmation — met (`RuleCard.tsx:41-46`, `window.confirm` + fetch).
- [x] AC: Run Rules page shows a divisional-chart selector defaulting to D1 with a Run button — met; selector is restricted to the 15 divisors FastAPI's `VARGA_DIVISORS` actually supports (`RunRulesForm.tsx:15-31`), verified against `backend/app/astro/constants.py:100-116` — exact match, not a literal "D1–D60" sequential range but a deliberate and correct interpretation.
- [x] AC: Submitting Run Rules calls `POST /api/evaluate` → FastAPI `/evaluate` with a loading state — met (`RunRulesForm.tsx:47-90`, `isRunning`).
- [x] AC: Results grouped by category, sorted by strength descending, sentiment color indicator — met (`ResultsView.tsx:78-90`, defensive re-sort; backend already sorts, verified in `backend/app/routers/evaluate.py:144-146`).
- [x] AC: No matched rules → empty state — met (`ResultsView.tsx:80`, `categoryEntries.length === 0`).
- [x] AC: All new proxy routes mint bearer token via `getBackendToken`, never forward Auth.js's session cookie — met and verified by direct code read for both `/api/evaluate/route.ts` and `/api/categories/route.ts`.

## Findings

### Critical
None.

### Important
- **`frontend/components/rules/RulesList.tsx:39-41` and `:106-137`**: The "Your rules" section is computed as `rules.filter((rule) => !rule.is_admin_rule)` with no additional filter on `rule.user_id === session.user.id`. This is correct for a non-admin caller (backend's `rule_service.list_rules` only returns own rules + admin rules for a User role — verified in `backend/app/services/rule_service.py:75-89`), but for an ADMIN caller, `GET /rules` returns *all* rules in the system (`list_rules`'s admin branch: `select(Rule)` with no filter). As a result, when an admin visits `/dashboard/rules`, the "Your rules" section will display every other user's personal rules — not the admin's own — mislabeled as "yours," rendered via `<RuleCard ... canModify onDeleted={handleDeleted} />` (hardcoded `canModify` = `true`). This directly violates the acceptance criterion "the rules list page shows the user's own rules and all admin rules" for the admin case. Clicking Delete on someone else's personal rule will 403 server-side (`rule_service._assert_can_modify`, `backend/app/services/rule_service.py:160-170` — checked `rule.user_id != user.user_id`), so no unauthorized deletion occurs, but the UX is broken and misleading (an admin is shown Edit/Delete affordances for rules the backend will refuse to let them modify). No unit test exists for `RulesList` in any role, so this was not caught. This is a genuine, unaddressed defect, not merely a documentation gap — the summary does not mention this admin-viewer scenario anywhere in its Testing/Deviations sections.

### Suggestions
- **`frontend/components/rules/RunRulesForm.tsx:15-31`**: The divisional-chart selector intentionally restricts to the 15 backend-supported divisors rather than a literal D1–D60 range, which is the right technical call, but this deviation from the AC's literal wording isn't listed in the summary's "Deviations" section (it's explained only in an inline code comment). Worth calling out explicitly there for reviewer/future-reader visibility, even though the implementation itself is correct.
- **`frontend/types/evaluate.ts:11-22`**: `MatchedRule.condition_tree` is typed `ConditionTreeNode | null` and present in the response payload (correctly redacted server-side per `backend/app/routers/evaluate.py`'s `_serialize_rule`), but it is never read anywhere in `ResultsView.tsx`/`MatchedRuleCard`. Since the field is unused by any renderer, consider omitting it from the frontend type entirely (or marking it explicitly as "intentionally unused, backend-redacted, do not render") to make the "never surfaced" guarantee structurally enforced rather than convention-only.
- **`frontend/components/rules/ResultsView.tsx`**: `stored.generatedAt` is captured in the `sessionStorage` payload but never displayed. A small addition ("Run at HH:MM") would help a user distinguish stale vs. fresh results across page revisits, though not required by any AC.

Relevant files reviewed: `frontend/app/api/evaluate/route.ts`, `frontend/app/api/categories/route.ts`, `frontend/app/api/evaluate/route.test.ts`, `frontend/app/api/categories/route.test.ts`, `frontend/components/rules/RuleCard.tsx`, `frontend/components/rules/RulesList.tsx`, `frontend/components/rules/RunRulesForm.tsx`, `frontend/components/rules/ResultsView.tsx`, `frontend/lib/sentiment.ts`, `frontend/types/evaluate.ts`, `frontend/app/dashboard/rules/page.tsx`, `frontend/app/dashboard/kundlis/[id]/run-rules/page.tsx`, `frontend/app/dashboard/kundlis/[id]/results/page.tsx`, `frontend/app/dashboard/kundlis/[id]/page.tsx`, `frontend/lib/backend-token.ts`, `frontend/app/api/chart/[id]/route.ts`, `backend/app/services/rule_service.py`, `backend/app/routers/evaluate.py`, `.polaris/build-astrology-prediction-engine-app/plan.md` (lines 441-465), `.polaris/build-astrology-prediction-engine-app/task-summaries/task-16-summary.md`.
