# Task 20 Summary: Subscription Enforcement — API Layer

## What Was Implemented

### (a) Free-tier kundli limit — `frontend/app/api/kundli/route.ts`

`POST /api/kundli` now looks up the caller's `Subscription` row
(`prisma.subscription.findUnique({ where: { userId } })`) after input
validation and before geocoding/creation. A missing row (or
`tier !== "PREMIUM"`) is treated as FREE tier; in that case
`prisma.kundli.count({ where: { userId } })` is checked against a new
`FREE_TIER_KUNDLI_LIMIT = 5` constant. At/above the limit, the handler
returns `403` with `{"error": "kundli_limit_reached", "limit": 5}` and does
not call `geocodePlace` or `prisma.kundli.create`. Premium-tier callers
(`subscription.tier === "PREMIUM"`) skip the count query entirely — no
limit for them, as required.

### (b)/(c-backend) Tier-gated rule visibility — `backend/app/services/rule_service.py`, new `backend/app/services/subscription_service.py`

New `app/services/subscription_service.py`:
- `get_subscription(db, user_id) -> Subscription | None`
- `get_subscription_tier(db, user_id) -> str` — defaults to `"FREE"` when no
  `Subscription` row exists yet (matches the auto-creation contract from
  (c) below and plan.md line 782's stated intent for Task 30's later quota
  helper).

`rule_service.list_rules` (used by both `GET /rules` and `POST /evaluate`,
since `evaluate.py` already called it — no changes were needed in
`evaluate.py` itself) now, after building the role-scoped rule set, fetches
the caller's subscription tier and drops any `is_admin_rule=True` rule
whose `tier == "PREMIUM"` unless the caller's own tier is also `"PREMIUM"`.

**Scope decision on role vs. tier**: the filter is applied uniformly
regardless of `user.role` (i.e. an ADMIN-role caller with a non-PREMIUM
subscription would also have premium admin rules filtered from `GET
/rules`). This matches the acceptance criterion's literal wording —
`"GET /rules returns premium admin rules only when
user.subscription.tier == PREMIUM"` — with no role exception, and is safe
today because there is no write path (`RuleCreate`/`RuleUpdate` schemas)
that lets any caller set `tier=PREMIUM` on a rule via this API yet, so no
existing admin workflow can be broken by it. Documented in
`rule_service.py`'s module docstring ("Tier gating" section) for whoever
adds that write path later.

`POST /evaluate` needed no code changes: `evaluate.py` already calls
`rule_service.list_rules(db, user)` to get the rules it evaluates, so the
tier filter above applies transparently — a matched premium admin rule
never appears in the evaluate response for a free-tier caller.

### (c-frontend) Subscription auto-creation on sign-in — `frontend/auth.ts`

Added an `events.signIn({ user })` hook (alongside the existing
`events.createUser` admin-seeding hook, left untouched) that upserts
`prisma.subscription.upsert({ where: { userId: user.id }, create: {
userId: user.id, tier: "FREE" }, update: {} })`. `events.signIn` (as
opposed to the `callbacks.signIn` used for admin-seeding) fires after
Auth.js's entire sign-in flow completes, including the adapter's
`createUser` write for a brand-new signup, so `user.id` is guaranteed to be
a real, persisted row on every invocation — for both first-time and
returning users — without needing the try/catch-around-P2025 workaround the
existing `callbacks.signIn` admin-seeding logic needs. `upsert` makes this
idempotent and correctly satisfies "if one doesn't already exist" for both
new signups and pre-existing users who signed in before this feature
shipped.

### (d) `GET /subscription/me` — new `backend/app/routers/subscription.py`, `backend/app/schemas/subscription.py`

New router registered in `backend/app/main.py`. Returns the caller's
subscription (via `subscription_service.get_subscription`), defaulting to
`FREE` / `0` / `0` when no row exists yet — same "missing row means not
upgraded yet" contract used everywhere else in this task.

