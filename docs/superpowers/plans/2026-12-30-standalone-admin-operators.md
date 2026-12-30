# Standalone Admin Operators Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let authorized administrators provision multiple standalone operators who authenticate to `/admin/login` and the admin panel with username/password—no Google required—while preserving legacy Google bootstrap and all ordinary/integration flows.

**Architecture:** Extend the existing admin `ADMIN_UI_SESSION` model with optional, typed managed-operator claims and live database validation. A distinct `ADMIN_OPERATOR` account kind owns operator-specific credentials, normalized login names, credential versions, and audit history. Only a real Prisma-backed client is allowed in this new auth path; no in-memory fallback can manufacture a login. Existing Google users, MCP integrations, and legacy HTTP/token contracts remain compatible.

**Tech Stack:** Next.js 15.5, Auth.js v5, TypeScript, Prisma 7/PostgreSQL, Jest/React Testing Library, `jose`/`bcryptjs`, FastAPI/SQLAlchemy/pytest, real disposable PostgreSQL for migrations and concurrency proofs, and browser-based production validation on the existing debug-Chrome workflow.

**Spec:** `docs/superpowers/specs/2026-12-30-standalone-admin-operators-design.md`

## Global Constraints

- Only an already-authorized administrator may provision/reset/disable operators. Creation reaps no role/owner/credentials-version field from the body; actor identity comes from `getOperatorPrincipal()`.
- New user rows use `accountKind=ADMIN_OPERATOR` and `role=ADMIN`. PERSONAL and INTEGRATION rows must not change. `operatorLogin` is unique, trimmed/lowercased 3–64 characters matching `^[a-z0-9][a-z0-9._-]*$`. The exact legacy username (normalized) is reserved; creation with it is a safe conflict, and a later configured-name ambiguity fails closed rather than falling through the managed password.
- Client-visible metadata excludes passwords, hashes, severities/secrets, actor-supplied claims, client-controlled owner IDs, credentials versions, or recoverable credentials. Return `temporaryPassword` only once on create/reset and never on later reads. Each password uses `randomBytes(32).toString("base64url")`, cost-12 bcrypt.
- Managed operator cookies are signed with the dedicated admin-UI secret, carry stable ID/type/credential-version metadata, expire in 30 minutes, and remain HttpOnly/secure-in-production/path-limited with the existing SameSite=Lax options. Without the managed type marker, require the established ADMIN-role Google bootstrap; a valid scope alone is not authorization.
- Every protected admin page/API and every privileged backend dependency revalidates the managed operator's current account kind, role, disabled state, and credentials version. Reset/disable increments version; re-enable requires a new login and cannot revive old cookies/tokens. Backend operator tokens keep the existing five-minute TTL and different secret classes from the admin-UI cookie and MCP agent token.
- Provisioning/actions use the real Prisma client, `integrationUserId`/integration resources are never mutated, no ordinary-user self-upgrade exists, self-disable is forbidden in service and UI, and no arbitrary physical account deletion is exposed. Audit only actor/target/action/outcome/time metadata, at UTC precision 3.
- Shared integration throttle hashes and behavior must remain byte-compatible. Admin throttling uses a separate namespace `admin-login:v1` and shares the same atomic counting/live-lock pruning/securing logic. Unknown/non-eligible logins must not produce an unbounded key namespace. Never blindly trust proxy headers; trust configuration is explicit.
- No secrets, raw login values, request bodies, client-provided credentials, or sensitive provider content appear in logs. Nest actor-only safe audit IDs, no plaintext login files or cookies. New code must not silently use the existing in-memory Prisma fallback for operator auth/provisioning; provider failure means a safe error, never mock success.
- New UI uses visible form labels, Tailwind classes, repo-consistent components/colors, and keyboard-accessible pending/error/disclosure/focus behavior. No inline styles, newly hardcoded fonts/colors, TypeScript `any`, debugger statements, new console.log, or unresolved TODO/FIXME comments.
- Test-first: write each named failing test before implementation and record red/green evidence. Existing ordinary Google sign-in, integration sign-in, MCP tools, OAuth grant handling, all admin-route legacy checks, and old throttle tests must remain green. Generated test values must not be real PII or production secrets.
- Real PostgreSQL tests use only explicitly named disposable loopback databases with URL/name guards and fixture-scoped cleanup. Do not access or migrate production directly in implementation. Trigger production schema deployment only through the existing frontend build pipeline, with separate confirmation for any exceptional production operation.
- At execution, create/use an isolated `feat/standalone-admin-operators` branch from current `origin/main`, or record why the existing isolated feature branch is being reused. Repo-local `git config user.email` must be `prateekdesai1990@gmail.com`; never alter global git config. Each commit ends with `Co-Authored-By: Claude Code <noreply@anthropic.com>`.
- Do not claim TASK-077 browser verification completed. After this feature ships, disable verification-only operators, discard all test credentials, preserve audit history, and resume MCP as a separate task.

