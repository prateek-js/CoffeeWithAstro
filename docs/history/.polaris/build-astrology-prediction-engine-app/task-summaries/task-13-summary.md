# Task 13 Summary: Rules Engine Backend — Rule CRUD + Condition Type API

## What Was Implemented

Implemented FastAPI CRUD endpoints for rules, condition types, and categories, per plan.md Task 13 (lines ~321-341). All endpoints use Task 11's `get_current_user` dependency for authentication, following the established pattern of declaring the auth dependency before the `db` dependency in every route signature.

- **`backend/app/schemas/rule.py`** (NEW) — `RuleBase`/`RuleCreate`/`RuleUpdate`/`RuleResponse` Pydantic models. Validates `name` (non-empty), `sentiment` (`Literal["positive", "negative", "neutral"]`), `strength` (`int`, 1-10 via `Field(ge=1, le=10)`), `condition_tree` (`Dict[str, Any]` — rejects a bare JSON list/scalar as "not an object", satisfying "condition_tree (valid JSON object)"; no deeper AND/OR/leaf shape validation, per the task's explicit scope). `summary` is also required (not listed in the plan's acceptance criteria bullet, but the underlying `Rule.summary` column is `NOT NULL` and requirements.md #19 lists it as part of a rule's required prediction output — included as a required field to match the DB constraint). `tier` and `description` (mentioned in requirements.md #19a/#30b for admin rules) are deliberately **not** included — see Deviations.
- **`backend/app/schemas/condition_type.py`** (NEW) — `ConditionTypeCreate`/`ConditionTypeResponse`, mirroring the existing `ConditionType` SQLAlchemy model (`name`, `slug`, `param_schema`, `created_at`, `created_by`).
- **`backend/app/services/rule_service.py`** (NEW) — all rule business logic:
  - `create_rule`: builds a `Rule` row owned by the caller; `is_admin_rule = (user.role == "ADMIN")`.
  - `list_rules`: Admin → `select(Rule)` with no filter (sees everything). Non-admin → `select(Rule).where(or_(Rule.user_id == user.user_id, Rule.is_admin_rule.is_(True)))` (own rules + all admin rules).
  - `get_rule_for_user`: 404 both when the rule doesn't exist and when it exists but isn't visible to the caller (avoids leaking the existence of another user's private rule).
  - `update_rule` / `delete_rule`: 404 if missing; then `_assert_can_modify` — admin rules require `role == "ADMIN"` (any admin, not just the rule's creator, per requirements.md #25 "editable/deletable only by admins"); user rules require `user.user_id == rule.user_id` (strict owner match — an admin does **not** get blanket edit rights over another user's private rule, since requirements.md #25 separately says user rules are "private to their creator").
- **`backend/app/routers/rules.py`** (NEW) — `POST /rules`, `GET /rules`, `GET /rules/{id}`, `PATCH /rules/{id}`, `DELETE /rules/{id}`, all thin wrappers delegating to `rule_service`.
- **`backend/app/routers/condition_types.py`** (NEW) — `GET /condition-types` (sorted by `ConditionType.name`, all users), `POST /condition-types` (ADMIN only, via a `require_admin` dependency — see Deviations for why this isn't a plain in-body check).
- **`backend/app/routers/categories.py`** (NEW) — `GET /categories` (all users), `POST /categories` (ADMIN only, same `require_admin` pattern). No `schemas/category.py` module was created — `Category` isn't in this task's file list, and its request/response shape (`id`, `name`, `slug`, `created_at`) is small enough to define locally in the router, mirroring the existing SQLAlchemy `Category` model.
- **`backend/app/main.py`** (MODIFY) — registered `rules_router`, `condition_types_router`, `categories_router` alongside the existing `chart_router`.

Confirmed before writing any code that the `Rule`, `ConditionType`, and `Category` SQLAlchemy models (and the underlying Prisma schema) already exist from Task 4/2 with exactly the fields this task needs (`user_id`, `is_admin_rule`, `sentiment`, `strength`, `condition_tree`, etc.) — no model changes were needed.

### Testing

`backend/tests/test_rules.py` (NEW), 44 tests, no live PostgreSQL required:

- **Schema validation**: valid/invalid `sentiment`, `strength` boundary values (0/-1/11/100 rejected, 1/5/10 accepted), empty `name` rejected, `condition_tree` rejects a list or scalar (must be a JSON object), `RuleUpdate` supports partial updates via `exclude_unset`.
- **`rule_service` unit tests**: `create_rule` sets `is_admin_rule` correctly for ADMIN vs. USER; `list_rules`'s query-construction is verified by compiling the SQLAlchemy statement with `literal_binds=True` and asserting on the exact `WHERE` clause (non-admin: `WHERE rules."userId" = '...' OR rules."isAdminRule" IS true`; admin: no `WHERE` at all) — this directly tests the scoping logic without needing a live database; a further end-to-end-style test using a small fake `_FilteringDB` that actually applies the same predicate confirms a non-admin's `list_rules` result set contains only their own rule + the admin rule, never another user's private rule (the specified `Testing:` criterion). `get_rule_for_user`, `update_rule`, `delete_rule` are tested for all four ownership/role combinations (owner-updates-own, non-owner-403, admin-403-on-other-user's-rule, non-admin-403-on-admin-rule, any-admin-can-modify-admin-rule) plus 404-when-missing.
- **Endpoint tests via `TestClient`** (using `app.dependency_overrides` for `get_current_user`/`get_db`, the same pattern as `test_auth.py`/`test_chart_service.py`): `POST /condition-types` returns 403 for a USER-role caller and 201 for ADMIN (the specified `Testing:` criterion); `GET /condition-types` compiled statement includes `ORDER BY condition_types.name`; `POST`/`GET /categories` mirror the same 403/201/sorted checks; `POST`/`GET /rules` return 401 with no `Authorization` header.

A `_CapturingDB` test helper (records the statement passed to `execute()`, returns configurable canned results, and emulates `refresh()` populating `created_at`/`updated_at` the way a real PostgreSQL `server_default` would after an actual INSERT) is used throughout, consistent with the existing mock-session pattern in `test_chart_service.py`.

## Files Modified / Created

- `backend/app/schemas/rule.py` — NEW
- `backend/app/schemas/condition_type.py` — NEW
- `backend/app/services/rule_service.py` — NEW
- `backend/app/routers/rules.py` — NEW
- `backend/app/routers/condition_types.py` — NEW
- `backend/app/routers/categories.py` — NEW
- `backend/app/main.py` — MODIFY: registered the three new routers
- `backend/tests/test_rules.py` — NEW

## Verification

- Tests: passed — `pytest tests/` → 202 passed (158 pre-existing + 44 new in `test_rules.py`), 0 failures, 0 regressions.
- Lint: skipped — no linter configured for the Python backend, consistent with Task 7/8/11 precedent.
- Typecheck: skipped — no mypy/pyright configured, consistent with Task 7/8/11 precedent.
- Build: passed — `python -c "from app.main import app"` succeeds; `GET /rules`, `POST /rules`, `GET /rules/{rule_id}`, `PATCH /rules/{rule_id}`, `DELETE /rules/{rule_id}`, `GET`/`POST /condition-types`, `GET`/`POST /categories` all appear in the route table alongside the existing chart/geocode routes.

## Deviations

- **[auto-fix]**: Initially wrote the ADMIN-only check for `POST /condition-types` and `POST /categories` as a plain function called from inside the handler body (after both `user` and `db` dependencies had already resolved). Recognized this reproduces the same class of bug Task 11 fixed for auth-vs-db ordering: since `get_db()` raises `RuntimeError` (→ 500) whenever `DATABASE_URL` isn't configured/reachable, a non-admin's intended 403 could be masked by a 500 in any environment with DB trouble, because `db` would be resolved before the in-body role check ever ran. Fixed by turning the check into a proper FastAPI dependency (`require_admin`, defined once per router, wrapping `get_current_user` and raising 403 itself) declared *before* the `db` dependency in the endpoint signature — mirroring Task 11's fix exactly, just for authorization instead of authentication. Files: `backend/app/routers/condition_types.py`, `backend/app/routers/categories.py`. Caught before committing, not left as a residual bug.
- **[out-of-scope discovery, deliberately not implemented]**: requirements.md #19a/#30b describe a `tier` (FREE/PREMIUM) field and a separate `description` field on admin rules. These are **not** in the current `Rule` SQLAlchemy/Prisma model, and plan.md's Task 19 ("Subscription/Tier Schema Migration") explicitly adds them in a later migration (`schema.prisma adds tier ... and description ... to the Rule model`, `SQLAlchemy Rule model includes tier ... and description ... columns`). Confirmed this is an intentional, already-planned deferral — not a gap to fix now — by reading plan.md Task 19 directly rather than assuming. `RuleCreate`/`RuleUpdate`/`RuleResponse` in this task's `schemas/rule.py` therefore do not reference `tier` or `description`; Task 19's author will need to extend these schemas when adding the columns.
- **[out-of-scope discovery, deliberately not implemented]**: requirements.md #26 (locked decision #10) says admin rules are additionally filtered by subscription tier when listing/evaluating ("Free-tier rules are visible to all authenticated users. Premium-tier rules are visible only to users with PREMIUM subscription"). This is explicitly plan.md Task 20's responsibility ("`GET /rules` and `POST /evaluate` filter out premium admin rules for free-tier users"), which depends on Task 19's schema migration. `rule_service.list_rules`'s current scoping (own rules + all admin rules for non-admins; everything for admins) is exactly what Task 13's acceptance criteria specify, with tier-based filtering intentionally layered on top later.
- **[out-of-scope discovery, not acted on]**: `backend/requirements.txt` was not modified. I evaluated using an in-memory SQLite (`aiosqlite`) database for a more end-to-end scoping test, but `Rule`/`ConditionType`'s columns use PostgreSQL's `JSONB` type (`sqlalchemy.dialects.postgresql.JSONB`), which has no SQLite compiler support (`UnsupportedCompilationError: can't render element of type JSONB` when attempting `CREATE TABLE`) — confirmed by trying it directly rather than assuming. Adding SQLite-variant support to the JSONB columns would be a model change outside this task's scope, so I used compiled-SQL-statement inspection (`literal_binds=True`) plus a small hand-written filtering fake session instead, which verifies the same scoping logic without needing a real Postgres connection or touching the ORM models.

## Fix Iteration 1

Addressed both Important findings from the iteration-1 review (`task-13-review-iter-1.md`, verdict REQUEST_CHANGES).

### Finding #1 — Missing HTTP-layer tests for `GET/PATCH/DELETE /rules/{id}`

Added a new `TestRuleDetailEndpoints` class to `backend/tests/test_rules.py` with 17 `TestClient`-based end-to-end tests covering all three `/rules/{id}` routes, using the same `app.dependency_overrides` pattern (`get_current_user`/`get_db`) already established for `POST /condition-types`/`POST /categories` in this task and for `test_auth.py`/`test_chart_service.py` in prior tasks:

- **`GET /rules/{id}`**: 200 for owner, 403 for a non-owner requesting another user's private rule, 200 for an admin fetching any rule, 404 when the id doesn't exist, 401 with no `Authorization` header.
- **`PATCH /rules/{id}`**: 200 (with the updated field reflected in the response body) for owner, 403 for a non-owner on a user rule, 403 for a non-admin on an admin rule, 200 for an admin on an admin rule, 404 when missing, 401 with no header.
- **`DELETE /rules/{id}`**: 204 for owner (asserting `db.delete` was awaited with the correct rule), 403 for a non-owner on a user rule (asserting `db.delete` was **not** awaited), 403 for a non-admin on an admin rule, 204 for an admin on an admin rule, 404 when missing, 401 with no header.

These now exercise the actual FastAPI route decorators, dependency resolution order, `{rule_id}` path-param binding, and `response_model` serialization — not just `rule_service` called directly in Python, which is what the pre-existing `TestGetRuleForUser`/`TestModifyPermissions` classes tested and continue to test as a separate, faster unit-test layer.

### Finding #2 — Existence-leak inconsistency between GET and PATCH/DELETE

Read `plan.md`'s Task 13 acceptance criteria directly to confirm exact wording before deciding: *"`PATCH /rules/{id}` and `DELETE /rules/{id}` return 403 if the authenticated user is not the rule owner (for user rules) or not Admin (for admin rules)"* — this is an explicit, un-ambiguous AC for PATCH/DELETE's status code. There is no equivalent AC anywhere in the plan or requirements.md constraining what status code `GET /rules/{id}` must return for the same "exists but not visible" scenario — the 404 choice for GET was this task's own original design decision (documented in the original summary and in the code, but not cross-checked against PATCH/DELETE's behavior at the time).

**Decision: made `GET /rules/{id}` consistent with `PATCH`/`DELETE` by changing it to return 403 (not 404) for an existing-but-invisible rule, rather than changing PATCH/DELETE to 404.**

Reasoning:
- Changing PATCH/DELETE to 404 was explicitly ruled out by the fix-iteration dispatch since it would directly contradict the plan's literal, unambiguous AC wording for those two routes.
- Changing GET to 403 does not violate any stated AC (confirmed by reading the plan's Task 13 section — no AC constrains GET's status code for this case), and it closes the actual leak: previously, an attacker could distinguish "rule doesn't exist" from "rule exists but is private" by issuing a PATCH/DELETE (403) instead of a GET (404) — so the anti-enumeration protection on GET was already fully defeated by the sibling routes on the same resource. Making all three routes agree (404 = no such id at all; 403 = exists, not permitted) removes the oracle rather than just hiding it on one of three routes.
- This is now an explicit, documented decision rather than an accidental gap: `backend/app/services/rule_service.py`'s module docstring has a new "Existence-leak design decision" section explaining the reasoning, `get_rule_for_user`'s docstring cross-references it, and `backend/app/routers/rules.py`'s `get_rule` handler docstring also cross-references it.

Files touched for this finding: `backend/app/services/rule_service.py` (`get_rule_for_user` now raises `403` instead of `404` for the exists-but-invisible case; module docstring updated), `backend/app/routers/rules.py` (`get_rule` docstring updated to describe the new 403 behavior), `backend/tests/test_rules.py` (renamed/updated `test_non_owner_gets_404_for_private_rule` → `test_non_owner_gets_403_for_private_rule` in `TestGetRuleForUser`, and the new `TestRuleDetailEndpoints.test_get_rule_by_id_returns_403_for_non_owner_on_user_rule` asserts the same at the HTTP layer).

### Suggestions not acted on (deferred, documented per dispatch instructions)

- **`require_admin` duplication** (`condition_types.py`/`categories.py`): left as-is. Consolidating into `app/auth.py` would modify a file from Task 11 that is already committed/approved outside this task's file list; the dispatch instructions say to fix suggestions "only if trivial" and not scope-creep into other tasks' approved files. Noted here for a future task (the reviewer already flagged Task 20 as a likely third call site) to pick up deliberately rather than as an incidental side effect of this fix cycle.
- **No FK-existence validation on `category_id`**: left as-is — explicitly called out by the reviewer as "not covered by this task's AC list" and non-blocking; adding it now would be new behavior beyond what iteration 1 asked to fix.

### Files Modified

- `backend/app/services/rule_service.py` — MODIFY: `get_rule_for_user` raises 403 (not 404) for exists-but-invisible rules; module docstring documents the design decision.
- `backend/app/routers/rules.py` — MODIFY: `get_rule` docstring updated to reflect the 403 behavior.
- `backend/tests/test_rules.py` — MODIFY: updated one existing unit test's expected status code; added `TestRuleDetailEndpoints` (17 new `TestClient` end-to-end tests for `GET`/`PATCH`/`DELETE /rules/{id}`).

### Verification

- Tests: PASS — `pytest tests/` in `backend/` (via `.venv`): **219 passed, 1 warning, 0 failures** (202 baseline + 17 new tests in `TestRuleDetailEndpoints`; no regressions).
- Lint: NOT_RUN — no linter configured for the Python backend (unchanged precedent).
- Typecheck: NOT_RUN — no mypy/pyright configured (unchanged precedent).
- Build: PASS — `python -c "from app.main import app"` succeeds; all five `/rules` routes plus `/condition-types`/`/categories` still registered correctly.