**Response casing deviation (deliberate, documented in the schema
module's docstring)**: every other response schema in this backend
(`RuleResponse`, `ChartResponse`, ...) uses plain snake_case field names.
`SubscriptionResponse` instead uses `Field(alias="tokenBalance")` /
`Field(alias="freeQuestionsUsed")` (with `populate_by_name=True` so the
Python side stays snake_case) so the JSON body is exactly
`{tier, tokenBalance, freeQuestionsUsed}` as literally spelled out in the
acceptance criterion. This is justified by an existing precedent
elsewhere in the plan: `POST /geocode`'s AC ("returns `{ lat, lng,
display_name }`") already matches `GeocodeResponse`'s real snake_case
field names exactly, showing the plan is precise about response casing
when it matters — the camelCase spelling here (matching Prisma's own
`Subscription.tokenBalance`/`freeQuestionsUsed` field names) is read as
intentional, not a paraphrase.

### (e) `frontend/app/api/subscription/route.ts` (new)

`GET /api/subscription` — mints a backend token via `getBackendToken`
(never forwards the Auth.js session cookie, per the locked Task 11
pattern) and proxies to FastAPI's `GET /subscription/me`, matching the
existing `app/api/categories/route.ts` proxy pattern exactly (401 with no
token minted when unauthenticated, 502 when FastAPI is unreachable, raw
JSON body forwarded on success).

## Test Changes and Rationale

Two pre-existing test fakes needed updating because `list_rules` now
issues a second DB query (the subscription-tier lookup) in addition to its
original Rule select:

- **`backend/tests/test_rules.py`**: `_CapturingDB` now dispatches by
  inspecting `"FROM subscriptions" in str(stmt)` rather than assuming a
  single query, and tracks every statement in a new `captured_stmts` list
  (`captured_stmt` stays as an alias for the last one, for backward
  compatibility). The two `TestListRulesScoping` tests that asserted on
  the compiled Rule-select WHERE clause were updated to read
  `captured_stmts[0]` instead of `captured_stmt` (which would otherwise now
  be the subscription SELECT). Added `_make_subscription` helper and a new
  `TestListRulesTierFiltering` class (4 tests).
- **`backend/tests/test_evaluator.py`**: `_EvaluateDB` was rewritten from
  call-count-based dispatch ("call 1 = rules, call 2+ = categories") to
  table-name-based dispatch (`"FROM rules"` / `"FROM subscriptions"` /
  else `"categories"`), since Task 20 inserted a query between the
  original two call sites. This is a strictly more robust fake and needed
  no changes to any pre-existing test bodies. Added `_make_subscription`
  helper, a `tier` param on `_make_rule` (default `"FREE"`, matching the
  real DB default), and a new `TestEvaluateTierFiltering` class (3 tests).
- **`backend/tests/test_subscription.py`** (new): unit tests for
  `subscription_service.get_subscription_tier` (2 tests) and
  `GET /subscription/me` end-to-end via `TestClient` (3 tests, including
  asserting the exact camelCase JSON body).
- **`frontend/app/api/kundli/route.test.ts`**: added `prisma.kundli.count`
  and `prisma.subscription.findUnique` mocks; `beforeEach` for the `POST`
  suite now defaults them to "no subscription row / count 0" so every
  pre-existing test keeps passing unmodified. Added 4 new tests: free user
  at the limit → 403, free user with no Subscription row at the limit →
  403 (defaults to FREE), free user under the limit → 201, premium user at
  the limit → 201 (and never calls `count`).
- **`frontend/app/api/subscription/route.test.ts`** (new): 3 tests
  mirroring `app/api/categories/route.test.ts`'s conventions (401 with no
  session, token minted + forwarded + body relayed, 502 on upstream
  failure).

**No test added for `frontend/auth.ts`'s new `events.signIn` hook.**
Task 9 (which added this file's admin-seeding logic) explicitly stated no
tests would be added for `auth.ts` — its Testing spec was "none — auth flow
is validated manually in the browser" — and no `auth.test.ts` exists in
this repo to extend. Task 20's own Testing spec is pytest-focused and
doesn't call out this hook specifically. Followed the established
convention rather than introducing a one-off test harness for `NextAuth()`
config; verified this change by full reading of the config
(diff above), `tsc --noEmit`, and `next build` succeeding with the new
route/hook compiled in.

## Commands Run and Output

```
$ cd backend && source .venv/bin/activate && python -m pytest -q
(baseline, before any changes)
296 passed, 1 warning in 2.47s

... after rule_service.py / subscription_service.py / subscription router / tests changes ...

$ python -m pytest -q
308 passed, 1 warning in 2.43s
  (296 baseline + 4 TestListRulesTierFiltering + 3 TestEvaluateTierFiltering
   + 5 test_subscription.py = 308)

$ cd frontend && npm test --silent
(baseline)
Test Suites: 20 passed, 20 total
Tests:       118 passed, 118 total

... after kundli/route.ts, auth.ts, subscription proxy route + tests ...

$ npm test --silent
Test Suites: 21 passed, 21 total
Tests:       125 passed, 125 total
  (118 baseline + 4 kundli-limit tests + 3 subscription proxy tests = 125)

$ npx tsc --noEmit -p tsconfig.json
(exit 0, no output)