## Review Focus

1. **Legacy/current username collision and case/whitespace variation:** invalid provisioning or login must never create ambiguous authority. Owned tests: Task 3 `test_reserved_legacy_login_variants_are_rejected`; Task 4 `test_changed_legacy_config_never_impersonates_an_operator`.
2. **Reset → disable → re-enable session reuse:** old passwords/cookies/tokens must be rejected, with only fresh cookies accepted. Owned tests: Task 4 `test_reset_and_disable_invalidate_current_session_and_reenable_requires_fresh_login`; Task 5 `test_live_operator_db_rejects_disabled_and_version_mismatch`, Task 7 browser sequence.
3. **Unknown-login key cardinality and expired active locks:** random unknown attempts share bounded state, while valid operators remain independent; cleanup cannot erase a live lock. Owned tests: Task 2 `test_unknown_bucket_is_bounded_and_live_locks_survive_pruning` and real-DB coverage.
4. **Mock-store fallback:** no failed DB read, transaction, or kind lookup can produce an artificial successful operator record/token. Owned tests: Task 3 `test_db_failure_never_creates_mock_identity`; Tasks 4 and 7 auth-failure checks.
5. **Actor/target privilege confusion:** target ID, self-disable, role and version inputs must never impersonate an actor or mutate PERSONAL/INTEGRATION types. Owned tests: Tasks 3, 5, and 6 respective actor-boundary guards.
6. **Error and disclosure handling:** duplicate provisioning, pending operations, empty/keyword-filtered lists, incorrect passwords, reset disclosure once-only, keyboard focus, and no secret disclosure on re-fetch/audit. Owned tests: Task 6 `test_operator_management_ui_covers_lifecycle_without_secret_leaks`.

---

### Task 1: Operator schema and audit persistence

**Files:**
- Modify: `frontend/prisma/schema.prisma`
- Create: `frontend/prisma/migrations/0025_admin_operators/migration.sql`
- Create: `backend/app/models/operator_audit.py`
- Modify: `backend/app/models/__init__.py`
- Create: `backend/tests/test_operator_model_metadata.py`
- Modify as necessary for assertion semantics: `backend/tests/test_integration_identity_schema.py`

**Interfaces:**
- Produces: `AccountKind.ADMIN_OPERATOR`; optional User `operatorLogin`, `operatorPasswordHash`, `operatorCredentialsVersion=0`, `operatorDisabledAt`.
- Produces: Prisma/SQLAlchemy-mirrored `OperatorAuditEvent` (`id`, `actorUserId`, `targetOperatorId`, `action`, `outcome`, `createdAt`), with a target+createdAt index. `users` stays Prisma-owned/unmapped in SQLAlchemy.

- [x] **Step 1: Write failing schema/migration tests**
  Assert all four nullable/defaulted fields and timestamp precision; canonical-lower-trimmed unique login and normalization/length check; new enum kind with both legacy kinds; audit names/types/no plaintext request or password fields, outcome default, target/time index; no new ORM-to-Prisma users FK or `NoReferencedTableError` sorting errors. Include migration compatibility assertions for ordinary/integration identities. If an existing identity test asserts the old closed enum set, change it to *legacy members plus ADMIN_OPERATOR*, never remove legacy guarantees.
- [x] **Step 2: Confirm red because fields/table are absent**
  Run from repo root: `.venv/bin/python -m pytest backend/tests/test_operator_model_metadata.py backend/tests/test_integration_identity_schema.py -q`. Expected: import/column/table-definition failures for missing operator schema.
- [x] **Step 3: Implement additive Prisma/SQLAlchemy schemas and reviewed migration 0025**
  Generate `operator_audit_events` and its target+timestamp index without foreign keys to `users`, as with the existing integration audit table. Create the unique canonical login constraint while accepting existing nullable fields. Add no backfill, ownership grant, user role change, fake Payment/Subscription, or non-operator table modifications.
- [x] **Step 4: Validate and run migration/model checks**
  Run `npx prisma generate && npx prisma validate` in `frontend/`. Then apply existing + new migrations only to the disposable test DB: `DATABASE_URL=<disposable-db-url> npx prisma migrate deploy`. Run the Step 2 pytest command and assert no pre-existing row/type was modified. Expect PASS.
