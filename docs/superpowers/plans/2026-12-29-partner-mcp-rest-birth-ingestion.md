# Partner MCP + REST Birth/Question Ingestion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let admin-provisioned integration accounts submit birth details/questions through equivalent authenticated MCP and REST contracts, producing genuine owned charts with stable references, idempotent recovery, privacy redaction, and hard deletion.

**Architecture:** Complete TASK-077 first in Next.js/Prisma and the existing OAuth agent-token path, keeping charts owned by a stable integration `User`. Implement TASK-078 in focused FastAPI services: one relational/idempotency state machine, one real-chart orchestration path, then thin REST and installed-SDK MCP adapters. Non-ready charts remain quarantined and every retry uses the original resource with an attempt fence.

**Tech Stack:** Next.js 15.5, Auth.js 5 beta with JWT sessions, TypeScript, Prisma 7.9/PostgreSQL, FastAPI, Pydantic, SQLAlchemy async, pytest/Jest, official Python MCP SDK `>=1.2,<2`, existing Swiss Ephemeris chart engine and guarded Nominatim service.

**Spec:** `docs/superpowers/specs/2026-12-29-partner-mcp-rest-birth-ingestion-design.md`

## Global Constraints

- Preserve all existing personal-user Google sign-in, chart IDs, read-only scopes, REST routes, MCP tools, and refresh-token behavior unless a test below explicitly requires an additive change.
- Add exactly these scopes: `charts:write`, `questions:write`, `charts:delete`; only an enabled integration account may receive/use them.
- New integration accounts are `PREMIUM` with no `Payment` row. Premium changes no partner limit, existing AI cap, revocation, or ownership check. Ingestion performs no Gemini call and no credit debit.
- Public references use `cwr_`/`qwr_` plus at least 128 bits of CSPRNG base64url randomness. Ownership is always derived from authenticated `AgentContext.user_id`.
- Every mutation requires a non-PII `client_submission_key` of 16–128 allow-listed ASCII characters. REST JSON is at most 65,536 bytes. Unknown input fields are rejected.
- Birth contract: name 1–120 trimmed characters; real `YYYY-MM-DD` from 1800-01-01 through the current UTC date; strict `HH:MM`; place 2–300 trimmed characters; finite paired coordinates in [-90,90]/[-180,180]; no arbitrary timezone/provider option. The 1800 lower bound is the v1 validation choice; all other date/range behavior must be exercised against the real engine.
- Chart-create accepts at most 20 questions, each 1–4,000 trimmed characters. Consent requires literal attestation, the current policy `2026-12-29`, and exactly the three purposes in the spec.
- Idempotency rules are the approved rules in the spec: pre-reservation validation failures do not burn a key; permanent failures replay; retryable failures and expired 10-minute leases resume the original resource; an attempt/fencing version blocks late workers.
- Non-ready partner charts are invisible to legacy list/get/reading/question operations. Final chart readiness and submission success commit together. No new-key attempt may adopt a partial chart.
- Initial configurable limits are 30 partner writes/integration/minute, 100 new charts/integration/UTC day, and 500 new questions/integration/UTC day, backed by PostgreSQL. A successful replay creates no resource unit.
- Retention is `until_deleted`. Partner deletion hard-deletes chart/questions/submissions/caches in one transaction; revocation/disable blocks work without deleting resources.
- Never log or return in operational errors: submitted names, DOB/time/place, coordinates, question text, credential material, provider response bodies, SQL, or stack traces. Do not weaken existing redaction elsewhere.
- No new runtime dependency or MCP SDK migration. Use existing `bcryptjs`, `jose`/JWT, `secrets`, Pydantic, Prisma, SQLAlchemy, and installed FastMCP APIs.
- All new persisted timestamps are UTC `Timestamptz(3)` in Prisma and `DateTime(timezone=True, precision=3)` in SQLAlchemy. IDs/submission outcomes stored for replay must contain references/status only, never birth/question payloads.
- Normal tests never call a live external provider. Real PostgreSQL tests use only a disposable loopback database named by `TEST_PARTNER_DATABASE_URL`; no production migration or `railway run` command is part of this plan.
- At execution start use `superpowers:using-git-worktrees`. Keep the work isolated from existing untracked marketing/docs work.
- Before every commit, the repo-local effective `git config user.email` must be `prateekdesai1990@gmail.com`; never modify global git config. Stage only files named by that task. Every commit message's final trailer is `Co-Authored-By: Claude Code <noreply@anthropic.com>`.
- Backend commands below run with working directory `backend/`; frontend/Prisma commands run with working directory `frontend/`. Root-level file paths remain repo-relative.

## Review Focus

1. **Crash/timeout after `generate_chart` commits but before success:** a same-key retry must reuse/quarantine the original chart and fence the late worker. Owner: Task 9, `test_stale_worker_cannot_finalize_a_newer_attempt`.
2. **Client retry and error classification:** permanent, retryable, active, stale, and changed-payload cases must not silently select the wrong state or create twice. Owner: Tasks 7 and 9.
3. **Disabled/wrong-kind identities at every issuance path:** existing access, refresh rotation, direct backend calls, and new OAuth authorization must all fail without relinking ownership. Owner: Tasks 3 and 4.
4. **Legacy IDs/tools expose an unfinished chart:** `list_charts`, `get_chart`, readings, and questions must exclude non-ready partner charts while old personal charts still work. Owner: Task 11.
5. **Adversarial sensitive input:** Unicode, invalid/ambiguous civil times, malformed coordinates, oversized JSON, and unique marker strings must produce bounded safe errors and no marker in logs. Owners: Tasks 6, 8, 11, and the Task 13 redaction gate.

