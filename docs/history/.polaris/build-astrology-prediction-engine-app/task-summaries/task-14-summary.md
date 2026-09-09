# Task 14 Summary: Rule Evaluation Engine

## What Was Implemented

Implemented the rule evaluation service and the `POST /evaluate` endpoint, per plan.md Task 14 (lines ~345-374). The evaluator recursively walks a rule's `condition_tree` (AND/OR/LEAF) against a fully computed chart (the dict `app/services/chart_service.py::generate_chart` returns), dispatching each LEAF node to one of 11 condition-specific checker functions.

- **`backend/app/services/evaluator.py`** (NEW) —
  - `evaluate_tree(node, chart_data) -> bool`: AND (`all()` over children, short-circuits False), OR (`any()` over children, short-circuits True), LEAF (dispatches via `CONDITION_CHECKERS[conditionType]`). An AND with empty `children` is vacuously `True`; an OR with empty `children` is vacuously `False`. Raises `ValueError` for an unrecognised node `type` or an unregistered `conditionType`.
  - `evaluate_rule(condition_tree, chart_data)`: thin alias over `evaluate_tree`.
  - `evaluate_rules(rules, chart_data) -> List[Any]`: evaluates a list of ORM `Rule`-like objects (anything with a `.condition_tree` attribute), returning the matched subset. A rule whose tree raises `ValueError` (malformed tree / unknown condition type) is treated as non-matching rather than aborting the whole batch.
  - `apply_divisional_chart(chart_data, divisional_chart) -> Dict[str, Any]`: implements the "divisional chart target is applied by substituting the requested varga's planet positions into chart_data before evaluation" acceptance criterion. Returns a deep copy with `planets` replaced by `chart_data["divisional_charts"][divisional_chart]` and a rebuilt Whole-Sign `chalit` (`natal_house == chalit_house`, since vargas have no independent quadrant house-cusp system) computed relative to the substituted Ascendant's `sign_index`. Raises `ValueError` for an unknown chart name or a chart with no `Ascendant` entry.