- [x] **Step 5: Commit**
  ```bash
  git add frontend/prisma/schema.prisma frontend/prisma/migrations/0025_admin_operators/migration.sql backend/app/models/operator_audit.py backend/app/models/__init__.py backend/tests/test_operator_model_metadata.py backend/tests/test_integration_identity_schema.py
  git commit -m "feat(admin): persist managed operator identities" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
  ```

### Task 2: Namespaced shared credential throttling

**Files:**
- Create: `frontend/lib/credential-login-throttle.ts`
- Create: `frontend/lib/credential-login-throttle.test.ts`
- Create: `frontend/lib/credential-login-throttle.integration-race.ts`
- Modify: `frontend/lib/integration-login-throttle.ts`
- Modify as needed only for explicit compatibility/delegation: `frontend/lib/integration-accounts.ts`, `frontend/lib/integration-accounts.test.ts`

**Interfaces:**
- Produces `CredentialThrottleLogin = {kind:"named"; canonicalLogin:string} | {kind:"unknown"}`, and `CredentialThrottleRequest = {namespace:"integration-login:v1" | "admin-login:v1"; identity:CredentialThrottleLogin; networkKey?:string}`. Use the refactored `LoginThrottleDb` contract from the existing throttle module; move it to this shared module and re-export the type for compatibility.
- Produces `isCredentialLoginThrottled(db:LoginThrottleDb, request:CredentialThrottleRequest, moment?:Date): Promise<boolean>`, `recordCredentialLoginFailure(db:LoginThrottleDb, request:CredentialThrottleRequest, moment?:Date): Promise<void>`, `clearCredentialLoginThrottle(db:LoginThrottleDb, request:CredentialThrottleRequest): Promise<void>`, and `pruneExpiredCredentialLoginThrottles(db:LoginThrottleDb, moment:Date): Promise<void>`. Existing integration exported functions are thin wrappers using identical old inputs, outputs and legacy namespace.
- Produces `normalizeOperatorLogin(input:string): string|null` (null for malformed canonical login) and `isReservedLegacyOperatorLogin(normalizedLogin:string): boolean`. Case/whitespace normalization is applied before validation and the reserved-name check.

- [x] **Step 1: Write red namespace and real-DB races**
  Pin `test_unknown_bucket_is_bounded_and_live_locks_survive_pruning`: random unknown names share the bounded bucket; named operator buckets are independent; an expired window with future `lockedUntil` is not pruned, but is removed after lock expiry. Test concurrent accounting on independent PostgreSQL instances, reset clearing, success clearing, IP-trust-disabled behavior, and unchanged integration hash output for a known synthetic identity/key pair.
- [x] **Step 2: Run focused tests and prove failure**
  Run `cd frontend && npm test -- --runInBand lib/credential-login-throttle.test.ts`. Expected: namespace helper not implemented. Run the new integration-race file with the disposable test DB environment and observe the missing real shared helper.
- [x] **Step 3: Extract/refactor rather than duplicate the current throttle algorithm**
  Parameterize namespace only where required. Preserve the existing anonymous-lock SQL, dummy-key HMAC inputs, bounds, trusted-proxy behavior, and `expiresAt <= now AND (lockedUntil IS NULL OR lockedUntil <= now)` cleanup predicate. The admin namespace must not evict or erase existing integration throttle rows. Use the existing caller-safe identity normalization and protect paths from a spoofed network/body override.
- [x] **Step 4: Verify compatibility and real races**
  Run `cd frontend && npm test -- --runInBand lib/credential-login-throttle.test.ts lib/integration-accounts.test.ts lib/integration-auth.test.ts`; also run `npx tsx --test --test-concurrency=1 lib/integration-login-throttle.integration-race.ts lib/credential-login-throttle.integration-race.ts` with real disposable DB variables. Expect no changed legacy API calls or hash bytes and all new namespace/concurrency assertions pass.
- [x] **Step 5: Commit**
  ```bash
  git add frontend/lib/credential-login-throttle.ts frontend/lib/credential-login-throttle.test.ts frontend/lib/credential-login-throttle.integration-race.ts frontend/lib/integration-login-throttle.ts frontend/lib/integration-accounts.ts frontend/lib/integration-accounts.test.ts
  git commit -m "feat(auth): share namespaced login throttling" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
  ```

### Task 3: Operator provisioning and credential lifecycle

