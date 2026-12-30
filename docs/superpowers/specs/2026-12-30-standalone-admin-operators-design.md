# Standalone Admin Operator Accounts Design

**Date:** 2026-12-30
**Status:** Approved by Prateek after builder review

## Intent

Add a second class of administrative identity: a managed operator account that an existing authorized administrator can provision, reset, disable, and re-enable. It signs in to the admin panel with a **dedicated username/password endpoint that does not require Google**.

This allows more administrators over time without depending on a person having a Google account. Existing Google user sign-in, the integrations/MCP agent flow, and the current Google-plus-shared-admin-UI-password bootstrap remain supported.

A person authenticating as a managed operator does not become a Google user, an integration account, or an owner of another person's charts. They receive only the privileges that the existing admin session/guard model grants to an ADMIN-role admin operator.

## Goals

- Provisioning creates a unique managed operator identity with a generated one-time password. An authorized existing admin performs this action through the admin UI.
- `/admin/login` authenticates eligible operator credentials without a Google cookie or Google redirect.
- The existing admin UI can also provision additional operators later, reset passwords, and disable/re-enable operators.
- Every protected admin request resolves the actor from a signed session and current database state, not a caller-supplied ID/role.
- Password reset and disable invalidate existing operator sessions promptly. Re-enable requires a fresh login; it does not resurrect an old authenticated session.
- Existing Google authentication for ordinary users and integration accounts is unchanged. The current Google-plus-shared-admin-UI-password bootstrap remains available for the initial/existing administrator.
- Passwords never appear in stored plaintext, ordinary logs, admin list/detail responses after the one issuance or reset, or durable replay/audit payloads.
- Provisioning/disabled/re-enabled states, failures, credential rotation, and concurrent administrative errors have explicit, tested behavior.
- The work is committed, pushed, and deployed only after reviewed implementation, automated verification, and explicit acceptance checks.

## Non-goals

- Replacing Auth.js, ordinary Google sign-in, or the MCP OAuth/agent-token flow.
- Anonymous operator registration or self-service promotion to admin.
- Arbitrary caller-selected roles, impersonation, an admin identity API, or a global shared operator namespace for charts/integrations.
- Promoting an existing Google user through another person's password. Elevation is via the audited operator-management UI only.
- Removing existing legacy Google/admin bootstrap support in this change.
- Extra-secret-class roles, public API keys, client-credential MCP grants, or Enterprise OAuth-client provisioning. New managed operator accounts do not implicitly receive integration resources or MCP write grants.
- Account deletion in this change. Disable preserves identity and audit history; deletion requires a separate consent and retention decision.
- User-facing password policies beyond cryptographically generated one-time credentials, or a separate email/password delivery provider. This version does not email secrets.

## Anti-goals / failure conditions

- Any `/admin/login` attempt without a valid current operator DB record creates usable admin identity or successful fallback to an in-memory account.
- A personal user can request admin by supplying a role or user ID in a request body/header, or by logging in as an integration account.
- A hidden legacy path accidentally bypasses current operator disable state, actor role, or credentials version.
- An old password remains valid after reset, or a disabled operator's signed cookie remains valid while disabled or after re-enable.
- A body supplied during provisioning overrides the authenticated actor, grants a secret role to an integration/ordinary account, or disables the currently authenticated actor itself.
- Provisioning or reset returns a previously generated password on later GET/list calls.
- A database error silently turns into a successful in-memory login/provisioning result.

## Approaches

### A. Managed operator identity using the existing User model — selected by Prateek

Provision rows in the existing `users` table with a distinct `accountKind`, explicit ADMIN role, dedicated credential metadata, credentials-version state, and safe audit records. Add an operator-specific signed admin-UI session path and a protected operator-management UI.

**Advantages:** clear ownership, consistent lifecycle, no new account service, and existing admin infrastructure can be wrapped rather than bypassed. Password hashing, strong identifiers, safe practice from integration accounts, and current throttling can be reused carefully through parameterized services.

**Costs:** schema migration and careful compatibility work are required because existing `admin-ui-session`-only cookies use Google separately and some backend guards currently depend only on a role claim.

### B. Assign ADMIN to existing Google users

An existing admin promotes current ordinary users who sign in with Google; optionally add a separate login alias later.

**Trade-off:** this is suitable for a future Google-invitation flow, but does not meet the requested direct, no-Google operator onboarding. It is not included in this project.

### C. One shared admin username/password outside the database

Replace the shared secret with a new dedicated password for each environment instead of user-managed rows.

