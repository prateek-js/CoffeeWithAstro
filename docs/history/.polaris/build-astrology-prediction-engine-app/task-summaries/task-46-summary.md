# Task 46 Summary: Personalized Prediction Engine — Tier-Based Model + Rules Gating

## What Was Implemented

The prediction report (Task 33's engine + web/mobile Prediction screens) is now tier-personalized per Amendment 7: the caller's subscription tier selects which Gemini model generates the narrative and which admin rules appear in the prompt's rules context. The underlying astro math (Task 33's chart resolution + `transit_forecast.py` ingress scan) is identical for both tiers.

**Backend:**
- `backend/app/services/prediction_service.py` — `get_prediction` now resolves the caller's tier via `subscription_service.get_subscription_tier` (no Subscription row → FREE) after quota consumption and branches:
  - **PREMIUM** → `settings.GEMINI_PREMIUM_MODEL` (thinking model, default `gemini-2.5-pro`); rules context filtered to premium-marked rules; engine marker `"premium_thinking"`.
  - **FREE** → `settings.GEMINI_MODEL` (instant/lite model, default `gemini-2.0-flash`); rules context filtered to free-marked rules; engine marker `"free_lite"`.
- Rules gating (`_filter_rules_for_tier`): the rules context comes from `rule_service.list_rules` scoped to the **real requesting user** (same discipline as Task 42's Thinking mode — own rules + admin rules, tier re-derived at the source), passed through `evaluate_rules`, then tier-filtered. Defined resolution (documented in code and tested): `tier="PREMIUM"` → premium-only; `tier="FREE"` → free-only (contexts are symmetric — a rule marked for one tier is excluded from the other's prompt); **unmarked/blank/unknown values → visible to both tiers** (deliberately included rather than silently dropped; applies only to legacy/hand-edited rows since the column defaults to "FREE"). Only end-user-visible rule fields are rendered — never `condition_tree` (Task 38 redaction). A rules-context failure degrades gracefully to a context-less narrative (mirroring chat_service Thinking mode).
- `backend/app/services/ai_provider.py` — `generate_text` gained an optional `model` parameter (default None → `settings.GEMINI_MODEL`); chat/coffee callers unchanged.
- `backend/app/config.py` — added `GEMINI_PREMIUM_MODEL` (default `gemini-2.5-pro`); documented in `backend/.env.example`.
- `backend/app/schemas/prediction.py` — `PredictionResponse.engine: Literal["premium_thinking", "free_lite"]`.
- `backend/app/routers/prediction.py` — passes the service's engine marker through to the response.
- Quota flow unchanged: `check_and_consume_quota(user_id, db, feature=FEATURE_PREDICTION)` via Task 42's per-feature config, still first in the pipeline (asserted by tests).

**Web:**
- `frontend/hooks/usePrediction.ts` — `PredictionData` gained `engine: "premium_thinking" | "free_lite"`.
- `frontend/components/predictions/PredictionOutput.tsx` — a tier-basis badge (`data-testid="prediction-engine-badge"`) above the narrative: "Premium — Deep Thinking analysis" or "Free — Instant analysis", with an exported `ENGINE_LABELS` map.
- New jest suite `frontend/components/predictions/PredictionOutput.test.tsx` — premium/free badge labels + narrative/highlights regression.

**Mobile:**
- `mobile/lib/api.ts` — `PredictionData` gained the `engine` field.
- `mobile/app/(tabs)/kundlis/[id]/predictions.tsx` — engine badge (testID `prediction-engine-badge`) rendered inside the reading card, using theme tokens (pre-check color discipline); themed per the Task 39 convention.

## Files Modified
- `backend/app/services/prediction_service.py` — tier branch (model + rules filter), rules-context assembly, engine marker, `GEMINI_PREMIUM_MODEL` selection
- `backend/app/services/ai_provider.py` — optional `model` parameter on `generate_text`
- `backend/app/config.py` — `GEMINI_PREMIUM_MODEL` setting
- `backend/.env.example` — documented `GEMINI_PREMIUM_MODEL`
- `backend/app/schemas/prediction.py` — `engine` Literal field on `PredictionResponse`
- `backend/app/routers/prediction.py` — engine marker pass-through + docstrings
- `backend/tests/test_task46_tier_prediction.py` — NEW: 12 tests
- `backend/tests/test_transit_forecast.py` — 3 Task 33 tests updated for the new tier/rules dependencies (auto-fix; see Deviations)
- `frontend/hooks/usePrediction.ts` — `engine` field on `PredictionData`
- `frontend/components/predictions/PredictionOutput.tsx` — engine badge + `ENGINE_LABELS`
- `frontend/components/predictions/PredictionOutput.test.tsx` — NEW: 3 jest tests
- `mobile/lib/api.ts` — `engine` field on `PredictionData`
- `mobile/app/(tabs)/kundlis/[id]/predictions.tsx` — engine badge rendering

## Verification
- Tests (backend pytest, full suite): **passed** — 507 passed (12 new in `test_task46_tier_prediction.py`); 3 pre-existing Task 33 tests updated to patch the new tier/rules dependencies.
- Tests (frontend jest, full suite): **passed** — 39 suites / 268 tests (incl. 3 new PredictionOutput tests).
- Typecheck: frontend `npx tsc --noEmit` **passed**; mobile `npx tsc --noEmit` **passed**.
- Lint: mobile `npx expo lint` **passed** (exit 0); frontend has no separate lint script (Next build includes its lint pass).
- Build: `npm run build` **passed** — compiled successfully.
- Mobile Expo Go: per Tasks 22/39/40 convention, interactive rendering of the badge could not be exercised in CI — verified by tsc/lint and code walkthrough against the backend schema.

## Acceptance Criteria Verification
- Premium → thinking model + premium-marked rules only; free → lite model + free-marked rules only: `test_premium_uses_thinking_model_and_premium_rules` / `test_free_uses_lite_model_and_free_rules` (assert the model kwarg and prompt contents against a mixed FREE/PREMIUM/unmarked ruleset, provider mocked).
- Engine marker in response + surfaced in UI: `test_response_carries_engine_marker` (endpoint) + web/mobile badge tests.
- Quota flow unchanged: `test_quota_consumed_with_prediction_feature` (feature=FEATURE_PREDICTION, called first).
- Unmarked tier resolution: `test_unmarked_rule_visible_to_both_tiers` + code docstring.
- Tier-parity of astro math: `test_astro_math_identical_across_tiers`.
- Prompt receives the correct filtered ruleset: asserted via the mocked `generate_text` system prompt per tier; rules scoped to the real user (`test_rules_scoped_to_real_requesting_user`).

## Deviations
- **[auto-fix]**: The three pre-existing Task 33 tests in `backend/tests/test_transit_forecast.py` (service-level success/degradation, endpoint success) did not patch the newly added `subscription_service.get_subscription_tier` / `rule_service.list_rules` calls in `get_prediction` and failed. Updated them to patch those dependencies (free-tier default, empty rules) and added the `engine` value to the endpoint mock — same mock-the-dependency convention they already used. — Files: `backend/tests/test_transit_forecast.py`
- **[out-of-scope]**: `rule_service.list_rules` already excludes premium-marked *admin* rules for FREE callers at the source (Task 20), so the service-level `_filter_rules_for_tier` gate is the defense for user-owned rules and unmarked rows; both layers are active and tested.
- **[out-of-scope]**: There is still no write path (RuleCreate/RuleUpdate) that lets admins set `tier="PREMIUM"` on a rule (noted in Task 19's summary as a Task 20+ gap) — the tier gating implemented here is fully exercised only once such a write path exists. Not changed in this task.