**Files:**
- Modify: `frontend/lib/prisma.ts`
- Create: `frontend/lib/operator-accounts.ts`
- Create: `frontend/lib/operator-accounts.test.ts`
- Create: `frontend/lib/operator-provisioning.integration-race.ts`

**Interfaces:**
- Produces `provisionOperator(actorUserId:string, input:{login:string; displayName?:string})` returning `{id:string, login:string, temporaryPassword:string}`.
- Produces `resetOperatorPassword(actorUserId:string, operatorId:string): Promise<{temporaryPassword:string}>`, `setOperatorDisabled(actorUserId:string, operatorId:string, disabled:boolean): Promise<void>`, and safe `listOperators()`/`listOperatorAudit(operatorId?:string)` with bounded results and no credential exposure.
- `getRequiredPrismaClient()` returns the actual Prisma client or throws the safe DB-unavailable error; the new service never relies on mock in-memory methods as proof of account existence/actions.

- [x] **Step 1: Write failing lifecycle tests**
  Cover canonical normalization, legacy-name/case/whitespace conflicts, exactly-once secret properties, DB unique-race conflict, `role=ADMIN`, `accountKind=ADMIN_OPERATOR`, audit actor/target, self-disable rejection (`409`), reset/disable version increments, no re-enable resurrection, personal/integration preservation, and no password/hash in read models. Include `test_db_failure_never_creates_mock_identity` and a real-client row-existence check before every provisioning/reset action.
- [x] **Step 2: Run the failing tests**
  `cd frontend && npm test -- --runInBand lib/operator-accounts.test.ts`. Expected: missing lifecycle implementation. Include an early disposable-DB race test failure before implementation, with a specific failing assertion (not merely a skipped database test).
- [x] **Step 3: Implement transactional provisioning and reset/disable**
  Use real-client transactions with an actor bound to the authenticated principal, bcrypt cost 12, UTF-8/Unicode-safe lengths, unique `.invalid` generated email identifiers, and the task-2 namespace for throttle clearing. Self-disable is enforced by a conditional update requiring `id != actorUserId` (and a verified row change), not just a hidden button. Reset cannot relink operator identity or authorize old-version credentials. Creation conflict paths do not expose the secret or the real legacy master-name field. All `operator_audit_events` writes are in the same transaction as their state mutation.
- [x] **Step 4: Verify lifecycle and real-Postgres races**
  Run the focused Jest test and the new `operator-provisioning.integration-race.ts`. Prove unique-constraint losers cannot see/create another operator’s secret, test-only reset/disable clears the correct buckets, fresh stale sessions are denied, and no partial account/audit side effect survives rollback. Inspect records for zero plaintext password/hash exposure outside the one-time response.
- [x] **Step 5: Commit**
  ```bash
  git add frontend/lib/prisma.ts frontend/lib/operator-accounts.ts frontend/lib/operator-accounts.test.ts frontend/lib/operator-provisioning.integration-race.ts
  git commit -m "feat(admin): add operator credential lifecycle" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
  ```

### Task 4: Independent operator login and live sessions

**Files:**
- Modify: `frontend/lib/admin-ui-session.ts`
- Create: `frontend/lib/operator-auth.ts`
- Create: `frontend/lib/operator-auth.test.ts`
- Modify: `frontend/lib/admin-auth.ts`
- Modify: `frontend/lib/admin-guard.ts`
- Modify: `frontend/lib/backend-token.ts`
- Modify: `frontend/lib/backend-token.test.ts`
- Modify: `frontend/app/api/admin/login/route.ts`
- Modify: `frontend/app/api/admin/login/route.test.ts`
- Modify: `frontend/app/admin/login/login-form.tsx`