---

### Task 1: Integration identity persistence and account lifecycle

**Files:**
- Modify: `frontend/prisma/schema.prisma`
- Create: `frontend/prisma/migrations/0022_integration_identity/migration.sql`
- Create: `frontend/lib/integration-accounts.ts`
- Create: `frontend/lib/integration-accounts.test.ts`
- Modify: `frontend/types/next-auth.d.ts`
- Create: `backend/tests/test_integration_identity_schema.py`

**Interfaces:**
- Produces: `provisionIntegration(actorUserId: string, input: { login: string; displayName: string }): Promise<{ id: string; login: string; temporaryPassword: string; tier: "PREMIUM" }>`.
- Produces: `verifyIntegrationCredentials(login: string, password: string): Promise<{ id: string; credentialsVersion: number } | null>`.
- Produces: `resetIntegrationPassword(actorUserId: string, integrationId: string)`, `setIntegrationDisabled(actorUserId: string, integrationId: string, disabled: boolean)`, `revokeIntegrationGrant(actorUserId: string, integrationId: string, grantId: string)`, and `deleteIntegrationAccount(actorUserId: string, integrationId: string)`.
- Produces Prisma `User.accountKind`, `integrationLogin`, `passwordHash`, `disabledAt`, `credentialsVersion` and safe `IntegrationAuditEvent`, consumed by Tasks 2–4.

- [ ] **Step 1: Write failing lifecycle tests**
  Cover: admin provisioning creates `accountKind=INTEGRATION`, role `USER`, unique normalized login and PREMIUM subscription with zero token balance/no Payment; temporary password has >=256 bits and only a hash persists; wrong/disabled/personal credentials return null; reset increments `credentialsVersion` without changing resources/grants; disable revokes all grants but preserves Kundlis; re-enable preserves revoked grants; grant revocation and account deletion are integration-scoped; audit arguments never include password/body/hash. Include static migration assertions for nullable backward-compatible columns, unique login, enum defaults, and UTC audit timestamps.
- [ ] **Step 2: Verify the tests fail for the missing schema/service**
  Run `npm test -- --runInBand lib/integration-accounts.test.ts` and `python -m pytest tests/test_integration_identity_schema.py -q` from their respective directories. Expected: FAIL because the Prisma fields and `integration-accounts` module do not exist.
- [ ] **Step 3: Implement migration and lifecycle service**
  Generate one migration through the repository's local development DB workflow, review it, and keep `users` Prisma-owned (no SQLAlchemy `User` mapping). Use `Prisma.$transaction` for User+Subscription and disable/revoke writes, existing `bcryptjs` cost policy, `randomBytes(32).toString("base64url")` for passwords, and a generated unique `.invalid` email. Enforce login normalization and uniqueness in the DB as well as the service. Audit only safe actor/integration/grant/action/time/outcome metadata.
- [ ] **Step 4: Generate/validate and run the focused tests**
  Run `npx prisma generate && npx prisma validate`, then the two test commands above. Expected: PASS; a disposable DB applies `0022_integration_identity` without altering existing rows.
- [ ] **Step 5: Commit Task 1**
  ```bash
  git add frontend/prisma/schema.prisma frontend/prisma/migrations/0022_integration_identity/migration.sql frontend/lib/integration-accounts.ts frontend/lib/integration-accounts.test.ts frontend/types/next-auth.d.ts backend/tests/test_integration_identity_schema.py
  git commit -m "feat(partners): add integration account lifecycle" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
  ```

### Task 2: Admin integration management API and UI

**Files:**
- Create: `frontend/app/api/admin/integrations/route.ts`
- Create: `frontend/app/api/admin/integrations/route.test.ts`
- Create: `frontend/app/api/admin/integrations/[id]/actions/route.ts`
- Create: `frontend/app/api/admin/integrations/[id]/actions/route.test.ts`
- Create: `frontend/app/api/admin/integrations/[id]/route.ts`
- Create: `frontend/app/api/admin/integrations/[id]/route.test.ts`
- Create: `frontend/app/admin/(panel)/integrations/page.tsx`
- Create: `frontend/app/admin/(panel)/integrations/page.test.tsx`
- Create: `frontend/components/admin/IntegrationManager.tsx`
- Create: `frontend/components/admin/IntegrationManager.test.tsx`
- Modify: `frontend/app/admin/(panel)/layout.tsx`
- Modify: `frontend/types/admin.ts`

**Interfaces:**
- Consumes every lifecycle function produced by Task 1 and the existing `requireAdminBackendToken` guard.
- Produces `GET|POST /api/admin/integrations` and `POST /api/admin/integrations/{id}/actions` with a discriminated body: `reset_password`, `set_disabled`, or `revoke_grant`, plus `DELETE /api/admin/integrations/{id}` for irreversible account deletion.

- [ ] **Step 1: Write failing route and component tests**
  Assert unauthenticated/non-admin denial before lifecycle calls; GET contains only id/login/status/tier/scopes/grant IDs/client IDs/timestamps; POST returns a temporary password only once; actions validate their exact body and target ownership; repeated GET never returns `passwordHash`, token material, or a previous password. Component tests cover provision, reset disclosure/copy-once, disable/re-enable, named grant revoke, and an explicit typed integration-login confirmation before account deletion.