**Rejected:** it does not support multiple users, revocation/reset per person, or auditable administrative actions. It violates the intent to assign more admins without necessarily giving them a separate Google identity.

## Identity and authorization model

### Managed operator row

Add these nullable fields to the existing Prisma `User` model; existing rows remain unchanged:

- `operatorLogin`: normalized unique username, 3–64 lowercase ASCII login characters. Trim and lowercase before storage and lookup. A database constraint requires lowercase/trimmed canonical form; a unique index enforces concurrent uniqueness.
- `operatorPasswordHash`: a bcrypt cost-12 password hash. No plaintext password is stored.
- `operatorCredentialsVersion`: integer, default 0, used for password-reset and disable invalidation. Never supplied by the client.
- `operatorDisabledAt`: optional `TIMESTAMPTZ(3)` timestamp for disabled state.

Set `accountKind` to the new enum value **`ADMIN_OPERATOR`**, and `role=ADMIN`. Ordinary users stay PERSONAL and integrations stay INTEGRATION. The new `accountKind` label is for managed administrative identities only; it is not a generic chart or integration category.

An operator's stable database `User.id` is its resource/actor reference. It is not a credential and is not replacable by username, password reset, or UI-issued claims. The provisioning API must never use a caller-supplied owner or actor.

To satisfy the existing required `User.email` shape without adding email delivery, generate a unique reserved address under **`@operators.invalid`**. It is not an invitation, contact address, or identity that can be used with Google. `name` is optional display text, trimmed and limited to 1–120 characters if present. No personal email or arbitrary metadata is accepted.

`Subscription`/payment history is not fabricated. Existing admin-role rules may grant the configured administrative capability; this does not create a paid tier/revenue or Premium integration record for a generic user. In particular the new operator type never becomes a personal/integration shared chart owner merely because it is an admin account.

### Provisioning and reset

- Only an actor accepted by the new operator-session authorization helper may call these APIs. The established legacy Google plus shared-admin-UI-password path is allowed to bootstrap the first managed accounts, using the existing admin actor for attribution.
- The configured legacy admin username is reserved after trim/case normalization. Provisioning rejects that login with a safe conflict response rather than creating an operator that can never authenticate. This check covers case-folded and whitespace variants. A later configuration change may not reuse an active legacy-reserved login for a managed operator identity; the legacy ambiguity fails closed, and there is no fallback from a managed password to the legacy Google bootstrap.
- Creation returns `{ id, login, temporaryPassword }` exactly once. Reset returns `{ temporaryPassword }` exactly once.
- Passwords are generated with at least 256 bits of CSPRNG randomness in base64url and hashed using existing bcrypt infrastructure. The API never accepts a password to store directly and never returns password hashes or plaintext on list/detail requests.
- Reset preserves ID/login/history, changes hash, and increments `operatorCredentialsVersion`. The post-bcrypt/current-version recheck pattern used by integration credentials prevents an old successful password verification adopting a reset account's new version.
- Disabling sets `operatorDisabledAt` and increments the credentials version in one transaction with the safe audit event. Re-enable clears the timestamp and therefore requires fresh authentication. Any previous version's session stays invalid.
- Disabling the current actor is rejected, even if a body explicitly names that actor. Another valid operator may disable them later. This prevents an accidental immediate lockout without a second administrator.
- Deletion is not exposed. Disable preserves the stable account and retention/audit facts.

The list/manager response exposes only ID, normalized login, kind, status, created/updated timestamps, and safe change/audit metadata. It exposes no password/hash, provider secret, ADMIN-role override body field, or recoverable credential.

## `/admin/login`: independent operator login

Keep `/admin/login` public at the HTTP routing level but change the login pipeline to use the real current identity provider—not a mandatory Google session:

1. Validate a bounded `{ username, password }` JSON body, allow-listing exactly those fields. Unknown fields are rejected.
2. Read the normalized login and real current operator data through a **real Prisma-backed database client**. No fallback to the existing in-memory mock store is permitted in operator authentication/provisioning.
3. Perform dummy bcrypt comparison when the row does not exist, is the wrong kind, is disabled, or lacks a usable hash, so failures stay generic and timing-consistent.
4. Apply the shared, database-backed throttling before accepting success. Unknown/non-eligible identities use the bounded UNKNOWN bucket; real operator identities have separate per-login buckets. A valid operator must not be locked out by unrelated integration/UNKNOWN rate-limit state.
5. Return one fixed generic failure for invalid credentials. Unlocking, throttling, disabled state, actor lookup, and DB errors are not differentiated to the caller except a bounded retry error for rate limits and a generic unavailable error for provider/database failures.
6. Check current version/state again after bcrypt. Only now issue the dedicated signed operator cookie. There is no requirement for a Google app session.

