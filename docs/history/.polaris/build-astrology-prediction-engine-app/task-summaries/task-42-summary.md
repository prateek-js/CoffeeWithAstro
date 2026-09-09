# Task 42 Summary: Barista Astro AI — Mobile-Only Chat, Instant/Thinking Modes, Simulated Credit Packs

## What Was Implemented

All five Task 42 requirements (Amendment 7 governs): the token economy became configuration-driven, chat gained a premium-only Thinking mode, the web chat surface was removed, and simulated credit packs went live on both platforms.

**Backend (quota economy → config):**
- **CREATE `backend/app/ai_quota_config.py`** — single source of truth, env-overridable and read *dynamically per call* (not at import), so changing the env changes actual consumption without code edits at call sites:
  - `get_free_questions_limit()` — default Y=10 (`AI_FREE_QUESTIONS_LIMIT`), bad overrides fail closed to the default.
  - `get_credit_rate(feature)` — per-feature credits-per-use for `chat` / `prediction` / `coffee_reading` (`AI_CREDIT_RATE_<FEATURE>`), default 1, clamped to ≥1 (never free by misconfiguration).
  - `CREDIT_PACKS` — exactly 3 packs: `pack-500` (500), `pack-1000` (+10% → 1100), `pack-5000` (+20% → 6000), fixed placeholder ₹ prices.
  - Placement note: plan named `backend/app/config/ai_quota_config.py`, but an `app/config` package would shadow the existing pydantic `app/config.py`; the plan's "or equivalent module" allowance was used (`backend/app/ai_quota_config.py`), documented in the module docstring.
- **`backend/app/services/ai_quota.py`** — `check_and_consume_quota(user_id, db, *, feature=FEATURE_CHAT)`: reads the limit and the feature's rate from config at call time; deducts `rate` (not flat 1) only when the free allowance is spent. Fail-closed (row-less → 402) and `SELECT ... FOR UPDATE` row-lock semantics preserved. `FREE_QUESTIONS_LIMIT = 10` kept only as a backwards-compat alias, documented as not the enforcement source.
- **`backend/app/services/prediction_service.py` + `backend/app/routers/coffee_reading.py`** — consume via `FEATURE_PREDICTION` / `FEATURE_COFFEE_READING` (default 1 = behavior unchanged).
- **`backend/app/services/chat_service.py`** — Thinking mode: a FREE-tier user requesting `mode="thinking"` raises `ThinkingUpgradeRequiredError` **before quota is consumed** (never charged for an unusable mode; works even with a positive token balance). Premium Thinking augments the system prompt with the user's matched rules-engine context (via `rule_service.list_rules` + `evaluate_rules`; only end-user-visible rule fields — never `condition_tree`, per Task 38 redaction) in addition to the chart summary; rules-context failures degrade gracefully to a context-less Thinking reply. Response carries `"mode": "instant" | "thinking"`.
- **`backend/app/routers/ai_chat.py` + `backend/app/schemas/ai_chat.py`** — `ChatRequest.mode` (`Literal["instant","thinking"]`, default instant); router resolves the caller's tier via `subscription_service.get_subscription_tier` and maps `ThinkingUpgradeRequiredError` → 403 `{"error": "thinking_upgrade_required", "message": …up-sell…}`.
- **`backend/app/routers/subscription.py`** — `POST /subscription/purchase-pack`: validates `pack_id` against the catalog (unknown → 422 `unknown_pack`), reads the Subscription row `FOR UPDATE` (same row-lock discipline as the quota helper → concurrent purchases serialize, no lost credits), credits base + bonus to `tokenBalance`, commits. Row-less caller → 402 (fail-closed). Response: `{pack_id, credits_added, new_token_balance, simulated: true}`.

