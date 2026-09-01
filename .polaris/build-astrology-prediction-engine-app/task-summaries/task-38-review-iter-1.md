# Task 38 Review — Iteration 1 (Security Hardening)

**Commit reviewed:** `e78ca7218f2e93731f1723f4500782f04d53458e`
**Verdict: APPROVE**

## Verification
- Tests: PASS — full backend suite `466 passed, 5 warnings` (matches engineer's claim exactly).
- Lint/Typecheck/Build: NOT_RUN for frontend (no frontend code changed; backend-only diff).
- Mutation test: performed live. Disabled the ownership check (`if False and kundli.user_id != ...`) in both chart GET endpoints → 3 of 5 tests in `test_chart_ownership.py` failed (both 403 tests + admin-role test). File restored to pristine state afterward (`git diff` clean; re-run green). The tests genuinely guard the boundary.

## Requirements Check (plan.md Task 38 ACs)
- [x] AC 1 — chart 403/404: verified in `backend/app/routers/chart.py`. Both `GET /chart/{kundli_id}` (lines 96–100) and `GET /divisional/{kundli_id}/{chart}` (lines 163–167) check `kundli.user_id != user.user_id` immediately after existence check and **before** any cache lookup or `generate_chart` call — the check cannot be bypassed by route params and no expensive computation happens pre-check. 404-before-403 ordering matches `prediction.py`/`ai_chat.py` exactly. Identity comes from `Depends(get_current_user)` → JWT `sub` claim (no client-supplied user_id anywhere in these endpoints). 403 message contains the kundli id only — no owner identity leak.
- [x] AC 2 — redaction: `GET /rules` and `GET /rules/{id}` both route through `_redact`, which nulls `condition_tree` iff `rule.is_admin_rule and user.role != ADMIN_ROLE`. Response model is actually wired (`response_model=List[RuleRedactedResponse]` / `RuleRedactedResponse`). Caller role is JWT-derived server-side. The check is per-rule at serialization time, so a caller's own admin-adjacent rule (e.g. role changed after creation) is handled correctly. `RuleResponse.model_validate(...).model_dump()` → `RuleRedactedResponse(**data)` guarantees the field is `null`, never the real tree.
- [x] AC 3 — regression: `/evaluate`'s `EvaluatedRuleResponse`/`_serialize_rule` untouched; full suite green including all prior chart-auth and evaluate-redaction tests. Task 17 admin path verified: `/api/admin/rules` proxy calls FastAPI `GET /rules` with an ADMIN-role backend token (`requireAdminBackendToken`), so `_redact`'s role check passes and admins see full trees — and that route strips `condition_tree` from its narrowed `AdminRuleSummary` anyway, so no path through it leaks. Task 16's `RulesList.tsx` deliberately drops `condition_tree` from `RuleCardData` (unaffected). Mobile `fetchChart` calls FastAPI directly; a 403 is caught in `chart.tsx`'s `try/catch` and renders the existing "Failed to load chart" error UI — no crash.
- [x] AC 4 — cross-user live attempts: both test classes use User A's identity override against User B's resource and assert exact `403` (not just non-200), with detail-message assertions.

## Findings

### Critical
None.

### Important
None.

### Suggestions (non-blocking)
- **Summary inaccuracy (cosmetic)**: `task-38-summary.md` claims "8 tests" in `test_chart_ownership.py`; the file contains 5 tests (4 cross-user + 1 admin-role). Redaction class has 5 as claimed. Total new tests = 10, not 13. No test-coverage concern — just a summary miscount.
- **Stale docstrings (cosmetic, pre-existing)**: `frontend/app/api/chart/[id]/route.ts` lines 15–19 and `mobile/lib/api.ts` lines 17–29 / `mobile/app/(tabs)/kundlis/[id]/chart.tsx` lines 38–39 still describe FastAPI's chart endpoints as ownership-free ("only check that the caller is *some* authenticated user"). That is no longer true after this commit. `frontend/app/api/rules/route.ts` (~lines 35–39) similarly stale, already flagged in the engineer's summary. Worth a one-line cleanup in a later task; no behavior impact.
- **Out-of-scope gap confirmed for the record**: `POST /chart` (chart.py lines 41–70) still has no ownership check — it generates/returns chart data for any existing kundli id for any authenticated user. This is outside Task 38's plan scope (plan lists only the two GET endpoints) and the engineer correctly flagged it as a follow-up. It should be scheduled; it is the last chart-adjacent cross-user read path.
- **Chart endpoints 403 detail includes the requested `kundli_id`** — consistent with the house style used by prediction/ai_chat; acceptable, since kundli ids are already reflected in 404s by design.

## Scope Check
Commit touches exactly the five files the plan lists: `chart.py`, `rules.py`, `schemas/rule.py`, `test_chart_ownership.py` (created), `test_rules.py` (extended). No new ownership/visibility concepts added; no unrelated changes.

## Quality
Docstrings updated honestly (both chart GET docstrings now document 403). `_redact` mirrors `evaluate._serialize_rule` faithfully. No dead code. No console/debugger additions. Error message style consistent with the rest of the routers.