- [ ] **Step 2: Run the focused tests to verify failure**
  Run `npm test -- --runInBand app/api/admin/integrations app/admin/\(panel\)/integrations components/admin/IntegrationManager.test.tsx`. Expected: FAIL because routes/components are absent.
- [ ] **Step 3: Implement guarded routes and the admin panel**
  Follow existing direct-Prisma admin-route conventions. Keep body sizes bounded and outputs safe. Add a visible `Integrations` navigation link and a responsive manager with visible labels, focus preservation, pending/error states, and a destructive confirmation dialog. Do not add a public Premium/upgrade control.
- [ ] **Step 4: Run tests and typecheck**
  Run the Step 2 command and `npx tsc --noEmit`. Expected: PASS and zero type errors.
- [ ] **Step 5: Commit Task 2**
  ```bash
  git add frontend/app/api/admin/integrations frontend/app/admin/\(panel\)/integrations frontend/components/admin/IntegrationManager.tsx frontend/components/admin/IntegrationManager.test.tsx frontend/app/admin/\(panel\)/layout.tsx frontend/types/admin.ts
  git commit -m "feat(admin): manage integration accounts and grants" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
  ```

### Task 3: Integration-only credentials sign-in and live session invalidation

**Files:**
- Modify: `frontend/auth.ts`
- Modify: `frontend/auth.config.ts`
- Create: `frontend/app/(auth)/signin/actions.ts`
- Create: `frontend/components/auth/IntegrationSignInForm.tsx`
- Modify: `frontend/app/(auth)/signin/page.tsx`
- Create: `frontend/lib/integration-auth.test.ts`
- Create: `frontend/components/auth/IntegrationSignInForm.test.tsx`
- Modify: `frontend/types/next-auth.d.ts`

**Interfaces:**
- Consumes Task 1 `verifyIntegrationCredentials` and account/version fields.
- Produces server action `integrationSignInAction(callbackUrl: string, formData: FormData): Promise<void>`; `signIn("credentials", { login, password, redirectTo: callbackUrl, redirect: false })` errors are converted to generic form failure.
- Produces `accountKind`, `credentialsVersion`, and `integrationDenied` session/JWT metadata without exposing password state.

- [ ] **Step 1: Write failing authentication tests**
  Cover credentials success only for active INTEGRATION users; personal Google-only users and unknown/wrong credentials indistinguishable; existing Google users unchanged; an integration cannot sign in through Google auto-link; subscription upsert never downgrades integration Premium; invalid callback URLs fall back to `/dashboard`; reset version or `disabledAt` denies an already-issued integration session without changing ordinary sessions; accountKind `INTEGRATION` never becomes ADMIN.
- [ ] **Step 2: Run the tests to verify failure**
  Run `npm test -- --runInBand lib/integration-auth.test.ts components/auth/IntegrationSignInForm.test.tsx`. Expected: FAIL because the action/form and credentials branch are absent.
- [ ] **Step 3: Implement the credentials provider and session check**
  Use Auth.js `Credentials` with JWT sessions (the adapter does not persist credentials-provider users). Delegate verification to Task 1 and emit generic errors. On each `auth()` evaluation for a token marked INTEGRATION, re-read only that user's status/version; mismatch sets `integrationDenied`, and the session callback removes usable user identity/role. Avoid a DB read for ordinary session refreshes. Add a labeled integration form below a clear divider from Google sign-in.
- [ ] **Step 4: Run focused and existing auth tests**
  Run the Step 2 command, `npm test -- --runInBand app/\(auth\)/signin lib/resolve-session.test.ts`, and `npx tsc --noEmit`. Expected: PASS.
- [ ] **Step 5: Commit Task 3**
  ```bash
  git add frontend/auth.ts frontend/auth.config.ts frontend/app/\(auth\)/signin frontend/components/auth/IntegrationSignInForm.tsx frontend/components/auth/IntegrationSignInForm.test.tsx frontend/lib/integration-auth.test.ts frontend/types/next-auth.d.ts
  git commit -m "feat(auth): sign in integration accounts securely" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
  ```

### Task 4: Integration-scoped OAuth issuance and backend identity enforcement

**Files:**
- Modify: `frontend/lib/oauth.ts`
- Create: `frontend/lib/integration-oauth.ts`
- Create: `frontend/lib/integration-oauth.test.ts`
- Modify: `frontend/lib/agent-token.ts`
- Modify: `frontend/lib/agent-token.test.ts`
- Modify: `frontend/lib/oauth-token.ts`
- Modify: `frontend/lib/oauth-token.test.ts`
- Modify: `frontend/lib/oauth-authorize.ts`
- Modify: `frontend/lib/oauth-authorize.test.ts`
- Modify: `frontend/app/oauth/authorize/page.tsx`
- Modify: `frontend/app/api/oauth/authorize/route.ts`
- Modify: `frontend/app/api/oauth/authorize/route.test.ts`
- Modify: `backend/app/agent_auth.py`
- Modify: `backend/tests/test_agent_auth.py`

**Interfaces:**
- Produces `scopesAllowedForAccount(scopes: readonly OAuthScope[], accountKind: "PERSONAL" | "INTEGRATION", disabledAt: Date | null): boolean`.
- Produces OAuth scope constants/descriptions and the optional token claim `account_kind="INTEGRATION"`; backend `AgentContext.account_kind` defaults to `PERSONAL` for old tokens/tests.
- Produces backend `SCOPE_CHARTS_WRITE`, `SCOPE_QUESTIONS_WRITE`, `SCOPE_CHARTS_DELETE`, accepted by `ALL_SCOPES` and enforced on every direct call.

