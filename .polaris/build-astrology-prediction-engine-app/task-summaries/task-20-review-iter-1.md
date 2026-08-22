# Task 20 Review — Iteration 1

## Verdict
REQUEST_CHANGES

## Summary
Reviewed commit `1fd28eac7bee95648a9d5c58d81894cbbfc0e855` (full hash confirmed via `git log`/`git show`, matches the short hash given) against Task 20's plan spec (plan.md:542-559). Every one of the engineer's nine claims checked out under independent verification — including the more surprising ones (the "geocode precedent" for camelCase casing is real, `evaluate.py` genuinely delegates to `list_rules`, the two test-fake refactors are legitimate and preserve original assertion intent, exact test counts reconcile to the digit via a from-scratch baseline worktree run, and there is no backend-side tier write anywhere in the diff). The one substantive gap is a TOCTOU race in the kundli-limit check (`frontend/app/api/kundli/route.ts`) that lets a free-tier user exceed the 5-kundli cap via concurrent requests — this is the actual security/business-logic enforcement this task exists to build, so it should be fixed or explicitly deferred with a tracked follow-up rather than left silent.

## Verification
- Tests: PASS — backend `pytest -q`: 308 passed, 1 warning (pre-existing Pydantic deprecation, unrelated). Frontend `npx jest`: 21 suites / 125 tests passed. Independently re-verified the claimed baseline by checking out commit `c860382` (Task 19 tip) into a scratch worktree and running both suites fresh: 296 backend / 118 frontend — reconciling exactly to the claimed "296+12=308" and "118+7=125". Also counted the actual new test functions in the diff (`test_rules.py` +4, `test_evaluator.py` +3, `test_subscription.py` +5 = 12 backend; `kundli/route.test.ts` +4, `subscription/route.test.ts` +3 = 7 frontend) — exact match.
- Lint: NOT_RUN — no lint script/config present for either backend (`ruff`/`flake8` not installed) or frontend (`npm run lint` → "Missing script"); not requested by the task's Testing line.
- Typecheck: PASS — `npx tsc --noEmit` in `frontend/` produced no output.
- Build: PASS — `npx next build` compiled successfully; route table confirms `ƒ /api/subscription` present alongside all other proxy routes.