**Interfaces:**
- Produces `OperatorPrincipal = {id:string; role:"ADMIN"; kind:"LEGACY_GOOGLE"; credentialsVersion:null} | {id:string; role:"ADMIN"; kind:"MANAGED_OPERATOR"; credentialsVersion:number}`. Produces `getOperatorPrincipal(): Promise<OperatorAccessResult>`, where `OperatorAccessResult = {status:"authorized"; principal:OperatorPrincipal} | {status:"unauthenticated"} | {status:"forbidden"}`; the last status identifies a valid but insufficient privilege, not an invalid/dormant managed operator.
- Produces `createAdminUiSessionToken(managed?: ManagedOperatorPrincipal): Promise<string>`, backward-compatible boolean session validation, and `decodeAdminUiSessionToken(token:string): Promise<AdminUiSessionClaims | null>` for strictly validated signed claims. A legacy token preserves the old `{scope:"admin-ui"}` payload semantics. Managed token claims are strictly distinguished by `userId`, `operatorKind:"ADMIN_OPERATOR"`, `operatorCredentialsVersion:number`; `ManagedOperatorPrincipal` is the managed member of the principal union above.
- `getBackendToken` keeps legacy signing semantics for non-manager tokens. Add `mintBackendTokenForOperator(principal:ManagedOperatorPrincipal): Promise<string>` that signs `id` as `sub`, `role`, `account_kind:"ADMIN_OPERATOR"` and `credentials_version` only for operators approved by `getOperatorPrincipal`, with the unchanged five-minute TTL.
- `/api/admin/login` uses real managed authentication first but retains exact legacy-username/legacy-password fallback behavior for an ADMIN-role Google actor. No such legacy actor is required for a true managed operator. Invalid/new-role logins never silently substitute another issuer.

- [x] **Step 1: Write failing session and login-flow tests**
  Test genuine managed cookie issuance/verification after own-row lookup, invalid signature/expiry/wrong kind, mandatory live account state/role/version checks, dummy-bcrypt denial of unknown/personal/integration/disabled users, bounded lock expiry, and no mock success if DB auth fails. Include `test_reset_and_disable_invalidate_current_session_and_reenable_requires_fresh_login` and `test_changed_legacy_config_never_impersonates_an_operator`. Preserve legacy Google bootstrap without headers and a false user/role mismatch.
- [x] **Step 2: Run the tests red**
  Run `cd frontend && npm test -- --runInBand lib/operator-auth.test.ts app/api/admin/login/route.test.ts lib/backend-token.test.ts`. Expected: managed-session/claim/signing functionality absent. Do not weaken existing `admin-auth` cookie/TTL/CSRF assertions.
- [x] **Step 3: Implement canonical operator login and principal decoding**
  `getOperatorPrincipal` must classify the signed cookie unambiguously: a valid managed claim must match live DB type, ADMIN role, non-disabled state and current version; a token with any malformed/unknown managed marker is unauthorized, never a legacy fallback. Only a truly legacy token *without any managed marker* may use the established Auth.js ADMIN-role bootstrap. Add strict typed decoding helpers without changing legacy token expirations/options. All successful managed sign-ins issue a signed cookie; failed auth paths do not. Add safe operator-login outcome metrics/log context with no raw username, IP, cookie, credential or stack. Do not import `getOperatorPrincipal` into edge-only middleware if it would introduce Prisma/Node-only code; current guarded admin layout/API boundaries are the live checks.
- [x] **Step 4: Implement login endpoint, frontend guard, and backend-token claim separation**
  Preserve the existing same-origin check, bounded body, exact fields, CSRF/ordinary error behavior, and shared legacy password verification. Update the admin guard to resolve the operator principal and mint an operator-specific backend token only for it. For legacy Google, pass the already-resolved principal ID/role into `getBackendToken(session)`; for managed, use `mintBackendTokenForOperator`. Never call `getBackendToken()` without those resolved claims, which could select an unrelated coincidental Auth.js session. Ensure the login API does not invoke the new admin guard before deciding whether this is a managed or legacy login. Add a simple form message that direct operator sign-in is supported without claiming Google is required; do not erase the legacy link.
- [x] **Step 5: Run targeted authentication tests**
  Run Step 2 tests plus `frontend/lib/admin-auth.test.ts`, `lib/integration-auth.test.ts`, and relevant admin guard/API tests. Exercise reset → old session denied, disabled session denied, re-enable old session denied, and fresh session accepted. No secret is present in response HTML after a subsequent metadata/audit GET.
- [x] **Step 6: Commit**
  ```bash
  git add frontend/lib/admin-ui-session.ts frontend/lib/operator-auth.ts frontend/lib/operator-auth.test.ts frontend/lib/admin-auth.ts frontend/lib/admin-guard.ts frontend/lib/backend-token.ts frontend/lib/backend-token.test.ts frontend/app/api/admin/login frontend/app/admin/login/login-form.tsx
  git commit -m "feat(auth): add standalone operator login" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
  ```

### Task 5: Live FastAPI operator privilege boundary

**Files:**
- Create: `backend/app/services/operator_auth.py`
- Create: `backend/tests/test_operator_auth.py`
- Modify: `backend/app/auth.py`
- Modify the shared admin dependency in: `backend/app/routers/admin.py`, `backend/app/routers/condition_types.py`, `backend/app/routers/discount_codes.py`, `backend/app/routers/transit_timeline.py`, `backend/app/routers/subscription_plans.py`, `backend/app/routers/credit_packs.py`, `backend/app/routers/categories.py`, `backend/app/routers/three_d_chart.py`