- [ ] **Step 1: Write failing cross-layer scope tests**
  Personal users requesting any write scope are denied at authorization; integrations must explicitly approve each scope; tampered consent POST is denied; a disabled integration cannot exchange a code or rotate refresh; refresh replay still revokes only its own grant; frontend/backend mints reject wrong-kind write scopes. A backend integration claim with a disabled/missing/non-integration owner gets 401, while revoked grants still get 401 and valid tokens missing a scope get 403. Existing old tokens without `account_kind` keep their prior read behavior.
- [ ] **Step 2: Run focused tests to verify failure**
  Run `npm test -- --runInBand lib/integration-oauth.test.ts lib/agent-token.test.ts lib/oauth-token.test.ts lib/oauth-authorize.test.ts app/api/oauth/authorize/route.test.ts` and `python -m pytest tests/test_agent_auth.py -q`. Expected: FAIL on unknown scopes/missing account gates.
- [ ] **Step 3: Implement consistent issuance and live rechecks**
  Apply `scopesAllowedForAccount` at GET consent, POST consent, code exchange, and refresh rotation; never trust only page-hidden fields. Add the optional account claim to new integration tokens. In backend auth, use a parameterized raw `SELECT` of `accountKind`/`disabledAt` from Prisma-owned `users` for integration-marked requests (do not map `users` in SQLAlchemy). Reject write scopes on PERSONAL contexts even if a DB grant was altered out-of-band.
- [ ] **Step 4: Run all OAuth/agent-token regression tests**
  Run `npm test -- --runInBand lib/oauth app/oauth app/api/oauth lib/agent-token.test.ts app/api/auth` and `python -m pytest tests/test_agent_auth.py tests/test_agent_api.py -q`, then `npx tsc --noEmit`. Expected: PASS and no widened existing grant.
- [ ] **Step 5: Commit Task 4**
  ```bash
  git add frontend/lib/oauth.ts frontend/lib/integration-oauth.ts frontend/lib/integration-oauth.test.ts frontend/lib/agent-token.ts frontend/lib/agent-token.test.ts frontend/lib/oauth-token.ts frontend/lib/oauth-token.test.ts frontend/lib/oauth-authorize.ts frontend/lib/oauth-authorize.test.ts frontend/app/oauth/authorize frontend/app/api/oauth/authorize backend/app/agent_auth.py backend/tests/test_agent_auth.py
  git commit -m "feat(oauth): enforce integration write scopes" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
  ```

### Task 5: Partner resource, idempotency, and usage persistence

**Files:**
- Modify: `frontend/prisma/schema.prisma`
- Create: `frontend/prisma/migrations/0023_partner_ingestion/migration.sql`
- Create: `backend/app/models/partner.py`
- Modify: `backend/app/models/__init__.py`
- Create: `backend/tests/test_partner_model_metadata.py`

**Interfaces:**
- Produces SQLAlchemy `PartnerChart`, `PartnerQuestion`, `PartnerSubmission`, and `PartnerUsage`, with Python attribute mappings for every Prisma field.
- Produces DB relations: PartnerChart→User and Kundli; PartnerQuestion/PartnerSubmission→PartnerChart; all integration-owned deletion paths `ON DELETE CASCADE`. `PartnerSubmission` has attempt/lease/fingerprint/minimal-response fields and unique `(integrationUserId, operation, clientSubmissionKey)`.

- [ ] **Step 1: Write failing schema-parity tests**
  Mirror the assertions in `test_model_metadata.py`: exact columns/nullability/UTC precision/defaults, globally unique chart/question refs, unique Kundli relation and idempotency composite, usage composite primary key, cascade FK actions, timestamp-bearing fields, and no unresolved ORM FK to `users`. Assert minimal replay JSON/error fields are present but no raw request-body/request-text column exists.
- [ ] **Step 2: Verify schema tests fail**
  Run `python -m pytest tests/test_partner_model_metadata.py tests/test_model_metadata.py -q`. Expected: FAIL because models/migration are absent.
- [ ] **Step 3: Implement Prisma models, reviewed migration, and SQLAlchemy mirrors**
  Use string statuses for the explicit processing states and JSON only for safe references/status/error response data. Store consent policies/purposes/version/attested-at on PartnerChart and a 64-character keyed fingerprint on PartnerSubmission. Do not add `rawRequest`, raw query logs, or plaintext credentials. Keep `users` outside ORM metadata as the existing metadata tests require.
- [ ] **Step 4: Validate and apply on disposable PostgreSQL**
  Run `npx prisma generate && npx prisma validate`; with `DATABASE_URL` pointed at the disposable test DB run `npx prisma migrate deploy`; then run Step 2. Expected: migration applies, old Kundli rows have no PartnerChart row, tests PASS.
- [ ] **Step 5: Commit Task 5**
  ```bash
  git add frontend/prisma/schema.prisma frontend/prisma/migrations/0023_partner_ingestion/migration.sql backend/app/models/partner.py backend/app/models/__init__.py backend/tests/test_partner_model_metadata.py
  git commit -m "feat(partners): persist owned ingestion resources" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
  ```

### Task 6: Strict partner contracts, canonical fingerprints, and civil-time validation