### Legacy bootstrap compatibility

Keep the legacy flow available behind the same existing API contract:
- Current Google ADMIN-role users may still present the environment-backed legacy admin-UI credentials.
- If the submitted username is not the exact legacy username configured for the deployment, the managed operator path is authoritative. There is no fallback from a wrong managed operator password to a different identity.
- The reserved legacy path remains separate in code, not a permissive retry of another login method when managed authentication explicitly fails.
- Existing `/signin` for normal Google users and `/signin` for partner integration accounts are not changed.

### Cookie format and database revalidation

Extend the existing signed admin-UI session rather than creating a second unauthenticated admin app:

- Managed cookies include the operator's stable user ID, a distinct managed-operator type marker, and credentials version, all signed using the existing dedicated admin-UI session secret.
- Preserve the current HttpOnly, secure, appropriate SameSite, host-only, path-limited cookie boundary and its **30-minute expiry**. No localStorage, URL token, or operator password in a cookie is allowed.
- Legacy cookies without the new claim type remain compatible only with the established Google ADMIN-role + shared admin-UI-secret bootstrap behavior.
- `getOperatorPrincipal()` verifies signature/type/expiry, queries current DB state by stable actor ID, requires `accountKind=ADMIN_OPERATOR`, `role=ADMIN`, non-disabled status, matching credentials version, and known actor integrity. Any mismatch removes usable admin identity. Merely adding a valid scope is not enough to authenticate a managed operator.

Admin page layouts and all `/api/admin/*` guards resolve this principal before protected work. They must not accept a signed admin cookie alone as proof of current database-enabled operator privileges.

## Admin APIs and administrator management UI

Keep the existing `/admin/integrations` page and MCP semantics separate. Add **`/admin/operators`**, linked in the existing guarded operator/admin navigation.

### Routes

- `POST /api/admin/login`: direct managed login plus the existing legacy bootstrap, with identical generic public failures and body-size guard.
- `GET /api/admin/operators`: list safe configured operator metadata only.
- `POST /api/admin/operators`: create an operator, requiring authenticated current operator actor, valid normalized login/display name, same-origin check, and bounded request body.
- `POST /api/admin/operators/{id}/actions`: accepts exactly discriminated `{ action: "reset_password" }` or `{ action: "set_disabled", disabled: boolean }`. Reset/disabling are only allowed on an ADMIN_OPERATOR target.

No caller-supplied role, account kind, actor ID, password hash, credentials version, owner override, or grant scopes are accepted by the provisioning/actions APIs. Caller-provided target IDs are resolved against that kind, and creation always comes from the current authenticated actor.

Use consistent safe statuses: 401 for missing/invalid credentials, 403 for valid identity lacking permission, 404 for absent target, 409 for duplicate login or self-disable, 422 for invalid body/limits, and a stable 5xx coding for provider/database unavailability without credentials or stack traces.

### UI behavior

The normal operators list includes login, enabled/disabled status, and safe time metadata. It offers:

- **Provision operator** with visible login/display-name labels, pending/error states, and no browser-side password generation/storage.
- **Reset password** with a destructive action explanation and success state that shows the newly issued credential once. No later list detail reveals it and it cannot be copied accidentally twice by double clicking.
- **Disable** / **Re-enable** with clear operator labels, per-row idempotent pending handling, preservation of state on failure, and a meaningful warning that disabling removes active admin access. Self-disable is blocked in UI and server code.
- Existing keyboard focus behavior: meaningful first-input focus on open, restoration on cancel, stable focus after reset/disable, focus-safe in-place disclosure, and management when the last operator row changes state.

The management screen should also prove two independent operators can be provisioned and sign in. It must not have an unguarded self-upgrade action, global integration edit, or delete shortcut. An audit viewer for this iteration exposes only safe action metadata, not credentials or raw request/operator details.

## Shared credential throttling and hashing

The existing `integration_login_throttles` implementation already provides atomic upserts, hashed identities, bounded UNKNOWN/network buckets, persisted lock expiry, and safe pruning. Refactor its common arithmetic into a parameterized shared credential-throttle helper:

- Preserve the existing hashed-key namespace and behavior for integration login **byte-for-byte**.
- Add a distinct admin-operator namespace, e.g. `admin-login:v1:...`, so operators and integrations cannot accidentally evict, lock out, or erase each other's throttling records.
- Preserve atomic concurrent failure accounting, active lock duration/expiry, successful success/reset clearing, dummy-bcrypt behavior, and deletion only when both `expiresAt <= now` AND (`lockedUntil IS NULL OR lockedUntil <= now`).
- Never generate a fresh durable key per unknown username. Unknown, disabled, malformed, personal, or non-eligible attempts use the bounded UNKNOWN bucket.
- Proxy headers are ignored unless the appropriate deployment trust policy explicitly trusts an append-style trusted proxy. No body-selected IP/network override. Generate network keys from server-derived metadata only, never by echoing raw headers into storage or logs.
- Shared hashing uses the configured secret and cannot be silenced by an in-memory DB fallback or shared instance-local map. A shared failed-login counter must work across instances.

This is an implementation refinement to avoid independently reimplementing and weakening the recently reviewed integration-throttle behavior. The operator implementation introduces no separate API key or reusable Secret for throttling/cookies/agency.

## Audit and data retention

Add an `operator_audit_events` table in a migration numbered **`0025_admin_operators`** (following `0024_partner_hardening`):

- cuid/string primary ID
- `actorUserId`: the authenticated administrative actor, not a request-body actor
- `targetOperatorId`: the target managed operator identity
- action: provisioned, reset, disabled, enabled
- outcome: successful outcomes in this iteration; failures remain safe transport errors, not invented successes
- `createdAt`: UTC `Timestamptz(3)`

Index the target/time fields needed for a compact safe audit list. No request body, raw login text, credential hash, temporary password, IP/header values, or provider response is stored in this table. Password reset and disable/enable changes audit in the same database transaction as their identity update. Actor/target identity and time are stable even after later login-name display edits.

The SQLAlchemy mirror follows the repository pattern for Prisma-owned tables; `users` remains unmapped in the Python ORM if a raw read is needed. All operator/account changes use UTC precision-3 timestamps. Migration review must prove nullable additive changes preserve existing personal/integration rows and do not infer an operator for every existing user.

Operator IDs and safe action/time audit records are retained through reset/disable/re-enable. There is no global secret namespace, no physical deletion, no claim that a revoked action deletes all prior history. Audit queries/services restrict authorization to an already-authorized operator; no visitor public audit feed.

## Backend and proxy privilege boundary

Current ordinary admin bootstrap uses Auth.js role plus admin-UI session; backend user-token verification alone uses a `role` claim. Preserve those established legacy roles, but ensure the new managed path cannot bypass them:

- The web admin guard creates a backend token only after the operator principal above succeeds. It supplies a stable actor ID and, only for the managed type, claim metadata needed to validate operator kind/credentials version at the FastAPI boundary.
- FastAPI gets no browser cookie and never decodes an Auth.js JWE directly. The frontend proxy continues to mint bounded server tokens with its existing signing-secret separation.
- For a token marked as an ADMIN_OPERATOR token, FastAPI performs an extra bound-parameter live DB check of type, ADMIN role, disabled state and credentials version. Invalid/mismatched/missing operator rows are rejected. Do not infer enablement from a signed claim alone.
- Existing personal/admin and agent/integration token semantics remain unchanged where allowed. Their claims do not make a managed operator token out of thin air. A managed operator credential alone does not create an integration, OAuth agent grant, or partner chart ownership.
- Existing Prisma/SQLAlchemy/share limitations and raw-query privacy requirements still apply. Do not add arbitrary SQL or direct plaintext login contexts to telemetry.

## Failure and concurrency matrix

- Valid operator, first login → issued 30-minute operator cookie; access allowed.
- Unknown/personal/integration/disabled username → same generic invalid-credential facade, dummy hash recorded into bounded throttling, no cookie.
- Excessive failures → persisted lock with bounded retry guidance; failure facade still generic; successful expiry unlocks according to actual times.
- Successful login → only relevant named login/network counter clears, preserving other operators' records and retaining generic UNKNOWN accounting.
- Failed credential hash/reset comparison failover race → second current-row read fails closed, no issuance.
- Reset during active session → original password cannot login; current cookie invalid on next protected request; new password must be used.
- Disable/re-enable → cookie rejected while disabled; old cookie cannot revive after re-enable; fresh login is required.
- Concurrent provision same username → one wins via the DB unique constraint; the other gets a safe conflict error and no password/credential refund/double account.
- Other operator disables actor → target cannot continue after commit; actor other than target retains its own privileges, unless that other actor is also disabled.
- Legacy Google+shared-secret bootstrap → preserves its working behavior, while an invalid current Google actor cannot bootstrap new admins or be treated as a managed operator.
- Database failure → fail closed with safe auth-unavailable result, explicit error metric/log context, and **no mock-data successful identity**.