**Interfaces:**
- `UserContext` keeps `user_id` and `role`; optional `account_kind` and `credentials_version` default to `None` so legacy website/admin tokens keep behavior.
- Produces `require_admin(user: UserContext = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> UserContext`, enforcing existing ADMIN-role 403 behavior and, only for `account_kind="ADMIN_OPERATOR"`, the live DB credential/type/version/disabled check. Every listed router’s shared admin dependency consumes this rather than a local role-only check.

- [x] **Step 1: Write failing backend-boundary tests**
  Test valid live operator vs missing row, disabled row, stale/mismatched credentials version, wrong role/kind, arbitrary other namespace, and provider failure. Assert a single parameterized `SELECT ... FROM users WHERE id = :user_id AND accountKind = :kind`, never interpolated ID/fragment/credentials. Assert legacy ADMIN context still returns unchanged and no managed-kind claim is accepted from request-body owner data. Include `test_live_operator_db_rejects_disabled_and_version_mismatch` and at least one real route/proxy-ID consistency case.
- [x] **Step 2: Run failing backend tests**
  `cd backend && ../.venv/bin/python -m pytest tests/test_operator_auth.py -q`. Expected: the shared live operator dependency is absent / raw DB-check calls fail.
- [x] **Step 3: Implement the shared live-operator guard**
  Check `get_current_user` before opening DB access, retain non-ADMIN 403 results, and parameterize the current `id` plus `ADMIN_OPERATOR` kind. Query `role`, `operatorCredentialsVersion`, and `operatorDisabledAt` for the stable ID; never the login, password, or cookie. Disabled/wrong-kind/missing/stale rows cannot authenticate, and DB errors must propagate to the safe generic-unavailable response. No SQLAlchemy mirror of the Prisma-owned users table is required.
- [x] **Step 4: Replace all eight role-only admin dependencies**
  Import the common `require_admin` from `app.services.operator_auth` and expose the same dependency name at each router, so existing admin handlers use it without request-body or endpoint-contract changes. Preserve legacy ADMIN tokens with absent new claims; add managed claims only in the backend token encoded by Task 4. Do not modify OAuth/integration/partner authentication grants in this task.
- [x] **Step 5: Run targeted and whole-backend verification**
  Run the new operator tests, then `cd backend && ../.venv/bin/python -m pytest -q`. Assert every listed router uses the common live guard, ordinary legacy privileged routes still authorize correctly, and a stale operator token is rejected after simulated reset/disable/re-enable. Report any existing failures rather than silently ignoring them.
- [x] **Step 6: Commit**
  ```bash
  git add backend/app/auth.py backend/app/services/operator_auth.py backend/app/routers/admin.py backend/app/routers/condition_types.py backend/app/routers/discount_codes.py backend/app/routers/transit_timeline.py backend/app/routers/subscription_plans.py backend/app/routers/credit_packs.py backend/app/routers/categories.py backend/app/routers/three_d_chart.py backend/tests/test_operator_auth.py
  git commit -m "fix(admin): recheck live operator privileges" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
  ```

### Task 6: Operator-management APIs and UI

**Files:**
- Create: `frontend/app/api/admin/operators/route.ts`
- Create: `frontend/app/api/admin/operators/route.test.ts`
- Create: `frontend/app/api/admin/operators/[id]/actions/route.ts`
- Create: `frontend/app/api/admin/operators/[id]/actions/route.test.ts`
- Create: `frontend/app/api/admin/operators/[id]/audit/route.ts`
- Create: `frontend/app/api/admin/operators/[id]/audit/route.test.ts`
- Create: `frontend/app/admin/operators/page.tsx`
- Create: `frontend/components/admin/OperatorManager.tsx`
- Create: `frontend/components/admin/OperatorManager.test.tsx`
- Modify: `frontend/app/admin/(panel)/layout.tsx` (and the existing admin navigation component if it separately owns links)
- Create: `frontend/lib/operator-guard.ts`, as the server-only adapter around Task 4’s `getOperatorPrincipal`