**Files:**
- Create: `backend/app/schemas/partner.py`
- Create: `backend/app/services/partner_canonical.py`
- Create: `backend/app/services/partner_birth_time.py`
- Modify: `backend/app/config.py`
- Create: `backend/tests/test_partner_contracts.py`
- Create: `backend/tests/test_partner_birth_time.py`

**Interfaces:**
- Produces strict Pydantic `PartnerBirthDetails`, `PartnerConsent`, `PartnerChartCreateRequest`, `PartnerQuestionCreateRequest`, `PartnerChartResponse`, and `PartnerQuestionResponse`.
- Produces `canonical_request_fingerprint(operation: str, payload: BaseModel) -> str`, a 64-char HMAC-SHA256 using `PARTNER_IDEMPOTENCY_HMAC_SECRET`; production has no insecure fallback.
- Produces `validate_civil_birth_time(birth_date: date, time_text: str, latitude: float, longitude: float) -> None`, raising a safe field-coded validation exception.

- [ ] **Step 1: Write failing contract and timezone tests**
  Cover: canonical valid payload; unknown fields/wrong JSON types/coercions; key syntax/length; trimmed boundaries; NaN/inf/single coordinates; before-1800, after-current-UTC, impossible dates, seconds in time; >20 blank/long questions; consent false/missing/extra purpose/wrong policy. Assert semantically identical key order/whitespace canonicalizes identically, operation differs, and HMAC uses no submitted raw value. Timezone cases: `2024-03-10 02:30 America/New_York` nonexistent and `2024-11-03 01:30` ambiguous fail; `2024-01-15 09:30 Pune` and a historical Asia/Kolkata civil time pass.
- [ ] **Step 2: Run focused tests to verify failure**
  Run `python -m pytest tests/test_partner_contracts.py tests/test_partner_birth_time.py -q`. Expected: FAIL because modules/config are absent.
- [ ] **Step 3: Implement typed contracts and safe helpers**
  Use `ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)` plus bounded validators. Keep the external time string `HH:MM` for Kundli compatibility. Derive IANA zone at coordinates with installed `timezonefinder`; use `ZoneInfo` fold=0/1 UTC round trips to reject nonexistent/ambiguous times, never silently shift. Allow the existing chart engine's LMT fallback only when no IANA zone exists and return a clearly tested safe failure if engine range is unsupported.
- [ ] **Step 4: Run contract tests and existing config import tests**
  Run the Step 2 command and `python -m pytest tests/test_model_metadata.py -q`. Expected: PASS with no secret echoed in assertion/error output.
- [ ] **Step 5: Commit Task 6**
  ```bash
  git add backend/app/schemas/partner.py backend/app/services/partner_canonical.py backend/app/services/partner_birth_time.py backend/app/config.py backend/tests/test_partner_contracts.py backend/tests/test_partner_birth_time.py
  git commit -m "feat(partners): validate canonical birth submissions" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
  ```

### Task 7: Atomic idempotency state machine and shared write limits

**Files:**
- Create: `backend/app/services/partner_submissions.py`
- Create: `backend/app/services/partner_usage.py`
- Create: `backend/tests/test_partner_submissions.py`
- Create: `backend/tests/test_partner_usage.py`

**Interfaces:**
- Produces `reserve_submission(db, *, owner_id: str, operation: str, key: str, request_hmac: str, resource_kind: str, resource_ref: str, now: datetime) -> Reservation`.
- `Reservation` exposes `action: Literal["create", "retry", "replay", "in_progress"]`, submission ID, current `attempt`, existing safe response/error if applicable, and chart relation where relevant. Changed fingerprints raise stable `idempotency_conflict`.
- Produces `mark_submission_succeeded(...) -> bool` and `mark_submission_failed(..., permanent: bool) -> bool`, each conditional on submission ID + expected attempt.
- Produces async `reserve_partner_usage(db, owner_id: str, kind: Literal["write_minute", "chart_day", "question_day"], now: datetime) -> None`, raising safe `rate_limited`/`cap_reached` with retry metadata.

- [ ] **Step 1: Write failing state and concurrency tests**
  Pin: same-key ready replay, permanent replay, same-key retryable retry with incremented attempt, processing-before-10-minute conflict, processing-after-10-minute retry, changed fingerprint conflict, operation scoping, same key allowed for two integrations, stale success/failure returning false, replay carrying no sensitive body. Usage tests pin all 30/100/500 boundaries, UTC windows, persisted counts, and independent integrations.
- [ ] **Step 2: Run tests to verify failure**
  Run `python -m pytest tests/test_partner_submissions.py tests/test_partner_usage.py -q`. Expected: FAIL because services are absent.
- [ ] **Step 3: Implement PostgreSQL-atomic helpers**
  Use `INSERT ... ON CONFLICT DO NOTHING` followed by conditional state updates; do not rely on check-then-insert or a poisoned transaction after an IntegrityError. New/retried reservations use short commits with the caller's initial resource work; no provider call occurs under a lock. Store no raw payload. Usage uses conditional atomic upsert/counter checks with a hashed owner key and expiry.
- [ ] **Step 4: Run unit tests and real-Postgres concurrency gate**
  First run Step 2. Then, against the migrated disposable DB, run `TEST_PARTNER_DATABASE_URL=... python -m pytest tests/test_partner_submissions.py tests/test_partner_usage.py -q`. Add a required real-DB test where two independent sessions race one key and exactly one reservation/resource action wins, plus competing usage counters never exceed the cap. Expected: PASS; normal suite may explicitly skip only the real-DB cases when the variable is absent.