## Testing and evidence

The implementation is test-first. In particular, add real behavior for:

- Canonical login validation, uniqueness, request shape/limits, one-time generated secret, and no subsequent plaintext/hashes returned.
- Provisioning another operator, reset, disable/re-enable, self-disable prevention, no ordinary/integration account mutation, and safe audit action/actor/timestamp fields.
- Cookie type discrimination, expiry/signature revocation, live credential-version and role checks after reset/disable, and no resurrection on re-enable.
- Direct browser sign-in to `/admin/login` **without** Google cookies, along with the legacy bootstrap fallback.
- Cross-instance database throttling, independent namespace isolation, concurrent unique provisioning, trusted-parameter/body spoofing boundaries, and random-unknown storage cardinality.
- Real Postgres migration, timestamp/constraint/cascade/index metadata, and two independent connection races for throttling/provisioning.
- Service and direct-backend tests for privilege revocation reset/disable/version mismatch, IDs, and response consistency.
- Failure-during-DB/read/transaction cases explicitly ensuring there is no silent mock fallback success.
- Full existing frontend/backend suites and focused auth/integration suites.

Validation uses real test databases, not real birth data, real admin sessions, or external partner delivery. Generated one-time test secrets never appear in assertions, test log output, docs, or committed fixture files.

## Verification-only operator off boarding

Approved by Prateek: any synthetic operator accounts created specifically to verify this feature must be **disabled after verification, with their one-time generated passwords discarded and safe audit history retained**. Accounts created for genuine administration are not automatically disabled and must not be repurposed as disposable test identities.

- The current authorized administrator performing the verification owns the test provisioning action and test cleanup; the synthetic operator does not become an unattended owner of future test runs.
- Temporary passwords remain only in the memory of the verification flow long enough to exercise signup, reset, disable, and re-enable behavior. They are not written to logs, docs, durable test fixtures, browser storage, or returned to callers on later reads.
- Successful end-of-test disable is verified by UI/state and by rejecting a subsequent login from that synthetic operator. Disable also increments the credential version, so a previous signed cookie cannot be revived.
- Before the test ends, the final browser check shows the synthetic operators disabled, alongside enabled genuine administrative identities without modifying those real accounts.
- A later verification run is a deliberate administrator action. It can create a new test login or explicitly re-enable/reset one previously used test identity during a short-lived verification window, then disable it again. Re-enable is never silently assumed to be continuing authorization for the future.
- No physical delete is implied by this off boarding decision. If permanent deletion of retained test identity/audit rows becomes necessary later, that requires a separate explicit retention and deletion decision.

## Delivery and verification boundary

- Work only on an isolated feature branch from current `main`; the current production MCP flow is not to be rewritten as part of this change.
- Add the reviewed `0025_admin_operators` migration locally against a disposable PostgreSQL database, before any production migration.
- Before committing/pushing, run repository pre-checks, full suites, type checks, schema validation, and focused adversarial review covering token/cookie/session, rate-lock, storage cardinality, admin UI flows, and ordinary-user backward compatibility.
- Only after user-requested commit/push/deploy is production migration/deployment triggered through the normal existing production build pipeline used by the frontend. No ad-hoc production `railway run` migration or raw SQL is part of this plan. If that path is inadequate, request explicit production-step approval rather than substituting a different production command.
- After deployment, verify app health and real browser operator-management/status transitions on the production host with synthetic operator accounts. Actual global data/resources not owned by those created operators are not used or changed.
- The unrelated real-browser MCP credential-lifecycle check (TASK-077) stays paused until standalone operator work is shipped and verified; it must not be marked completed by this work.

## Builder decisions left open

Following established code conventions, the implementer may select exact module/function composition and naming for `getOperatorPrincipal`, real-Prisma client construction, shared throttle namespace naming, table component decomposition, helper tests, deterministic fakes, and small refactors needed to share old throttling behavior. These choices must not weaken the principal/identity type boundary, database-required checks, secret one-time disclosure, or legacy compatibility decisions above.

No new external identity provider, new third-party auth dependency, real public signup, or arbitrary username-selected role is to be introduced.