**Interfaces:**
- GET `/api/admin/operators` returns `{ operators, currentActorId }` with ID/login/display/kind/status/timestamps only; POST accepts `{login:string, displayName?:string}` and returns one creation credential. Exact-body constraints reject roles, operators, target IDs, hashes, scopes, versions, owner overrides, and passwords.
- POST `/api/admin/operators/[id]/actions` returns `{ temporaryPassword }` for `{action:"reset_password"}` and `{disabled:boolean}` for `{action:"set_disabled", disabled:boolean}`.
- GET `/api/admin/operators/[id]/audit` returns a bounded chronological list of safe actor/target/action/outcome/timestamp records; no raw login or credential fields. All guard results consume `getOperatorPrincipal`’s statuses as 200/401/403 and cannot be overridden by body/cookie claims.
- Client UI uses only those safe DTOs. Its credential-disclosure value is component memory, not local/session storage, URL, cookie, or a refetched list property.

- [x] **Step 1: Write failing route/UI tests**
  Cover current managed and legacy-Google actor authorization, missing-credential 401, legitimate non-admin 403, absent target 404, same-login/self-disable 409, validation/unknown-field/body-bound 422, provider-error 503, no password acceptance, target-before-actor isolation, and no caller-selected type/role. Include `test_operator_management_ui_covers_lifecycle_without_secret_leaks`: create two operators, reconcile list, wait/cancel pending, one-time reset dialog visibility, repeated-click prevention, per-row disable/re-enable, stable focus and keyboard close/focus restoration, bounded audit rendering, and no hash/password/prototype keys in safe responses or audit.
- [x] **Step 2: Run red tests**
  Run `cd frontend && npm test -- --runInBand app/api/admin/operators components/admin/OperatorManager.test.tsx`. Expect failures caused by absent management routes/UI/protected operator navigation.
- [x] **Step 3: Implement the server-only management API guard and routes**
  Preserve existing same-origin/body-limit protection. Treat a missing/invalid actor as 401 and valid but insufficient identity as 403; route a database exception only to the stable safe provider-unavailable error. Resolve `{id}` from route context as data, never as actor. Share `operator-guard.ts` across management and existing admin proxies, keeping Prisma out of middleware/browser bundles. Honor the creation/action helper transactions, reserved login conflict and self-disable protection from Task 3.
- [x] **Step 4: Implement the management page and accessible lifecycle controls**
  Add the guarded page/chart-independent navigation label “Operators”. Supply visible labels for login/display name and no password-entry-on-create. Display one generated password only on create/reset, disable submission while actions are pending, warn about reset/disable consequences, retain current displayed state on failure, and restore stable keyboard focus. Add a compact bounded audit viewer for action/outcome/UTC timestamps, with no raw request/credential details. Use existing admin components, styles, date formatting, and types rather than ad-hoc inline/UI or duplicated backend calls.
- [x] **Step 5: Verify admin and compatibility suites**
  Run Step 2 tests plus `frontend/lib/operator-auth.test.ts`, `app/api/admin/login/route.test.ts`, existing admin-layout/navigation, integration and operator tests. Assert neither handlers nor page emit credentials on GET/list/audit, a self-disable never reaches the database mutation, and ordinary/integration records are not included in operator list/actions. Intercept a second `fetch` on reset and confirm duplicate requests are suppressed and an already-shown secret is removed when the row is refetched.
- [x] **Step 6: Commit**
  ```bash
  git add frontend/app/api/admin/operators frontend/app/admin/operators 'frontend/app/admin/(panel)/layout.tsx' frontend/components/admin/OperatorManager.tsx frontend/components/admin/OperatorManager.test.tsx frontend/lib/operator-guard.ts
  git commit -m "feat(admin): add operator management interface" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
  ```
  If the navigation lives in a different component, include that exact modified source and test file as well.

### Task 7: Whole-branch review, delivery, and production verification

**Files:**
- Create: `docs/admin-operators.md`
- Modify: `docs/tasks.md`
- Modify, only for newly supported non-secret optional settings if introduced: `frontend/.env.example`
- Include exactly the approved design and this executed plan: `docs/superpowers/specs/2026-12-30-standalone-admin-operators-design.md`, `docs/superpowers/plans/2026-12-30-standalone-admin-operators.md`
- Create, if useful as an untracked non-secret testing utility: `frontend/scripts/local-operator-browser-verify.py`

**Interfaces:**
- Catalog a new **TASK-082 Standalone admin operator auth and provisioning** with completed/remaining evidence fields, not as a partial superposition of TASK-077/078.
- Operational documentation explains safe `/admin/login`, `/admin/operators`, role semantics, reset/disable/re-enable, reserve-name behavior, retention and one-time-password handling. Record that operators do not receive integration/OAuth grants or other users’ charts.
- Host-specific browser execution receives temporary credentials via runtime UI interaction or a redacted in-memory helper. No production password/token/Google OAuth value is checked in, printed, exported to external tools, or written as a default env var.