- [ ] **Step 5: Commit Task 7**
  ```bash
  git add backend/app/services/partner_submissions.py backend/app/services/partner_usage.py backend/tests/test_partner_submissions.py backend/tests/test_partner_usage.py
  git commit -m "feat(partners): make ingestion retries atomic" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
  ```

### Task 8: Guarded birth geocoding and privacy-safe chart errors/logs

**Files:**
- Create: `backend/app/services/partner_geocoding.py`
- Modify: `backend/app/services/chart_service.py`
- Modify: `backend/app/services/geocoding.py`
- Create: `backend/tests/test_partner_geocoding.py`
- Modify: `backend/tests/test_chart_service.py` (or the existing chart-service test file if named differently)

**Interfaces:**
- Produces `geocode_birth_place(db: AsyncSession, place: str) -> tuple[float, float]`, using `app.services.local_sky_places.search_public_places` and selecting the first valid bounded candidate.
- Produces typed safe no-result and retryable provider errors consumed by Task 9; no exception includes place/coordinates/provider body.

- [ ] **Step 1: Write failing geocoding/redaction tests**
  Assert the partner path calls the shared search gate, makes zero direct `_nominatim_search` calls, validates finite coordinates, distinguishes no result from provider/database outage, and never invents a fallback coordinate. Use unique markers for place/coordinates and capture logs/exception strings from missing-geocode and failure paths in `chart_service`/`geocoding`; every marker must be absent.
- [ ] **Step 2: Run tests to verify current failures**
  Run `python -m pytest tests/test_partner_geocoding.py -q` and the selected existing chart-service redaction tests. Expected: FAIL on the missing wrapper and current raw place/coordinate log messages.
- [ ] **Step 3: Implement the wrapper and redact touched paths**
  Reuse the shared PostgreSQL provider reservation/cache behavior. Replace place/coordinate-bearing log messages with stable event codes; make geocoding/chart ValueErrors safe without breaking existing stable status mapping. Do not add a second unbudgeted Nominatim loop or fake coordinates.
- [ ] **Step 4: Run geocoding, chart, and public-sky regressions**
  Run `python -m pytest tests/test_partner_geocoding.py tests/test_chart_service.py tests/test_local_sky_places.py tests/test_local_sky_public.py -q` (use the actual chart-service test filename discovered in Step 1). Expected: PASS with external requests mocked/skipped as already configured.
- [ ] **Step 5: Commit Task 8**
  ```bash
  git add backend/app/services/partner_geocoding.py backend/app/services/chart_service.py backend/app/services/geocoding.py backend/tests/test_partner_geocoding.py backend/tests/test_chart_service.py
  git commit -m "fix(partners): guard geocoding and redact birth data" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
  ```

### Task 9: Genuine chart creation with quarantine and fenced recovery

**Files:**
- Create: `backend/app/services/partner_charts.py`
- Create: `backend/tests/test_partner_charts.py`

**Interfaces:**
- Produces `create_partner_chart(db, agent, request: PartnerChartCreateRequest, *, chart_fn=generate_chart, geocode_fn=geocode_birth_place, now_fn=...) -> PartnerChartResponse`.
- Produces `resolve_owned_partner_chart(db, agent, chart_ref: str, *, include_non_ready: bool = False) -> PartnerChart` and `new_public_ref(kind: Literal["chart", "question"]) -> str` for Tasks 10–12.

- [ ] **Step 1: Write failing lifecycle tests**
  Cover: new owned Kundli+PartnerChart+questions+submission commit before compute; exact real-engine invocation `house_system="P", transit_date=None`; READY response shape/status/questions; no Gemini/credit function called. Same-key READY replay invokes compute once; permanent no-result replay does not retry; retryable provider failure retried with same Kundli/ref; changed payload conflicts; two active callers cannot compute; failed/non-ready refs quarantine. Add `test_stale_worker_cannot_finalize_a_newer_attempt`: pause old attempt after its cache commit, expire/retry, finish new attempt, then release old worker and assert old finalize returns false, one chart/ref remains, and no newer result is overwritten. Include crash points before/after engine commit and deletion before late completion.
- [ ] **Step 2: Run lifecycle tests to verify failure**
  Run `python -m pytest tests/test_partner_charts.py -q`. Expected: FAIL because chart orchestration is absent.
- [ ] **Step 3: Implement chart orchestration**
  Generate CSPRNG IDs/refs, create the base rows and daily usage atomically, then commit before provider work. Prefill supplied/shared-geocoded coordinates, validate civil time, call the genuine chart fn, and finalize PartnerChart+submission in one conditional short transaction. Classify deterministic vs retryable failures without exposing exception strings. On retry, resume existing IDs and increment attempt. Return replay responses as copies with `idempotent_replay=true`, never mutate stored replay JSON.
- [ ] **Step 4: Run focused tests plus a real-engine equivalence check**
  Run Step 1's command and `python -m pytest tests/test_partner_charts.py::test_real_chart_matches_existing_engine -q`. The latter creates equivalent internal/partner inputs on the disposable DB, runs actual `generate_chart`, and compares deterministic chart output excluding metadata. Expected: PASS and only one logical partner chart across retries.
- [ ] **Step 5: Commit Task 9**
  ```bash
  git add backend/app/services/partner_charts.py backend/tests/test_partner_charts.py
  git commit -m "feat(partners): create genuine charts idempotently" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
  ```

### Task 10: Idempotent question ingestion and hard deletion

