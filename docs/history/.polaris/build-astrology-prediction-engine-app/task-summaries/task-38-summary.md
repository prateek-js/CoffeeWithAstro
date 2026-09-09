# Task 38 Summary — Security Hardening: Chart Ownership Enforcement + Rule Condition-Tree Redaction

**Status:** DONE
**Commit:** `e78ca7218f2e93731f1723f4500782f04d53458e`

## What was implemented

### Gap (a): Chart ownership enforcement (`backend/app/routers/chart.py`)
- `GET /chart/{kundli_id}` and `GET /divisional/{kundli_id}/{chart}` now check `kundli.user_id != user.user_id` after the existing existence check and raise `HTTPException(403, "Kundli {id} does not belong to the requesting user")`. 404 for nonexistent kundlis is preserved (404-before-403), matching the exact pattern in `prediction.py` and `ai_chat.py`. Docstrings updated.
- Note: no role exception for ADMIN — charts are strictly per-owner, consistent with prediction/ai_chat which also make no admin exception. Documented via a test.

### Gap (b): Condition-tree redaction (`backend/app/routers/rules.py`, `backend/app/schemas/rule.py`)
- Added `RuleRedactedResponse` to `schemas/rule.py` — a `RuleResponse` subclass with `condition_tree: Optional[Dict[str, Any]] = None`, mirroring `evaluate.py`'s `EvaluatedRuleResponse` (the pattern from commit `cd7b099`).
- Added `_redact(rule, user)` helper in `routers/rules.py` that serializes via `RuleResponse.model_validate` and nulls `condition_tree` iff `rule.is_admin_rule and user.role != ADMIN_ROLE` — the identical logic to `evaluate.py`'s `_serialize_rule`.
- `GET /rules` and `GET /rules/{id}` now use `response_model=List[RuleRedactedResponse]` / `RuleRedactedResponse` and pass through `_redact`. `POST /rules`, `PATCH`, `DELETE` are unchanged (they were never leaking trees in a problematic way — the created rule is always the caller's own, and PATCH/DELETE already enforce admin/owner permissions).

## Files touched
- MODIFY `backend/app/routers/chart.py` (ownership checks on 2 GET endpoints)
- MODIFY `backend/app/routers/rules.py` (redaction on 2 GET endpoints)
- MODIFY `backend/app/schemas/rule.py` (`RuleRedactedResponse`)
- CREATE `backend/tests/test_chart_ownership.py` (8 tests)
- MODIFY `backend/tests/test_rules.py` (5 new tests, `TestRuleConditionTreeRedaction`)

## Acceptance criteria verification
1. **Chart 403 for non-owner, 404 for nonexistent** — `TestChartOwnership` in `test_chart_ownership.py`: User A's token against User B's kundli returns 403 on both `/chart/kundli-b` and `/divisional/kundli-b/D9`; scripted-None DB returns 404 on both. All pass.
2. **Redaction on GET /rules and GET /rules/{id}** — `TestRuleConditionTreeRedaction` in `test_rules.py`: non-admin GET /rules sees `condition_tree: null` for the admin rule and full tree for their own rule; non-admin GET /rules/{id} on an admin rule returns `null`; ADMIN caller gets the full tree; non-admin's own user rule keeps its tree. All pass.
3. **/evaluate redaction and existing chart auth unchanged** — full backend suite green (466 passed, 0 failed), including all pre-existing Task 14 evaluate-redaction tests and Task 8/11/12 chart-auth tests (`test_chart_service.py` 404/422 tests, `test_auth.py` 401 tests). No test changes were needed there — no existing test relied on ownership-free chart reads or unredacted `GET /rules` trees.
4. **Cross-user live attempts covered** — both new test classes use User A's token against User B's resource via `TestClient` with dependency overrides.

## Existing tests / call-sites updated and why
- None had to be updated. The full suite passed unchanged (466 tests). `RulesList.tsx` already deliberately drops `condition_tree` from its card data; `RuleEditorPage` only fetches rules the caller can GET (a non-admin's attempt on an admin rule 403s, which the editor already renders as an inline error); the Task 17 admin panel (`/api/admin/rules`) proxies with an ADMIN-role backend token so admins still receive full trees; the run-rules flow (`POST /evaluate`) was untouched.

## Deviations from plan
- Plan listed `test_rules.py` "if it exists" — it did; extended it with a new `TestRuleConditionTreeRedaction` class rather than creating a separate file, per plan.
- The admin-role chart test (`TestChartOwnershipAdminRole`) documents a deliberate behavior decision (no ADMIN bypass on chart ownership) that plan.md was silent on; chosen for consistency with `prediction.py`/`ai_chat.py` and least privilege.

## Follow-ups noticed but not fixed
- `POST /chart` still only 404s on a nonexistent kundli without an ownership check — it was not in this task's scope (plan lists only the two GET endpoints), but it generates/returns chart data for any kundli id and arguably has the same cross-user-read gap. Worth scheduling.
- The stale docstring comment in `frontend/app/api/rules/route.ts` (lines ~35-39) describing the `GET /rules` tree leak is now outdated; cosmetic only.