## Requirements Check
- [x] AC 1 — Free user with 5 kundlis gets 403 `kundli_limit_reached`; premium user has no limit. Verified in `frontend/app/api/kundli/route.ts:62-81` and exercised by 4 new tests in `route.test.ts` (limit hit, no-subscription-row-defaults-to-FREE, under-limit allowed, premium unbounded). Met, but see Important finding below re: race condition.
- [x] AC 2 — `GET /rules` returns premium admin rules only when `tier == PREMIUM`. Verified in `backend/app/services/rule_service.py:104-121`; filter is scoped to `rule.is_admin_rule and rule.tier == PREMIUM_TIER`, applied after both the admin-role and non-admin-role query branches (so it runs "uniformly regardless of role" exactly as claimed). 3 new tests cover free/premium/no-subscription-row cases plus a fourth confirming the filter is scoped to admin rules only (not the caller's own rules).
- [x] AC 3 — `POST /evaluate` excludes premium admin rules for free-tier users. Verified by reading `backend/app/routers/evaluate.py:140` — `rules = await rule_service.list_rules(db, user)` is a real, direct call; the claimed "no code change needed" is true. 3 new end-to-end tests in `test_evaluator.py` confirm the filter propagates through the full `/evaluate` response.
- [x] AC 4 — Auth.js `signIn` event creates `Subscription(tier=FREE)` if absent. Verified in `frontend/auth.ts:71-78` — `events.signIn` (distinct key from the pre-existing `events.createUser` admin-seeding handler; no clash) upserts idempotently. Session strategy is `jwt` (`auth.config.ts:16`), so this event fires once per actual OAuth sign-in (not on every request), and per Auth.js's documented event contract fires for both brand-new and returning users. No dedicated unit test exists for this handler (see Suggestion).
- [x] AC 5 — `GET /subscription/me` returns `{tier, tokenBalance, freeQuestionsUsed}`. Verified the camelCase claim two ways: (a) `response_model_by_alias` defaults to `True` in FastAPI, so `Field(alias=...)` + `populate_by_name=True` produces camelCase wire output; (b) the new `test_returns_existing_subscription_fields` test asserts the literal camelCase JSON body. The "geocode precedent" claim is genuinely correct on inspection — plan.md:232 literally pins `POST /geocode` to `{ lat, lng, display_name }` (snake_case) and plan.md:557 literally pins this endpoint to `{tier, tokenBalance, freeQuestionsUsed}` (camelCase); both implementations honor their respective literal plan text, so this is a real, non-fabricated precedent for "follow the plan's literal casing," not evidence of a general camelCase convention.
- [x] AC 6/proxy — `frontend/app/api/subscription/route.ts` uses `getBackendToken(session)` from the locked `frontend/lib/backend-token.ts`, never forwarding Auth.js's session cookie. Confirmed by direct read of the file and its test.

## Findings

### Critical
None.

### Important
- **`frontend/app/api/kundli/route.ts:67-81`**: The kundli-limit check is a classic TOCTOU race — `prisma.kundli.count()` and the subsequent `prisma.kundli.create()` are two independent round-trips with no transaction, unique constraint, or advisory lock between them. Two concurrent `POST /api/kundli` requests from a free user sitting at 4 kundlis (e.g. a double-click, a retried request, or a script hitting the API directly) can both read `count() === 4`, both pass the `>= 5` check, and both succeed, leaving the user with 6+ kundlis — silently defeating the exact enforcement this task exists to build. This isn't a hypothetical for a paywall feature; it's the kind of gap that gets found and exploited. Should be fixed (e.g., wrap count+create in a serializable transaction, or add a partial/trigger-based DB constraint) or explicitly flagged as a known, accepted risk with a tracked follow-up — right now it's neither.

### Suggestions
- **`frontend/auth.ts:71-78`**: No dedicated unit test exists for the new `events.signIn` handler (there was none for `auth.ts` before this task either, and the plan's Testing line doesn't require one), but this is the one piece of Task 20 with zero direct test coverage — a bug here (e.g. wrong upsert key, wrong default tier) would only surface via the app failing to gate anything downstream. Worth a light test if this file ever gets a test harness set up.
- **`backend/app/services/rule_service.py:104-121`**: The tier filter is applied "uniformly regardless of role," which the docstring correctly notes cannot currently lock an admin out of a rule they created via the app (no write path sets `tier=PREMIUM` on a rule). This is accurate today, but it's a sharp edge for whichever future task adds a way to create/seed `tier=PREMIUM` admin rules (e.g., an admin UI for premium rule authoring) — an admin without a PREMIUM personal subscription would silently lose visibility into their own admin-authored premium content in `GET /rules` and `POST /evaluate`. Worth a one-line note in that future task's spec so it isn't rediscovered as a surprise.
- **`backend/app/routers/subscription.py:33-40`**: `get_my_subscription` constructs a fresh `SubscriptionResponse(tier=FREE_TIER, token_balance=0, free_questions_used=0)` for the "no row" branch rather than delegating to `subscription_service.get_subscription_tier` (which encodes the identical FREE-default logic) — minor duplication of the "missing row → FREE" rule across two call sites (`rule_service.list_rules` uses the service helper; this router doesn't). Not a bug since both paths agree today, but a future change to the default would need updating in two places.

## Additional Verification Notes
- Commit hash: no discrepancy — `1fd28eac7bee95648a9d5c58d81894cbbfc0e855` is the full, correct hash, matching the short hash given.
- Scope discipline confirmed by direct `git show --stat`: exactly 13 files touched, all within Task 20's declared file list plus its own tests; no `pricing`, `upgrade`, `ai_quota`, `ai_provider`, or `/ai/` paths appear anywhere in the diff.
- Task 19 native-enum write risk (explicitly flagged in that task's review) confirmed non-triggered: grepped the full backend diff for `Subscription(...)`/`Rule(tier=...)` construction — every hit is either in a test file (using plain-Python fakes, not real DB sessions) or a Pydantic response-model construction in `subscription.py` (not a DB write). The only real DB write of a `Subscription` row anywhere in this diff is `frontend/auth.ts`'s Prisma `upsert`, which goes through Prisma's own native-enum-aware client — the backend-side SQLAlchemy risk scenario does not materialize in this task, as claimed.
- Confirmed `RuleTier`/`SubscriptionTier` are indeed native Postgres enums (`frontend/prisma/migrations/0002_subscription_rule_tier/migration.sql:1-5`), so the risk being checked was real, just correctly avoided here.

Relevant files reviewed:
- `frontend/app/api/kundli/route.ts`, `frontend/app/api/kundli/route.test.ts`
- `frontend/app/api/subscription/route.ts`, `frontend/app/api/subscription/route.test.ts`
- `frontend/auth.ts`, `frontend/auth.config.ts`, `frontend/lib/backend-token.ts`
- `backend/app/services/rule_service.py`, `backend/app/services/subscription_service.py`
- `backend/app/routers/subscription.py`, `backend/app/routers/evaluate.py`
- `backend/app/schemas/subscription.py`, `backend/app/models/subscription.py`
- `backend/tests/test_rules.py`, `backend/tests/test_evaluator.py`, `backend/tests/test_subscription.py`
- `frontend/prisma/migrations/0002_subscription_rule_tier/migration.sql`
- `plan.md` (lines 542-559)
