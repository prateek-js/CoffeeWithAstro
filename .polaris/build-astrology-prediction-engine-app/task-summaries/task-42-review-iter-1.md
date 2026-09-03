# Task 42 Review — Iteration 1

Commit: `21e9f37` (branch `polaris/build-astrology-prediction-engine-app`)
Scope: full for Task 42 only (quota config, Thinking mode, web chat removal, simulated packs, mobile rebrand).

## Verdict
REQUEST_CHANGES

## Summary
The core implementation is solid and all five Task 42 acceptance criteria are substantively met — config-driven quota (dynamic env re-read), a correct premium-only Thinking gate checked before quota, complete web chat removal, and an atomically crediting simulated pack endpoint with the plan's row-lock discipline. All verification suites pass. However, two Important findings exist: (1) the mobile 403 handler reads a property that does not exist on `ApiError`, so *every* 403 — including kundli-ownership denials — is displayed as the Thinking up-sell banner, and (2) the Thinking-mode rules context is built against a synthetic user, silently dropping the requesting user's own rules and premium-marked admin rules from a PREMIUM user's Thinking prompt — materially narrower than the AC's "the user's stored rule-evaluation context (rules matching their chart)".

## Verification
- Backend pytest: **PASS** — 494 passed (verified locally, includes the 28 new Task 42 tests; pre-existing `test_ai_quota.py` unmodified and green).
- Frontend jest: **PASS** — 33 suites / 223 tests.
- Frontend tsc: **PASS** (exit 0). Mobile tsc: **PASS** (exit 0).
- Frontend build (`npm run build`): **PASS** — `/api/subscription/purchase-pack` present in the manifest; no barista-chat or `/api/ai/chat` routes.
- Mobile `expo lint`: **PASS** (exit 0).
- Grep sweep: no orphaned `useBaristaChat`/`barista-chat` route references in `frontend/` beyond the documented comment-only mentions in `usePrediction.ts`/`useCoffeeReading.ts`.