**Web (chat removed; packs added):**
- REMOVED the web Barista Chat surface per Amendment 7 (each verified consumer-free first): `frontend/app/dashboard/kundlis/[id]/barista-chat/`, `frontend/components/ai/ChatInterface.tsx`, `frontend/hooks/useBaristaChat.ts` (only comment references in `usePrediction`/`useCoffeeReading` remain — comments updated where stale), the "Barista Chat" nav link on the kundli detail page (replaced with a comment explaining the mobile-only move), the `barista-chat` entry in `frontend/lib/spec-catalog.ts` (replaced with a removal note), and **`frontend/app/api/ai/chat/route.ts`** — the proxy had no remaining consumer (mobile calls FastAPI directly), so it was removed per the plan's "retain only if still referenced; otherwise remove".
- CREATE `frontend/app/api/subscription/purchase-pack/route.ts` — POST proxy to FastAPI's purchase endpoint using the `resolveSession` + `getBackendToken` pattern (works for both the web cookie session and mobile bearer tokens), forwarding 401/422/402/502 verbatim.
- `frontend/components/subscription/TokenPurchaseModal.tsx` — rewritten from the Task 21 "Coming soon" placeholder: it now lists the three real backend packs (500 / 1100 / 6000) with a visible **"Simulated checkout — no real payment is taken"** note, calls the new proxy, and renders per-pack success (+credits added) or inline error (422 unknown-pack message). Consumed unchanged by `SubscriptionBadge`, `PredictionView`, `CoffeeReaderView`.
- Admin: no changes needed — the admin Users tab already shows subscription tier (Task 24's read/tier flow); no new admin CRUD required by the plan.

**Mobile (rebrand, modes, packs):**
- `mobile/lib/api.ts` — `postAiChat` now sends `mode` and returns the response's `mode` marker; `ChatMode` type; `CREDIT_PACKS` display mirror + `purchaseCreditPack()` via the web proxy route (`WEB_API_URL`, bearer-token compatible through `resolveSession`).
- `mobile/app/(tabs)/kundlis/[id]/ai-chat.tsx` — fully rebranded "Barista Astro AI": an Instant/Thinking mode selector (Thinking ✦); a Thinking up-sell banner for FREE users on 403 `thinking_upgrade_required` (even with tokens); the 402 `quota_exhausted` prompt now reads "Subscribe to PREMIUM, or buy tokens (valid for Instant answers)" and its CTA opens a bottom-sheet simulated pack purchase (per-pack Buy → `purchaseCreditPack` → balance updates; simulated-checkout note rendered). Themed per the Task 39 convention.
- `mobile/components/subscription/UpgradePrompt.tsx` — added an optional `onCtaPress` prop (default unchanged "Coming soon" behavior preserved for existing callers).

## Acceptance Criteria Verification

- **Config changes consumption without call-site edits** — helpers re-read `os.environ` per call; `test_env_free_limit_changes_actual_allowance` / `test_env_rate_changes_actual_token_deduction` / `test_per_feature_rates_independent` prove it (e.g. `AI_CREDIT_RATE_CHAT=3` debits 3, `AI_FREE_QUESTIONS_LIMIT=2` ends the free allowance at 2).
- **Web chat fully removed** — page/component/hook/proxy/nav link/spec-catalog entry deleted; `next build` passes and the route manifest contains neither `/dashboard/kundlis/[id]/barista-chat` nor `/api/ai/chat`.
- **Thinking gate** — FREE + positive balance → 403 `thinking_upgrade_required` (service-level test asserts rejection *before* quota, so no charge; endpoint-level test asserts the 403 up-sell payload). PREMIUM Thinking → prompt contains the matched rules ("Saturn deep-dive", "Delayed partnerships") and response is `mode: "thinking"`.
- **Subscribe-or-buy-tokens after allowance** — mobile 402 flow renders the new prompt; CTA opens the pack sheet; purchased tokens enable Instant (charged via the quota helper).
- **Pack purchase** — success credits base+bonus (500 / 1100 / 6000, tested); unknown pack → 422 with balance untouched; row-lock asserted via captured SQL containing `FOR UPDATE`; sequential purchases credit fully; row-less caller → 402; unauthenticated → 401.
- **Per-feature rates default 1 = unchanged behavior** — `test_default_behavior_unchanged_flat_1_to_1` plus the entire pre-existing `test_ai_quota.py` suite passing **unmodified** (it was not touched).

## Verification

- Tests (backend pytest, full suite): **passed** — 494 passed (incl. 28 new Task 42 tests in `backend/tests/test_task42_quota_config_and_packs.py`; existing `test_ai_quota.py` unmodified and green).
- Tests (frontend jest): **passed** — 33 suites / 223 tests (incl. 7 new for the purchase-pack proxy: cookie-session success/forwarding, 401-no-session, 422 missing pack_id, upstream 422 passthrough, 502, bearer-token auth success + invalid-token 401).
- Typecheck: frontend `npx tsc --noEmit` **passed**; mobile `npx tsc --noEmit` **passed**.
- Lint: mobile `npx expo lint` **passed** (exit 0). Frontend has no separate lint script in `package.json` (Next build includes its lint pass).
- Build: `npm run build` **passed** — compiled successfully; `/api/subscription/purchase-pack` in the manifest; chat routes absent.
- Mobile Expo Go: per Tasks 22/40 convention, interactive flows (mode selector rendering, up-sell banners, pack sheet, real replies) could not be exercised in CI — verified by tsc/lint/type-level checks and code walkthrough against the backend schemas.

## Deviations

- **[pre-existing work absorbed]**: the working tree already contained the backend half of Task 42 (config module, quota/chat/pack changes, and the new pytest file) — uncommitted work in the tree when this task started. It was verified (tests green, semantics match Amendment 7), kept as the implementation, and completed with the web removal, pack UI on both platforms, mobile rebrand/mode work, and the jest suite. Documented here rather than redone.
- **[auto-fix]**: plan's file path `backend/app/config/ai_quota_config.py` would shadow the existing pydantic `app/config.py` → placed at `backend/app/ai_quota_config.py` under the plan's "or equivalent" allowance. — Files: `backend/app/ai_quota_config.py`
- **[auto-fix]**: pre-check rule disallows raw color values — replaced the mobile pack-sheet backdrop's hardcoded rgba/hex with theme tokens. — Files: `mobile/app/(tabs)/kundlis/[id]/ai-chat.tsx`
- **[auto-fix]**: stale doc references to `/api/ai/chat` in `frontend/app/api/prediction/route.ts` cleaned during the removal. — Files: `frontend/app/api/prediction/route.ts`, `frontend/lib/spec-catalog.ts`
- **[out-of-scope]**: comment-only references to `useBaristaChat` remain in `frontend/hooks/usePrediction.ts` / `useCoffeeReading.ts` docstrings describing the *pattern* they mirror — left as historical references (the file they name no longer exists; cosmetic doc drift only).
- **[out-of-scope]**: mobile 403 handling distinguishes the Thinking up-sell from an ownership 403 via the error body; `ApiError` currently doesn't expose a parsed `detail` field, so the discrimination is best-effort — noted as a hardening follow-up (mobile error typing), not changed here.

## Notes

- Pack prices are fixed placeholders (₹1000 / ₹2000 / ₹7000) defined in the backend config; real payments are Task 43's placeholder.
- Free-allowance tracking remains shared across features (single `freeQuestionsUsed` counter) — the historical behavior, deliberately unchanged.

## Fix Iteration 1

Addressed both Important findings from task-42-review-iter-1.md (commit `9a3d717`).

## Findings Addressed
- [Finding 1 — mobile 403 error-shape mismatch]: `mobile/app/(tabs)/kundlis/[id]/ai-chat.tsx` now reads the FastAPI envelope from `ApiError.body` (`{"detail": ...}`) instead of the nonexistent `err.detail`. The Thinking up-sell fires ONLY on the explicit `detail.error === "thinking_upgrade_required"` marker; every other 403 (including kundli-ownership denials) renders as the generic "You do not have access to this kundli." error. The old `(!detailMessage && !errorText)` fallback that mislabeled every 403 as the up-sell was removed.
- [Finding 2 — Thinking rules-context used a synthetic user]: `chat_service.py` no longer uses a module-level synthetic `UserContext(user_id="barista-thinking-rules")`. A `_rule_eval_user_context(user_id)` helper now builds the context from the real requesting user, so `rule_service.list_rules` scopes to the user's own rules + admin rules AND re-derives the caller's actual tier — a PREMIUM Thinking user now sees premium-marked admin rules and their own rules in the prompt. Backend tests updated: the existing augmentation test now asserts `list_rules` receives a `UserContext` with the real `user_id`/`role`; a new integration test (`test_premium_thinking_rules_context_uses_real_tier`) proves premium-tier rule resolution reaches the prompt.

## Files Modified
- `backend/app/services/chat_service.py` — replaced the synthetic `_RULE_EVAL_USER_CONTEXT` constant with a per-request `_rule_eval_user_context(user_id)` helper; Thinking mode passes the real user context to `rule_service.list_rules`.
- `backend/tests/test_task42_quota_config_and_packs.py` — asserted the real `UserContext` reaches `list_rules`; added `test_premium_thinking_rules_context_uses_real_tier` integration test; captured the previously-uncaptured `mock_list_rules` handle.
- `mobile/app/(tabs)/kundlis/[id]/ai-chat.tsx` — 403 handler reads `err.body.detail.error` (the actual FastAPI/`ApiError.body` shape) and only treats `thinking_upgrade_required` as the up-sell; all other 403s are generic errors.

## Verification
- Tests: passed — backend pytest 495 passed (full suite, incl. 29 Task 42 tests)
- Lint: passed — mobile `expo lint` exit 0
- Typecheck: passed — mobile `tsc --noEmit` exit 0
- Build: skipped — no build surface changed beyond the mobile screen and backend service (mobile has no CI-exercisable build per Task 22/40 convention)

## Deviations
None. Both fixes are within the review's prescribed scope and approach.
