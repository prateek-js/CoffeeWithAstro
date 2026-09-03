# Task 46 Review — Iteration 1

Reviewed: commit `ebf8636` (tier-personalized prediction engine) against plan.md Task 46 (Amendment 7), the summary, requirements.md, and repo conventions. Full diff read; verification run independently.

## Verdict
APPROVE

## Summary
The tier branch is correctly implemented and well-tested: tier resolution fails closed to FREE, model selection uses the configured premium/lite settings, rules-context filtering matches the Rule model's tier semantics (verified against `backend/app/models/rule.py`), unmarked-rule behavior is defined/documented/tested, quota flow is untouched, and the engine marker reaches both UIs. The auto-fix on Task 33's tests is legitimate and mechanical. No Critical or Important findings.

## Verification
- Backend pytest (targeted: `test_task46_tier_prediction.py` + `test_transit_forecast.py`): PASS — 23 passed
- Backend pytest (full suite): PASS — 507 passed
- Frontend jest (full suite): PASS — 39 suites / 268 tests (incl. 3 new PredictionOutput tests)
- Frontend `npx tsc --noEmit`: PASS
- Mobile `npx tsc --noEmit`: PASS
- Mobile `npx expo lint`: PASS (exit 0)
- Build: not rerun (Next build lint/tsc equivalent already covered by tsc + jest per repo convention; engineer reported build pass)

## Requirements Check (plan.md Task 46 ACs)
- [x] Premium → thinking model + premium-marked rules only; free → lite model + free-marked rules — met. `prediction_service.py:296-309` selects `GEMINI_PREMIUM_MODEL` vs `GEMINI_MODEL` from the resolved tier; `_filter_rules_for_tier` gates the rules context. Tested at `test_premium_uses_thinking_model_and_premium_rules` / `test_free_uses_lite_model_and_free_rules` with a mixed FREE/PREMIUM/unmarked ruleset, asserting the model kwarg and system-prompt contents.
- [x] Engine marker in response + surfaced in UI — `PredictionResponse.engine: Literal[...]` (schemas/prediction.py), pass-through in routers/prediction.py; web badge (`ENGINE_LABELS` + jest tests) and mobile badge (theme tokens, testID `prediction-engine-badge`).
- [x] Quota unchanged — `check_and_consume_quota(user_id, db, feature=FEATURE_PREDICTION)` remains first in the pipeline; `test_quota_consumed_with_prediction_feature` asserts feature + ordering; Task 42's per-feature config (`ai_quota_config.get_credit_rate`, default 1 for `prediction`) untouched.
- [x] Unmarked rules resolve sensibly, documented + tested — `_filter_rules_for_tier` docstring + `test_unmarked_rule_visible_to_both_tiers`. Verified against `backend/app/models/rule.py:58`: `tier` is a plain String, default `"FREE"` — the plan's flagged semantics check passes; the visible-to-both fallback for unknown values is a deliberate, documented choice.
- [x] Tier resolution fails closed — `subscription_service.get_subscription_tier` (line 44-52) returns `FREE_TIER` when no Subscription row exists; no unauthenticated path reaches the service (router is auth-gated), so unauthenticated/missing-subscription callers always get free behavior.
- [x] Tests per Testing: expectation — tier fixtures × markings matrix present (service-level filter unit tests + provider-mocked prompt assertions + endpoint marker test); frontend jest for display; mobile per Expo Go convention verified via tsc/lint.

## Auto-fix classification check (Task 33 tests in test_transit_forecast.py)
Legitimately mechanical. The three patches add `get_subscription_tier → "FREE"` and `list_rules → []` mocks (the standard mock-the-dependency convention those tests already use) and add `"engine": "free_lite"` to the endpoint service mock. No assertion about Task 33's guarded behavior was weakened — the degradation test still asserts a plain-text fallback, and the endpoint test still asserts the response contract. Correctly labeled as `[auto-fix]` in the summary.

## Findings

### Critical
None.

### Important
None.

### Suggestions
- **backend/tests/test_task46_tier_prediction.py:43 / 265**: the module-level `pytestmark = pytest.mark.asyncio` applies to the synchronous endpoint test `test_response_carries_engine_marker`, producing a PytestWarning on every run. A narrow `@pytest.mark.asyncio` on the async tests (or excluding the sync test) would silence it.
- **backend/app/services/prediction_service.py:287**: the broad `except Exception` around rules-context augmentation matches the chat_service Thinking-mode precedent, so it's convention-consistent — but note it also swallows programming errors (e.g. a bad rules prompt template) permanently, not just transient DB/provider failures. Consider scoping to expected failure classes in a later hardening pass.
- **backend/app/schemas/prediction.py:11-15**: the schema imports engine constants from `prediction_service`, creating a schema→service dependency. Works fine and keeps the Literal single-sourced; just flagging the layering in case the schema layer is ever deliberately kept service-free.
- **backend/app/services/prediction_service.py:80**: `_run_prediction`'s `monkeypatch=None` parameter in the test helper is never used — dead parameter.
- Deviation note in summary ("no write path yet lets admins set `tier=\"PREMIUM\"` on a rule") is accurately classified as out-of-scope and matches Task 19/20's known gap; the gating logic here will be fully exercisable once that write path exists.

## Requirements Compliance Notes
- Tier-parity of astro math is asserted (`test_astro_math_identical_across_tiers`); the premium side of `list_rules` double-gating (Task 20 excludes premium-marked admin rules at the source for FREE callers; `_filter_rules_for_tier` additionally gates user-owned rules) is defense-in-depth, correctly classified `[out-of-scope]` in the summary.
- `condition_tree` redaction holds: `_build_rules_context` renders only name/sentiment/strength/summary — verified no `condition_tree`/`description` leakage into the prompt path.