$ npm run build
✓ Compiled successfully
✓ Generating static pages (25/25)
... route table includes "ƒ /api/subscription   172 B   103 kB" ...
```

No lint script is configured in `frontend/package.json` (consistent with
every prior task's verification — no `eslint`/`next lint` script exists in
this repo). No backend lint tool (ruff/flake8) is configured either.

## Acceptance Criteria

- [x] **A free user with 5 kundlis gets a 403 with `kundli_limit_reached`
  error on `POST /api/kundli`; a premium user has no limit** — implemented
  in `frontend/app/api/kundli/route.ts`; verified by
  `route.test.ts`'s new "returns 403 kundli_limit_reached when a free user
  already has 5 kundlis" and "premium users have no kundli limit even at
  or above 5 kundlis" tests (both passing).
- [x] **`GET /rules` returns premium admin rules only when
  `user.subscription.tier == PREMIUM`** — implemented in
  `rule_service.list_rules` (shared by the `GET /rules` router handler);
  verified by `test_rules.py::TestListRulesTierFiltering` (free user
  excludes it, premium user includes it, missing-Subscription-row user is
  treated as FREE and excludes it, own non-admin rule is never filtered by
  this check).
- [x] **`POST /evaluate` excludes premium admin rules from evaluation for
  free-tier users** — no code change needed in `evaluate.py` (it already
  delegates rule-fetching to `rule_service.list_rules`); verified by
  `test_evaluator.py::TestEvaluateTierFiltering` (free user's evaluate
  response never contains the premium admin rule; premium user's does;
  missing-Subscription-row user is treated as FREE).
- [x] **Auth.js `signIn` callback creates a `Subscription(tier=FREE)`
  record if one does not exist for the user** — implemented as
  `events.signIn` in `frontend/auth.ts` (chosen over the `callbacks.signIn`
  used for admin-seeding because it reliably fires after the User row
  exists, for both new and returning users); verified by code
  review + `tsc --noEmit` + `next build` succeeding (no test — see
  "Test Changes and Rationale" above for why, matching Task 9's
  established no-test convention for this file).
- [x] **`GET /subscription/me` returns
  `{tier, tokenBalance, freeQuestionsUsed}`** — implemented in
  `backend/app/routers/subscription.py` / `backend/app/schemas/subscription.py`;
  verified by `test_subscription.py::TestSubscriptionMeEndpoint` asserting
  the exact JSON body (`{"tier": "PREMIUM", "tokenBalance": 42,
  "freeQuestionsUsed": 3}` and the FREE/0/0 default case) via a real
  `TestClient` round-trip.

## Deviations

1. **Uniform tier filtering regardless of role** (documented above and in
   `rule_service.py`'s docstring) — the PREMIUM-admin-rule filter applies
   to ADMIN-role callers too, not just non-admin `USER` callers. Matches
   the AC's literal wording; flagged as a note for whoever adds a write
   path for `Rule.tier` later, since that could someday let an admin lock
   themselves out of their own premium rule via `GET /rules` (not via
   `GET /rules/{id}`, PATCH, or DELETE, which are untouched by this task).
2. **`SubscriptionResponse` uses camelCase JSON keys** via Pydantic
   `Field(alias=...)`, diverging from every other response schema's plain
   snake_case convention in this backend — justified above by the
   `POST /geocode` precedent of the plan being literal about response
   casing. This is scoped to this one schema; no other endpoint's casing
   was touched.
3. **No `auth.ts` test added** — following Task 9's explicit no-test
   precedent for this file; see "Test Changes and Rationale" above.
4. **Test fakes rewritten to dispatch by table name, not call order**
   (`_CapturingDB` in `test_rules.py`, `_EvaluateDB` in
   `test_evaluator.py`) — a necessary, in-scope consequence of
   `list_rules` now issuing a second query; both are strictly more robust
   than the call-count version they replaced and required no changes to
   any pre-existing test assertions except the two noted above.
5. **Out-of-scope discovery (not acted on)**: `backend/app/schemas/rule.py`'s
   `RuleResponse` still does not expose `tier` or `description` (Task 19
   deliberately deferred this — see its own docstring note "added to the
   Rule model in a later schema-migration task"). Task 20's acceptance
   criteria only require *filtering* premium admin rules out, not exposing
   `tier`/`description` to API consumers, so this was left untouched; a
   future task building the pricing/admin UI (Tasks 21/24) that needs to
   *display* a rule's tier or description will need to add these fields to
   `RuleResponse` itself.

## Files Changed

- `backend/app/main.py` (modified — registered the new subscription router)
- `backend/app/services/rule_service.py` (modified — tier-gated `list_rules`)
- `backend/app/services/subscription_service.py` (new)
- `backend/app/schemas/subscription.py` (new)
- `backend/app/routers/subscription.py` (new)
- `backend/tests/test_rules.py` (modified — `_CapturingDB` upgrade, 2 tests
  updated, 4 new tests)
- `backend/tests/test_evaluator.py` (modified — `_EvaluateDB` upgrade,
  `tier` param on `_make_rule`, 3 new tests)
- `backend/tests/test_subscription.py` (new — 5 tests)
- `frontend/app/api/kundli/route.ts` (modified — free-tier limit check)
- `frontend/app/api/kundli/route.test.ts` (modified — new mocks, 4 new
  tests)
- `frontend/auth.ts` (modified — `events.signIn` subscription
  auto-creation)
- `frontend/app/api/subscription/route.ts` (new)
- `frontend/app/api/subscription/route.test.ts` (new — 3 tests)

No changes were made to `/pricing`, `/dashboard/upgrade`, any admin
subscription UI, or AI token deduction logic — all explicitly out of scope
per Task 20's Scope line (Tasks 21/23/24).