**Files:**
- Create: `backend/app/services/partner_questions.py`
- Create: `backend/tests/test_partner_questions.py`
- Modify: `backend/app/services/partner_charts.py`
- Modify: `backend/tests/test_partner_charts.py`

**Interfaces:**
- Produces `add_partner_question(db, agent, chart_ref: str, request: PartnerQuestionCreateRequest, *, now_fn=...) -> PartnerQuestionResponse`.
- Produces `delete_partner_chart(db, agent, chart_ref: str) -> None`; repeated deletion raises stable `not_found` and never recreates the historical idempotency record.

- [ ] **Step 1: Write failing question/deletion tests**
  Cover accepted status/shape, no AI/charge, same-key replay, changed fingerprint, active/stale behavior where applicable, READY-only charts, 500/day cap, cross-owner internal ID/public ref denial, and question ref randomness. Delete each READY/permanent-failed/retryable/processing state and assert Kundli, PartnerChart, PartnerQuestions, PartnerSubmissions, ChartCache, AiPrecomputedResult, and chart-scoped access rows are removed in one transaction. Repeat delete=404; reusing the deleted key is documented as a new submission; another integration cannot delete by ref.
- [ ] **Step 2: Run tests to verify failure**
  Run `python -m pytest tests/test_partner_questions.py tests/test_partner_charts.py -q`. Expected: FAIL because public mutations are absent.
- [ ] **Step 3: Implement question service and cascade delete**
  Keep question insertion+receipt+usage atomic; no provider call or long lease is needed. Resolve only owned refs through Task 9. Delete the base Kundli by its resolved internal ID and rely on the migration's real DB cascades, never a controller loop over arbitrary IDs. Clear any stale ORM identity state and ensure late fenced completion cannot reinsert resources.
- [ ] **Step 4: Run focused and real-DB cascade tests**
  Run Step 2 and the real-DB deletion/concurrency cases with `TEST_PARTNER_DATABASE_URL` set. Expected: PASS with rows verified absent after commit.
- [ ] **Step 5: Commit Task 10**
  ```bash
  git add backend/app/services/partner_questions.py backend/tests/test_partner_questions.py backend/app/services/partner_charts.py backend/tests/test_partner_charts.py
  git commit -m "feat(partners): ingest questions and delete owned charts" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
  ```

### Task 11: Versioned REST adapters and backward-compatible chart lookup

**Files:**
- Create: `backend/app/routers/partner.py`
- Modify: `backend/app/main.py`
- Modify: `backend/app/routers/agent.py`
- Modify: `backend/app/services/agent_tools.py`
- Modify: `backend/app/schemas/agent.py`
- Create: `backend/tests/test_partner_api.py`
- Modify: `backend/tests/test_agent_api.py`

**Interfaces:**
- Produces `POST /agent/v1/charts` (`charts:write`), `POST /agent/v1/charts/{chart_ref}/questions` (`questions:write`), and `DELETE /agent/v1/charts/{chart_ref}` (`charts:delete`).
- New successful creates return 201; exact successful replays return 200 with `idempotent_replay=true`; delete returns 204. Error `detail` keeps the existing stable `{error, message, ...}` pattern.
- Existing chart read accepts a legacy internal ID or owned `cwr_` ref, returning chart JSON only for READY partner charts. Chart summaries add optional `chart_ref` without removing current fields.

- [ ] **Step 1: Write failing REST and legacy regression tests**
  Cover each valid route, scope/invalid/revoked/disabled denial, shared-service call identity, stable statuses/error mapping, and replay status. Pin actual and Content-Length bodies at 65,536/65,537 bytes and invalid JSON. Assert input marker strings never appear in error/log output. Legacy tests cover unchanged personal list/get; `chart_ref` additive only when present; non-ready partner charts absent from list and rejected from get/readings/questions; internal-ID lookup cannot bypass quarantine; cross-owner refs are not revealed.
- [ ] **Step 2: Run focused tests to verify failure**
  Run `python -m pytest tests/test_partner_api.py tests/test_agent_api.py -q`. Expected: FAIL with missing routes/ref resolver.
- [ ] **Step 3: Implement thin adapters and owned ref resolution**
  Register a focused `APIRouter(prefix="/agent/v1")` using the existing bearer dependencies/rate helper. Read cached request bytes for the exact body cap before model decoding. Delegate all business decisions to Tasks 9–10. Join/filter PartnerChart in shared list/ownership functions so REST, MCP, and future callers inherit quarantine; keep current personal responses compatible.
- [ ] **Step 4: Run full agent API regression**
  Run `python -m pytest tests/test_partner_api.py tests/test_agent_api.py tests/test_agent_auth.py -q`. Expected: PASS; no partner request calls a different service implementation.
- [ ] **Step 5: Commit Task 11**
  ```bash
  git add backend/app/routers/partner.py backend/app/main.py backend/app/routers/agent.py backend/app/services/agent_tools.py backend/app/schemas/agent.py backend/tests/test_partner_api.py backend/tests/test_agent_api.py
  git commit -m "feat(api): expose partner ingestion over REST" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
  ```

### Task 12: MCP tools and real installed-SDK client verification

**Files:**
- Modify: `backend/app/routers/mcp.py`
- Create: `backend/tests/test_partner_mcp.py`

**Interfaces:**
- Produces MCP tools `create_partner_chart`, `add_partner_question`, and `delete_partner_chart` over existing Streamable HTTP `/mcp` and `_run_tool` error handling.
- Tool parameters mirror schemas: chart create has `client_submission_key`, `birth_details`, optional `questions`, `consent`; question create has `chart_ref`, `client_submission_key`, `question`; delete has `chart_ref`. Shared service calls receive the authenticated `AgentContext`, never a payload owner.
- Successful delete tool result is `{chart_ref, deleted: true}`; mutation results otherwise match REST data.