- [x] **Step 1: Document the feature and register TASK-082**
  Record normalized login requirements, protected route/status contract, migration `0025_admin_operators`, thirty-minute session TTL, safe audit and no-deletion boundary, and the user-approved verification-only operator disable/discard decision. Mark the design approved; do not mark TASK-077 browser verification complete.
- [x] **Step 2: Run repository checks and complete full fresh suites**
  Run the `pre-check` skill for changed files, `cd frontend && npm test -- --runInBand && npx tsc --noEmit && npm run lint && npx prisma validate && npm run build`, and `cd backend && ../.venv/bin/python -m pytest -q`. Run all three disposable-DB Node TSX concurrency suites and migrate from existing migration 0024 if supported, plus a fresh disposable database. Record exact counts/results and resolve all blocker/Important issues; do not release with failing checks or untested skipped operator tests.
- [x] **Step 3: Request independent whole-branch review**
  Invoke the code-review/reviewer workflow against `origin/main..HEAD`, the approved design/plan, final diff, and safety requirements. Require explicit checks for reserved-name ambiguity, raw cookie claim acceptance, mock-store bypasses, disabled/stale-version reuse, all eight backend guards, throttling cardinality/pruning, one-time credential disclosure, audit privacy, self-disable, actor/target isolation, and no regression in Google/integration/MCP. Fix each valid Critical/Important finding test-first, rerunning focused and full checks until the final branch is clean and independently reviewed.
- [x] **Step 4: Commit documentation and final reviewed fixes**
  Update TASK-082 and the plan checkboxes only for completed/tested steps. Record any genuinely incomplete production verification explicitly rather than claiming success. Stage only intended files; preserve the unrelated existing `frontend/package-lock.json` and original browser-inspection helper decisions rather than accidentally including/deleting them.
  ```bash
  git add docs/superpowers/specs/2026-12-30-standalone-admin-operators-design.md docs/superpowers/plans/2026-12-30-standalone-admin-operators.md docs/admin-operators.md docs/tasks.md
  git commit -m "docs(admin): record operator identity verification" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
  ```
- [ ] **Step 5: Land the reviewed branch and verify deployments**
  Fetch `origin/main`, ensure the feature branch is current and fresh tests/review still apply, then fast-forward push the already-authorized reviewed work with `git push origin HEAD:main`; no force push or hidden commits afterward. The user’s earlier instruction authorizes commit/push/deploy of the completed operator feature after review/tests. Monitor Vercel frontend and Railway backend status until both deployments for the final SHA are ready/healthy, record `/health` on `https://coffeewithastro-production.up.railway.app/health`, and verify the normal frontend migration/deploy build applied migration 0025 through its actual build evidence. **Exceptional production migrations, raw SQL, SSH, or `railway run` remain blocked unless separately and explicitly approved for that exact action.** Never substitute a production database command for an inadequate deployment pipeline.
- [ ] **Step 6: Run real-browser operator lifecycle checks with only synthetic accounts**
  Use a Playwright/CDP connection to a separately launched isolated debug Chrome profile; never reuse/copy the default Chrome profile or cookies. If legacy bootstrap requires user-provided Google/shared-secret entry, ask the human to enter those secrets directly in that isolated browser rather than handling them in tool input. Independently provision two synthetic operators with no real PII; verify direct managed `/admin/login` in a context **without a Google cookie**, guarded operator-management access, reset, disable/re-enable, stale-password/cookie rejection, safe audit history/statuses, and genuine legacy bootstrap without weakening it. Confirm an ordinary/integration user cannot access the management API or acquire operator/admin privileges. Do not use real personal chart data.
- [ ] **Step 7: Disable verification-only operators and record evidence**
  From a still-authorized genuine legacy or second managed operator, disable each verification-only operator. Verify both show disabled, their temporary credentials are not recoverable or returned on GET/audit, a fresh login fails, and previous valid cookies cannot become active after a reset/re-enable check. Discard every temporary test secret from the in-memory verification process, without logging its value, and preserve safe audit history. Do **not** disable the genuine administrator or the previous MCP test integration. Finish TASK-082 documentation with exact production SHA/migration/build/browser checks and any remaining limitation. Only after these checks may the separate paused TASK-077 generic OAuth + MCP browser verification resume; that task remains open unless separately verified.