- **`backend/app/services/conditions/__init__.py`** (NEW) — `CONDITION_CHECKERS: Dict[str, ConditionChecker]` registry mapping the 11 condition-type slugs to each submodule's `check(params, chart_data) -> bool`.
- **11 checker modules** (all NEW, under `backend/app/services/conditions/`):
  - `planet_in_house.py` — reads `chart_data["chalit"]`'s `natal_house` (default) or `chalit_house` (`house_type: "chalit"`) field. Never derives house from `house_cusps` (tropical) — a project-wide, previously-bitten coordinate-system gotcha.
  - `planet_in_sign.py` — matches by `sign` (case-insensitive name) or `sign_index` against `chart_data["planets"]`.
  - `planet_in_nakshatra.py` — matches by `nakshatra` (case-insensitive name) or `nakshatra_index`.
  - `planet_in_pada.py` — matches `pada` (1-4).
  - `planet_state.py` — `exalted` / `debilitated` / `own_sign` / `combust` (within 8° of the Sun's longitude). Classical exaltation/debilitation/own-sign tables (no such tables existed anywhere in the codebase) are kept local to this module rather than added to `app/astro/constants.py`, which is outside this task's file list. Sun-vs-Sun `combust` is always `False`.
  - `retrograde.py` — `retrograde` param (default `True`) lets a rule also assert "is direct".
  - `aspect.py` — `aspectSystem: "vedic"` implements all 7 graha drishti aspects (universal 7th for every planet; Mars +4th/8th; Jupiter +5th/9th; Saturn +3rd/10th) from `chalit`'s `natal_house`; `aspectSystem: "western"` implements conjunction (±10°), sextile (±6°), square (±8°), trine (±8°), opposition (±10°) via angular separation of `chart_data["planets"]` longitudes; when `aspectType` is omitted, passes if any of the 5 western aspects matches.
  - `house_lord.py` — determines the sign occupying `house` via Whole-Sign from the sidereal Ascendant, looks up that sign's traditional 7-classical-planet ruler, and checks the ruler's `chalit` `natal_house` against `placed_in_house`.
  - `kp_sublord.py` — looks up `star_lord`/`sub_lord` (default)/`sub_sub_lord` against `chart_data["kp_cusps"]` (by `house`) or `chart_data["kp_planet_sublords"]` (by `planet`); no re-computation, `chart_service` already provides both.
  - `kp_significator.py` — checks `planet in chart_data["kp_significators"][str(house)]`.
  - `yoga.py` — always returns `True` (manual assertion per requirements.md #22 / locked decision #5; the engine trusts the rule creator).
- **`backend/app/routers/evaluate.py`** (NEW) — `POST /evaluate` accepting `kundli_id`, `house_system` (`Field(default="P", pattern="^[PW]$")`), optional `divisional_chart`. Follows the auth-before-db dependency ordering established in Task 11. Steps: `generate_chart` (404 if kundli not found, 422 for other `ValueError`s) → optional `apply_divisional_chart` substitution (422 for an unknown chart name) → `rule_service.list_rules(db, user)` for Task 13's visibility scoping (own + admin rules for a non-admin, all rules for an admin) → `evaluate_rules` → group matches by category name (resolved via a `Category` lookup on the distinct `category_id`s present; `category_id is None` groups under `"Uncategorized"`) → sort each group by `(-strength, is_admin_rule)`, so ties put user rules ahead of admin rules, per the acceptance criterion.
- **`backend/app/main.py`** (MODIFY) — registered `evaluate_router` alongside the existing routers.

No prior task defines the exact JSON shape of `condition_tree` nodes (the rule-builder UI that will author them is Task 15/16). This module establishes it as the first consumer: `{"type": "AND"|"OR", "children": [...]}` and `{"type": "LEAF", "conditionType": "<slug>", "params": {...}}` — documented in `evaluator.py`'s module docstring, and cross-checked against `test_rules.py`'s pre-existing `_make_rule()` fixture, which already independently used the identical `{"type": "AND", "children": []}` shape.

### Testing

`backend/tests/test_evaluator.py` (NEW), 74 tests, no live PostgreSQL or Swiss Ephemeris required. Fixture planets/chalit entries are built with plain dicts computed via simple int-division sign/nakshatra/pada math mirroring `app/astro/ephemeris.py::_build_planet_data`'s formulas — the same lightweight-fixture convention `test_kp.py` already uses.

- **`evaluate_tree`**: AND all-true / any-false; OR one-passing-one-failing (the plan-mandated case) / all-false; empty-children vacuous truth/falsity for both AND and OR; a nested AND/OR tree; unknown node `type` and unknown `conditionType` both raise `ValueError`; `evaluate_rule` alias.
- **`evaluate_rules`**: returns only the matched subset; a malformed rule (unknown `conditionType`) is skipped without aborting evaluation of the other rules.
- **Each of the 11 checkers**: `planet_in_house` (natal vs. chalit house_type, unknown planet); `planet_in_sign` (name case-insensitivity, sign_index, mismatch); `planet_in_nakshatra` (name, index, mismatch); `planet_in_pada` (self-consistent pada assertions, avoiding hand-computed float/rounding fragility); `planet_state` (Mars exalted in Capricorn, Sun debilitated in Libra, Moon own-sign in Cancer, not-exalted-elsewhere, combust within/outside the 8° orb, Sun-cannot-be-combust-with-itself); `retrograde` (both directions, default `True`); `aspect` vedic (Mars's special 8th-house aspect, the universal 7th-house aspect, a non-matching house diff) and western (all 5 aspect types at their exact target angle, "any type" matching, outside-all-orbs); `house_lord` (correct/incorrect placement, missing Ascendant); `kp_sublord` (house-cusp and planet targets, all 3 `lord_type`s, wrong lord, neither `house` nor `planet` given); `kp_significator` (present/absent/missing house key); `yoga` (always `True` regardless of params).
- **`apply_divisional_chart`**: substitutes `planets` correctly, rebuilds Whole-Sign `chalit` from the varga Ascendant, does not mutate the input `chart_data`, raises `ValueError` for an unknown chart name and for a chart missing its `Ascendant` entry.
- **`POST /evaluate` via `TestClient`**: 401 with no `Authorization` header; 422 for an invalid `house_system`; 404 when `generate_chart` raises "not found"; 422 for an unknown `divisional_chart`; matched rules grouped under the resolved category name; `category_id = None` groups under `"Uncategorized"`; sort order is strength-descending with a strength tie broken user-rule-before-admin-rule; and an end-to-end check that `divisional_chart="D9"` causes a rule keyed on the varga's (not the D1's) planet sign to match — exercising the substitution wiring inside the endpoint itself, not just the unit-tested `apply_divisional_chart` function.

A `_EvaluateDB` fake `AsyncSession` (returns rules on the first `execute()` call for `rule_service.list_rules`, categories on subsequent calls for `_resolve_category_names`) follows the same call-counting mock-session convention `test_chart_service.py` already established.

## Files Modified / Created

- `backend/app/services/evaluator.py` — NEW
- `backend/app/services/conditions/__init__.py` — NEW
- `backend/app/services/conditions/planet_in_house.py` — NEW
- `backend/app/services/conditions/planet_in_sign.py` — NEW
- `backend/app/services/conditions/planet_in_nakshatra.py` — NEW
- `backend/app/services/conditions/planet_in_pada.py` — NEW
- `backend/app/services/conditions/planet_state.py` — NEW
- `backend/app/services/conditions/retrograde.py` — NEW
- `backend/app/services/conditions/aspect.py` — NEW
- `backend/app/services/conditions/house_lord.py` — NEW
- `backend/app/services/conditions/kp_sublord.py` — NEW
- `backend/app/services/conditions/kp_significator.py` — NEW
- `backend/app/services/conditions/yoga.py` — NEW
- `backend/app/routers/evaluate.py` — NEW
- `backend/app/main.py` — MODIFY: registered `evaluate_router`
- `backend/tests/test_evaluator.py` — NEW

## Verification

- Tests: passed — `pytest tests/` → 293 passed (219 pre-existing + 74 new in `test_evaluator.py`), 0 failures, 0 regressions.
- Lint: skipped — no linter configured for the Python backend, consistent with Task 7/8/11/13 precedent.
- Typecheck: skipped — no mypy/pyright configured, consistent with Task 7/8/11/13 precedent.
- Build: passed — `python -c "from app.main import app"` succeeds; `POST /evaluate` appears in the route table alongside the existing chart/rules/condition-types/categories routes.

## Deviations

- **[design decision, first consumer]**: No prior task defines `condition_tree`'s JSON node shape. Established `{"type": "AND"|"OR", "children": [...]}` / `{"type": "LEAF", "conditionType": ..., "params": {...}}`, documented in `evaluator.py`'s docstring. This is consistent with (not contradicted by) `test_rules.py`'s pre-existing `_make_rule()` fixture, which already independently used `{"type": "AND", "children": []}`.
- **[design decision]**: Divisional (varga) charts have no independent quadrant house-cusp system, so "substituting the varga's planet positions into chart_data" is under-specified for house-based checkers (`planet_in_house`, `house_lord`, the vedic `aspect` system, all of which read `chart_data["chalit"]`). Resolved by rebuilding a synthetic Whole-Sign-only `chalit` (`natal_house == chalit_house`) from the substituted planets' `sign_index` relative to the substituted Ascendant — mirroring `compute_chalit_chart`'s own Whole-Sign formula. KP data (`kp_cusps`/`kp_planet_sublords`/`kp_significators`) is left untouched, since KP is a D1-only system in this project and divisional-chart KP is not part of any task's scope.
- **[design decision]**: `Rule.category_id` stores an id, not a name, and can be `null`. `/evaluate`'s grouping key is the category's `name` (resolved via one extra `Category` query on the distinct ids among matched rules), with `null` defaulting to `"Uncategorized"`.
- **[interpretation, open to review]**: The acceptance criterion "user rules appear above admin rules within the same category group" is applied as a secondary sort key alongside the stated primary "sorted by strength descending" — `sort key = (-strength, is_admin_rule)`. This means the user-before-admin ordering only takes effect as a strength tie-break, not as an override of the strength ordering; flagging this interpretation explicitly since the plan states both properties without specifying their precedence.
- **[out-of-scope discovery, not acted on]**: No exaltation/debilitation/own-sign/combust-orb constants existed anywhere in the codebase prior to this task. Added them as local module-level tables inside `planet_state.py` rather than to `app/astro/constants.py`, since that file is not in this task's MODIFY list.
- **[out-of-scope discovery, not acted on]**: requirements.md #26 / locked decision #10 (subscription-tier filtering of premium admin rules in `POST /evaluate`) is explicitly plan.md Task 20's responsibility, depending on Task 19's schema migration (`tier` column doesn't exist on `Rule` yet). `evaluate.py`'s `rule_service.list_rules(db, user)` call reuses exactly Task 13's existing visibility scoping (own + admin rules for non-admins, all rules for admins) with no tier filtering — consistent with the same deferral already noted in `task-13-summary.md`.
- No auto-fixes were required beyond the design decisions above; the underlying `chart_service`/`kp`/`vedic` layers (Tasks 6-8) already provided every field the checkers needed with no gaps.

## Fix Iteration 1

### Finding Addressed

Review iteration 1 (Critical #1) found that `POST /evaluate` returned the full `condition_tree` of matched **admin** rules to any authenticated non-admin caller, because the endpoint's `response_model=Dict[str, List[RuleResponse]]` reused Task 13's `RuleResponse` schema unconditionally — `RuleResponse` always serializes `condition_tree` regardless of who the caller is. This directly violated requirements.md #19a: *"The condition tree of admin rules is never exposed to end users — only name, description, tier, sentiment, strength, and summary are visible."* The reviewer reproduced it concretely against the live `app` instance with a non-admin caller and a matched admin rule.

Confirmed requirements.md #19a's exact wording myself before fixing: it restricts exposure of admin rules' condition trees specifically to *end users*, i.e. non-admin callers — it says nothing about hiding a tree from its own admin author, from any other admin, or from a non-admin viewing their own (non-admin) rule.

### Fix

**Scope decision: Option A (endpoint-local fix), not Option B (changing Task 13's `RuleResponse`).**

Reasoning: the vulnerability is fully containable within `POST /evaluate`'s own response construction without touching `app/schemas/rule.py`. Introduced `EvaluatedRuleResponse` in `backend/app/routers/evaluate.py` — a `RuleResponse` subclass that only redefines `condition_tree` as `Optional[Dict[str, Any]] = None` — and a `_serialize_rule(rule, user)` helper that builds each matched rule's response dict via `RuleResponse.model_validate(rule).model_dump()`, then sets `condition_tree = None` iff `rule.is_admin_rule and user.role != ADMIN_ROLE` (imported from `app.services.rule_service`). The endpoint's `response_model` was changed from `Dict[str, List[RuleResponse]]` to `Dict[str, List[EvaluatedRuleResponse]]`, and the final `return grouped` was changed to map every rule in each category group through `_serialize_rule(rule, user)` before returning. Grouping/sorting logic (on the raw ORM `Rule` objects, keyed on `.strength`/`.is_admin_rule`/`.category_id`) is unchanged — only the final serialization step was touched.

This is the smallest fix that satisfies #19a within Task 14's own endpoint: it does not reopen or modify Task 13's already-approved `RuleResponse` schema, `GET /rules`, or `rule_service.py`'s visibility-scoping logic (`list_rules`), all of which are out of Task 14's declared scope. Option B was not necessary — the leak's only current manifestation is in this endpoint's response construction, which is fully within Task 14's own files.

**Follow-up explicitly flagged (not silently deferred):** the reviewer noted, and I confirm by inspection, that `GET /rules` (Task 13, `backend/app/routers/rules.py`, using the same `RuleResponse` schema) has the identical latent issue — any admin rule returned by `GET /rules` to a non-admin caller today includes its full `condition_tree`, since `RuleResponse` has no caller-awareness. This was not flagged in either Task 13 review and is **not fixed by this iteration**, since Task 13's schema/router are out of Task 14's scope per the dispatch instructions. **This should be tracked as an explicit follow-up task** (e.g., either applying the same `Optional`-subclass + caller-aware-serialization pattern to `GET /rules`, or — if a future task touches `RuleResponse` for other reasons — considering Option B at that point to fix both endpoints from a single schema change).

### Files Touched

- `backend/app/routers/evaluate.py` — MODIFY: added `EvaluatedRuleResponse` (a `RuleResponse` subclass with `condition_tree: Optional[Dict[str, Any]] = None`), added `_serialize_rule(rule, user)`, imported `ADMIN_ROLE` from `app.services.rule_service`, changed the route's `response_model` to `Dict[str, List[EvaluatedRuleResponse]]`, and changed the final `return grouped` to serialize each rule via `_serialize_rule` before returning. Added a module-docstring section documenting the redaction and the Option A vs B scope decision.
- `backend/tests/test_evaluator.py` — MODIFY: added three tests to `TestEvaluateEndpoint`:
  - `test_non_admin_never_sees_matched_admin_rules_condition_tree` — a non-admin caller's response for a matched admin rule has `condition_tree: None` (and the raw tree content is absent from the response body entirely).
  - `test_admin_caller_still_sees_admin_rules_condition_tree` — an admin caller's response for the same matched admin rule still includes the full `condition_tree`.
  - `test_non_admin_still_sees_own_user_rules_condition_tree` — a non-admin caller's own matched user rule (`is_admin_rule=False`) is not over-redacted; its `condition_tree` is intact.

### Verification

- Tests: PASS — re-ran `pytest tests/` in `backend/` (via `.venv`): **296 passed, 1 warning (pre-existing pydantic deprecation, unrelated), 0 failures** (293 baseline from iteration 1's review re-run + 3 new tests in this iteration).
- Lint: NOT_RUN — no linter configured for the Python backend, consistent with prior-task precedent.
- Typecheck: NOT_RUN — no mypy/pyright configured, consistent with prior-task precedent.
- Build: PASS — `python -c "from app.main import app"` succeeds.

### Deviations

- **[out-of-scope discovery, explicitly flagged as follow-up, not acted on]**: `GET /rules` (Task 13, `backend/app/routers/rules.py`) reuses `RuleResponse` and has the same latent `condition_tree` exposure for admin rules viewed by non-admin callers. Not fixed in this iteration because it is Task 13's file/scope, not Task 14's — see "Follow-up explicitly flagged" above. This should be tracked as a new task/ticket rather than deferred silently again.