- [ ] **Step 1: Write failing raw JSON-RPC and transport tests**
  Assert tool schemas enforce required typed fields/constraints/extra-field rejection; absent scope is structured `forbidden`; create/replay/question/delete call exactly the shared services; errors carry stable codes without markers; existing list/get tools preserve personal behavior and quarantine. Include one real installed-SDK Streamable HTTP client flow using the existing test-server/OAuth-token helpers, not only direct Python function calls.
- [ ] **Step 2: Run tests to verify failure**
  Run `python -m pytest tests/test_partner_mcp.py -q`. Expected: FAIL because tools are not registered.
- [ ] **Step 3: Implement the three thin tools**
  Reuse the typed Task 6 inputs, existing request-local agent/db plumbing, `_require_scope`, rate limiting, and `_run_tool`; do not parse a second JSON-RPC envelope or add another MCP server. Update server/tool instructions to separate paid personal read/chat tools from free partner ingestion and explicitly prohibit treating RECEIVED as an answer.
- [ ] **Step 4: Run MCP and cross-surface regressions**
  Run `python -m pytest tests/test_partner_mcp.py tests/test_agent_mcp.py tests/test_partner_api.py -q`. Expected: PASS, including the actual SDK client flow and `tools/list` compatibility for existing clients.
- [ ] **Step 5: Commit Task 12**
  ```bash
  git add backend/app/routers/mcp.py backend/tests/test_partner_mcp.py
  git commit -m "feat(mcp): add partner chart and question tools" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
  ```

### Task 13: Contract documentation, full verification, and honest task closeout

**Files:**
- Create: `docs/partner-api.md`
- Modify: `backend/.env.example`
- Modify: `docs/tasks.md`
- Create: `backend/tests/test_partner_privacy_regression.py`
- Document: `docs/superpowers/specs/2026-12-29-partner-mcp-rest-birth-ingestion-design.md`
- Track: `docs/superpowers/plans/2026-12-29-partner-mcp-rest-birth-ingestion.md`

**Interfaces:**
- Documents the exact approved request/response/reference/idempotency/error/scope/retention contracts and generic OAuth+PKCE onboarding. No answer/PDF/delivery behavior is promised.
- Produces executable evidence for backend/frontend tests, typechecks, migrations, real MCP client, and safe logs. TASK-077/078 checkboxes are marked only for behavior actually verified.

- [ ] **Step 1: Write the final cross-surface privacy tests**
  Send unique sensitive markers through REST and MCP invalid inputs, no-result, provider timeout, unexpected compute failure, success replay, cross-owner access, and delete. Assert marker absence from `caplog`, error bodies/tool errors and audit-safe metadata; also assert submission replay JSON and usage keys contain no raw payload. Include ordinary legacy chart/geocoding failures touched by Task 8.
- [ ] **Step 2: Run privacy tests and fix only proven failures**
  Run `python -m pytest tests/test_partner_privacy_regression.py tests/test_partner_mcp.py tests/test_partner_api.py -q`. Expected: PASS if Tasks 6–12 are complete; if any marker leaks, return to the owning task, add its minimal fix, and rerun before proceeding.
- [ ] **Step 3: Document the client contract and environment**
  In `docs/partner-api.md`, include exact curl flow for OAuth discovery/register/authorize/token and all REST methods, an MCP tool example, 65,536-byte and field limits, permanent-vs-retryable same-key behavior, 10-minute lease recovery, statuses, deletion's removal of idempotency history, and explicit non-goals. Document `PARTNER_IDEMPOTENCY_HMAC_SECRET` generation/configuration in `backend/.env.example` without a real secret.
- [ ] **Step 4: Run all required verification**
  Run `python -m pytest -q`; `npm test -- --runInBand`; `npx tsc --noEmit`; `npx prisma validate`; and against a fresh disposable DB `npx prisma migrate deploy` followed by `TEST_PARTNER_DATABASE_URL=... python -m pytest -q`. Perform a local browser admin provision → integration sign-in → scoped OAuth consent flow, verify reset/disable/grant revoke, and record commands/results in `docs/tasks.md`. No live provider/commercial partner/production claim is allowed; leave unavailable manual checks explicitly open instead of checking them.
- [ ] **Step 5: Run focused quality checks and independent review**
  Run the repository `pre-check` skill on this branch's changes and address only relevant violations. Request independent adversarial review of the complete diff against the approved spec, especially schema invariants, direct-backend ownership, token invalidation, same-key state transitions, late-worker fencing, and privacy. Fix verified findings with regression tests and rerun affected suites.
- [ ] **Step 6: Update task ledger and commit the closeout**
  Move TASK-077/078 to Completed only if every required criterion and manual check has evidence; otherwise leave precise open items and do not claim completion. Stage only the named docs/test files plus any reviewed fix files, then:
  ```bash
  git add docs/partner-api.md backend/.env.example backend/tests/test_partner_privacy_regression.py docs/tasks.md docs/superpowers/specs/2026-12-29-partner-mcp-rest-birth-ingestion-design.md docs/superpowers/plans/2026-12-29-partner-mcp-rest-birth-ingestion.md
  git commit -m "docs(partners): verify generic MCP and REST ingestion" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
  ```