## Requirements Check (Task 42 ACs, Amendment 7 governs)
- [x] **Config drives allowance + per-feature rates** — met. `backend/app/ai_quota_config.py` re-reads env per call; call sites (`chat_service`, `prediction_service`, `coffee_reading`) pass feature keys only. Tests prove env changes alter actual deduction.
- [x] **Web chat fully removed** — met. Page, `ChatInterface.tsx`, `useBaristaChat.ts`, `/api/ai/chat` proxy, nav link, spec-catalog entry all deleted; build manifest confirms.
- [~] **Thinking gate + rules-context personalization** — the 403 gate is correctly checked before quota (service-level: `mode=="thinking" and tier!="PREMIUM"` → `ThinkingUpgradeRequiredError`, no token consumed), even with a positive balance; response carries `mode: "thinking"`. **However** the rules-context augmentation is scoped incorrectly (Important finding #2) — the PREMIUM user's Thinking prompt excludes premium-marked rules and their own rules.
- [~] **Subscribe-or-buy-tokens prompt; purchased tokens enable Instant** — met on the backend; the mobile prompt and pack sheet are present and wired. Purchased tokens do enable Instant (quota debits balance). Mobile-side discrimination between the up-sell 403 and an ownership 403 is broken (Important finding #1).
- [x] **Pack purchase atomic, validated, 422 unknown** — met. `SELECT ... FOR UPDATE` via `get_subscription(for_update=True)`, unknown pack → 422 with the valid-ids list, row-less → 402 fail-closed, base+bonus crediting (500/1100/6000) tested, "Simulated checkout" label present on web modal and mobile sheet.
- [x] **Per-feature rates default 1 = unchanged behavior** — met; full 494-test suite green with defaults.
- [x] **Testing expectation honored** — backend pytest for config/packs/gate/default-equivalence present (28 tests); frontend jest for the proxy route present (7 tests); mobile Expo Go validation honestly noted as not CI-exercisable per the Task 22/40 convention.

## Findings

### Critical
None.

### Important
- **`mobile/app/(tabs)/kundlis/[id]/ai-chat.tsx:146-155`** — the 403 handler reads `err.detail`, but `ApiError` (`mobile/lib/api.ts:63-71`) exposes the payload as `body`, never `detail`. `detail` is therefore always `undefined`, `detailMessage` and `errorText` are always `""`, and the `(!detailMessage && !errorText)` fallback fires for **every** 403 — including a legitimate kundli-ownership denial — showing the "Thinking is a premium feature" up-sell banner instead of "You do not have access to this kundli." The Thinking up-sell does fire correctly (so the AC is nominally satisfied), but the ownership-error branch is dead code and ownership denials are mislabeled. The summary classifies this as "best-effort" discrimination — it is not best-effort; it is deterministically wrong for every non-Thinking 403. Fix is to read `err.body` (which is FastAPI's `{"detail": {"error": "thinking_upgrade_required", ...}}` envelope, so the check should be on `(body as {detail?: {error?: string}}).detail?.error`).
- **`backend/app/services/chat_service.py:31-35, 274-286`** — the Thinking rules context is fetched via `rule_service.list_rules(db, _RULE_EVAL_USER_CONTEXT)` with a synthetic `user_id="barista-thinking-rules"`. Two consequences that conflict with the AC ("the user's stored rule-evaluation context — rules matching their chart"): (a) the requesting user's **own** rules are never included (the synthetic user owns none — `Rule.user_id == "barista-thinking-rules"` matches nothing), and (b) `list_rules` re-derives tier from the synthetic context, which resolves to FREE, so **premium-marked admin rules are excluded even for a PREMIUM Thinking user** — the exact rules premium personalization is meant to surface. Task 46 will introduce tier-based rules filtering, but Task 42's own AC for premium Thinking is not correctly met as implemented; a PREMIUM user's Thinking prompt currently gets only unmarked/free-marked admin rules. Fix: pass a context derived from the real requesting user (or the real tier) into `list_rules`.

### Suggestions
- **`backend/app/ai_quota_config.py:60-62`** — `get_credit_rate` clamps with `max(default, 1)`, so a deliberately-set `AI_CREDIT_RATE_X=0` silently becomes 1. The fail-closed intent is sound and tested, but consider logging when an override is discarded, so a misconfigured deployment isn't silently running at the wrong rate.
- **`backend/tests/test_task42_quota_config_and_packs.py`** — `pytestmark = pytest.mark.asyncio` applied file-wide causes ~22 PytestWarnings on the sync config tests. Harmless; scope the mark to the async test classes instead.
- **`mobile/lib/api.ts:388-412`** — `CREDIT_PACKS` duplicates the backend catalog (ids/amounts/prices). Acceptable for display with backend validation, but if Task 43 adds real payments, consider exposing a `GET` packs endpoint so mobile stops mirroring the catalog.
- **`frontend/hooks/usePrediction.ts` / `useCoffeeReading.ts`** — stale docstring references to the removed `useBaristaChat`; the summary already classifies this as cosmetic drift. Agreed, non-blocking.

## Deviation Classification Check
- **`ai_quota_config.py` placement** — properly classified as `[auto-fix]` and correctly reasoned: `backend/app/config/` would shadow the existing pydantic `app/config.py`. The plan's "or equivalent module" allowance covers it. Not escalation-worthy. Verified the module docstring documents the rationale.
- **Absorption of pre-existing uncommitted backend work** — disclosed in the summary as `[pre-existing work absorbed]` and verified: the absorbed code matches Amendment 7's semantics, is fully tested (494 passing), and the engineer completed the remainder of the task. Correctly disclosed rather than hidden; no escalation needed.
- **Color token fixes** — properly classified `[auto-fix]`; the pack sheet uses theme tokens only, no raw hex/rgba (verified in the styles block).
- **Out-of-scope items** (stale docstring refs, mobile 403 typing) — honestly recorded. However, the 403 item's "hardening follow-up" classification understates it: it is a live misbranching bug today (see Important #1), which is part of why this review returns REQUEST_CHANGES rather than APPROVE.

## Conclusion
Two Important findings, both fixable in a normal fix cycle: a one-line `ApiError` field fix on mobile, and passing the real user/tier into `list_rules` for the Thinking context. The plan and approach are sound — no escalation warranted.
