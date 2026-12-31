# Standalone admin operators

## Initial environment administrator (TASK-083)

For an initial administrator who does not use Google, configure the admin interface through trusted server environment variables. Use the **Production** environment section of the project's secure Vercel settings; do not put real values in source files, documentation, chat, tickets, or tools used to run commands.

| Variable | Requirement |
| --- | --- |
| `ADMIN_OPERATOR_LOGIN` | Required when enabling this administrator. Trimmed/lowercased, 3–64 accepted lowercase characters, distinct from the legacy `ADMIN_UI_USERNAME` and every other managed-operator login. |
| `ADMIN_OPERATOR_PASSWORD` | Required with the login. Exactly 16–72 UTF-8 bytes, never trimmed. Use a high-entropy unique password. Only its bcrypt cost-12 hash is stored. |
| `ADMIN_OPERATOR_CREDENTIALS_VERSION` | Optional positive integer through 2,147,483,647; defaults to `1`. Increase it for every password rotation. |

`frontend/.env.example` contains only blank documentation placeholders, not deployable credentials. Enter the real production password again directly in `/admin/login` during browser verification; never give it to the automation.

The normal frontend build runs migrations and then synchronizes one internal `ADMIN_OPERATOR` row from these variables before the Next.js build. A successful first synchronization creates a short, non-secret ready message and `operator.environment_initialized` audit event. Repeating the same synchronization is idempotent. Transactional identity/audit writes, a PostgreSQL advisory lock, and same-revision hash/version checks prevent duplicate initialization or conflicting updates. The dedicated CLI exits after disconnecting its database client.

The row belongs only to the fixed internal alias `environment-admin@operators.invalid`. This is not an inbox, Google identity, public customer account, or a separately provisioned operator. It receives no customer/dashboard session, chart ownership, subscription/payment record, OAuth/MCP scope, or agent grant. An incompatible existing login or alias fails the synchronization without promoting, renaming, deleting, or recredentialing another account.

Root cookies use the distinct `ENVIRONMENT_ADMIN` marker. Every protected request also validates the current root row, login, both disabled timestamps, source credential version, and the configured password against the stored hash. The marker alone is never sufficient. Frontend-to-backend calls use a five-minute `ADMIN_OPERATOR` token with the current credential version, not the legacy Google token fallback. Ordinary managed operator and legacy Google behavior otherwise remains unchanged.

### Password rotation and root lifecycle

1. Choose the new password privately and enter it only in secure Vercel production settings.
2. Increase `ADMIN_OPERATOR_CREDENTIALS_VERSION` from its previous value, for example from `1` to `2`. **Changing the password without increasing the version is rejected** and must not be used to rotate a deployment.
3. Deploy through the normal reviewed frontend path. A successful higher-version update changes hash/version and writes `operator.credentials_synchronized` in one transaction while retaining the same root identity and history.
4. Sign in again with the new password. Old root cookies and backend tokens from the previous credential version are invalid.

An older source version or a same-version password mismatch fails closed; it must not roll the root back to stale credentials. Recovery from a lost or invalid environment configuration therefore uses corrected configuration and a higher version through the normal deployment, not direct SQL or an ad-hoc production command.

The root appears in the operator list with an optional safe `environmentManaged: true` field and the text **Managed by environment**. Reset, disable, and re-enable through management APIs return `409 environment_managed`, even if the controls are bypassed. Root changes use the environment/version workflow above, not a temporary-password reset. Other operators retain their ordinary reset/disable/re-enable behavior and preserved audit history. No operator deletion is added.

## Purpose and current evidence

`ADMIN_OPERATOR` accounts let multiple administrators use their own usernames and passwords at `/admin/login`, without first signing in with Google. They use the existing `User` model and `ADMIN` role but have a distinct account kind and credential lifecycle. The protected `/admin/operators` screen provisions and manages those accounts.

The existing Google `ADMIN` session plus the shared admin-UI credential remains available as the **legacy bootstrap**. It allows the existing owner to provision the first managed operators and continue using the admin panel. This is not a migration of ordinary Google users to password accounts, and the shared operator does not become a new global account.

Local implementation and automated tests cover the schema, credential lifecycle, live session/backend checks, throttling, management routes, and management UI. Independent final review, deployment, migration-build evidence, and real-browser production checks must be recorded in TASK-082 before claiming production completion. TASK-077's standalone integration/MCP lifecycle is recorded separately below; its generic production browser verification does not close TASK-082's retained legacy-Google/customer checks.

## Identity and credential rules

- Canonical logins contain 3–64 characters: a lowercase letter or digit followed by lowercase letters, digits, `.`, `_`, or `-`. Input is trimmed and lowercased before login, uniqueness checks, and persistence.
- An existing authorized administrator must provision an operator. Caller-supplied actor IDs, roles, account kinds, credential versions, scopes, and passwords cannot select privilege or change how provisioning works.
- The configured legacy admin-UI username is reserved, case-insensitively after trimming. A managed operator cannot reuse it. Do not change that legacy username to a login already used by a managed operator; protected managed sessions reject that ambiguity rather than silently switching identity.
- Every generated temporary password comes from 32 random bytes encoded as base64url and is stored only as a bcrypt cost-12 hash. It is returned once, after creation or reset.
- Operator creation has no caller-entered password. Copy or type the one-time credential in the disclosure dialog, then close it. Refreshing or closing the dialog discards the in-memory disclosure. List, audit, and later detail reads cannot recover it.
- Automatic list reconciliation after create/reset is deferred until the credential dialog is deliberately closed. A revoked actor or invalidated self-reset cookie cannot navigate away and destroy the only visible copy. A self-reset logout happens after the disclosure is discarded.
- The operator receives only an internal unique `@operators.invalid` alias required by the existing user model. Operators do not receive payment/subscription history, personal charts, integration/OAuth grants, or other users' data.
- The real Prisma/PostgreSQL provider is required for managed authentication and provisioning. The resilient in-memory development client is not a valid credential provider; provider failure returns a safe unavailable result rather than manufacturing an identity.

## Authentication and live authorization

Managed login still uses `POST /api/admin/login` with exactly `username` and `password`, but it does not require an Auth.js/Google session. Non-legacy usernames go directly to the managed credential provider. A legacy-name attempt retains the original Google/session and shared-credential behavior.

Successful managed login creates a thirty-minute HS256 admin-UI cookie. It is HttpOnly, SameSite=Lax, path `/`, and secure in production. Its claims identify the managed operator and the credential version used at login; the cookie is not forwarded to FastAPI. Browser logout clears this cookie and does not destroy the ordinary Google session.

Protected pages and operator-management APIs recheck the current account kind, `ADMIN` role, shared-account and operator-specific disabled timestamps, login/credential presence, and credential version. Frontend-to-backend tokens remain five-minute HS256 tokens. Managed tokens additionally carry `account_kind` and `credentials_version`; the shared FastAPI administrator dependency then rechecks current database state. Signed claims alone therefore do not let a disabled or reset managed operator continue privileged work.

Legacy ADMIN tokens and accounts retain their prior token shape and authorization behavior. An ordinary or non-admin identity does not become an operator by presenting an admin-looking cookie or request field.

Login throttling shares the durable PostgreSQL credential-limiting implementation with integration login, under the separate `admin-login:v1` namespace. Eligible managed logins have named, hashed counters. Unknown, malformed, personal, integration, disabled, and ineligible credentials use a bounded UNKNOWN bucket and a dummy bcrypt comparison. Lock expiry, reset clearing, and pruning are namespace-scoped; live locks are not pruned merely because their accounting window expired. Re-enable does not lift an existing login lock: wait for it to expire or use an authorized reset rather than weakening brute-force protection.

## Management routes and safe responses

All management routes require a currently authorized administrator and apply the same-origin protection used by the other admin operations. JSON bodies are limited to 4,096 bytes and allow exactly the documented keys. Invalid bodies return `400`; over-limit bodies return `413`; unknown fields and invalid action values return `422`. Responses are `no-store`.

| Operation | Contract |
| --- | --- |
| List | `GET /api/admin/operators` → `{operators, currentActorId}`. Only managed operators are returned. Each row contains the safe ID, login, display name, account kind, status, and timestamps. |
| Provision | `POST /api/admin/operators` with `{login}` or `{login, displayName}` → creation metadata and `temporaryPassword` once. |
| Reset | `POST /api/admin/operators/{id}/actions` with exactly `{action: "reset_password"}` → `temporaryPassword` once. |
| Disable/enable | `POST /api/admin/operators/{id}/actions` with exactly `{action: "set_disabled", disabled: boolean}` → the new disabled state. |
| Audit | `GET /api/admin/operators/{id}/audit` → a bounded event list containing stable actor/target IDs, action, outcome, and UTC timestamps. |

Server reads are bounded to the oldest 100 managed operators in this iteration (`READ_LIMIT = 100`, ascending creation time), with the table paginated within that result. Supporting more than 100 entries without hiding later records requires a follow-up server-side cursor/pagination change; it is not claimed by this bounded first implementation.

A missing or invalid managed session produces `401` for APIs and redirects protected pages to `/admin/login`. A valid but insufficient identity produces `403` for APIs and redirects protected pages to `/dashboard`. An absent target returns `404`; reserved-name conflicts and self-disable return `409`. Provider failures use a safe `503`, not a fabricated success or an exception containing provider details.

The route path is `frontend/app/admin/(panel)/operators/page.tsx`: the `(panel)` group does not appear in the URL, but it does place `/admin/operators` under the server-side protected admin layout. Be careful not to add an unguarded management page outside that group.

## Reset, disable, re-enable, and audit

- **Reset** replaces the password hash and increments the credential version. Old passwords and existing sessions for that operator no longer authorize. If the current operator resets their own password, keep the new password, then sign in again.
- **Disable** sets the disabled timestamp and increments the credential version, invalidating existing sessions and blocking future login. An operator cannot disable their own current account; this is both hidden in the UI and enforced by the service/API.
- **Re-enable** clears the disabled timestamp without restoring prior sessions. The operator may sign in with the current password, or reset it first if required. An old session does not become valid again.
- **Audit** is preserved through disable/enable/reset. Provisioning and every lifecycle mutation record their outcome in the same transaction as the state change. It does not include passwords, password hashes, raw login requests, IP addresses, cookies, or request bodies.
- **No deletion** is provided in this iteration. Disabling preserves the operator identity and audit history; it must not be used to repurpose an account or remove unrelated user/integration history.

`admin.operator.management` is emitted for provisioning, reset, disable, and enable with bounded `action` and `outcome` tags. It contains no operator IDs, usernames, credentials, cookies, or request bodies. Metrics are optional and cannot authorize, deny, or change a credential operation.

## Normal deployment

The frontend Vercel build runs `npm run build`, which invokes `scripts/migrate-deploy.js` before the Next.js build. In a production environment with the configured database connection, this runs the normal Prisma deployment path and applies `0025_admin_operators`. That migration adds managed-operator fields and the `operator_audit_events` table without converting existing personal or integration accounts.

After a successful/missing-database migration step, the wrapper invokes `scripts/environment-admin-bootstrap.ts`; only after that exits successfully does the chained Next.js build run. With the environment administrator configured, its provider or configuration failure is fatal and produces no credential echo. When it is not configured, initialization does nothing and the existing managed/Google behavior stays unchanged. Configure production environment credentials **before** the reviewed production deployment; do not expect a default account to be created.

For diagnostic purposes, invalid configuration may produce only the bounded codes `configuration_incomplete`, `login_invalid`, `login_reserved`, `password_length`, or `credentials_version_invalid`. Root-state/bootstrap failures may produce `identity_conflict`, `identity_disabled`, `login_collision`, `stale_revision`, `credentials_mismatch`, or `bootstrap_unavailable`. These are safe category labels, not environment values. Unknown provider, migration, advisory-lock, transaction, or audit errors retain the generic bootstrap-unavailable message. No raw provider error, database URL, configured login/password, password hash, cookie, token, request body, or secret value is logged. A primary bootstrap failure retains its bounded reason even if disconnect also fails; a disconnect failure after successful initialization still fails the build.

Check the actual frontend build log for successful deployment of `0025_admin_operators` and a successful bounded `[admin-env]` ready/skip message; do not infer migration or bootstrap health solely from a green application page. The Railway backend uses its normal Dockerfile build/start configuration, with `/health` configured as the health check. Check that the deployed frontend SHA, backend SHA, and `/health` result correspond to the reviewed release.

Check the actual frontend build log for successful deployment of `0025_admin_operators`; do not infer migration health solely from a green application page. The Railway backend uses its normal Dockerfile build/start configuration, with `/health` configured as the health check. Check that the deployed frontend SHA, backend SHA, and `/health` result correspond to the reviewed release.

Exceptional production SQL, SSH, `railway run`, or one-off production migration commands require separate action-specific approval. They are not implied by permission to commit, push, or deploy the reviewed feature.

## Synthetic production-browser verification

Use a separately launched isolated debug browser profile. Do not copy or reuse the normal Chrome profile/cookies. For TASK-083, begin with no Google session and let the user enter the configured environment administrator's login and password directly in `/admin/login`. Verify the root can manage operators, that the root row itself has no reset/disable controls, and that unsafe attempts to mutate it return `environment_managed` without altering the root. If separately verifying the retained TASK-082 legacy bootstrap, let the human enter the Google/shared-secret values directly in an isolated browser; never ask tool calls to carry their values.

With synthetic operators only:

1. From the genuine administrator, provision two independent operators with synthetic logins and no personal birth/chart data.
2. In a context with no Google cookies, sign in through `/admin/login` as a synthetic operator. Confirm it can open the guarded operators page and no ordinary/integration credentials acquire equivalent management access.
3. Verify provision, reset, disable, and re-enable. After reset, the old password and cookie must stop working. While disabled, fresh login and existing cookies must fail. After re-enable, a new login may work, but an old cookie must remain invalid.
4. Verify one-time disclosure, single-use copy behavior, safe audit actor/action/outcome/timestamps, and that list/audit responses do not expose password or hash material.
5. From a still-authorized genuine legacy administrator or second operator, **disable every verification-only operator**, discard its temporary passwords without printing or storing them, and retain its audit history. Verify disabled status, failed fresh login, and failure of previously issued cookies after a reset/re-enable/re-disable check.
6. Confirm the genuine administrator and the earlier MCP test integration were not disabled, converted, or repurposed. Do not use real user charts or birth details during these checks.

TASK-082 production verification is complete only when its retained actions and corresponding deployed build/migration evidence are recorded there. TASK-083 separately requires its environment-root, immutable-root, deployed-build/bootstrap, and browser evidence. Neither task closes TASK-077's MCP browser work. Unsupported Vercel Observability features must not block authentication; report them as an observability limitation rather than bypassing them in the application.

## Verified production evidence (2026-12-31)

- The approved environment administrator is deployed at `382a344f` and Vercel is READY. Migrations are current, bounded bootstrap succeeded, and Next compilation/static generation completed. Railway also reports SUCCESS; `/health` returns `{"status":"ok"}`.
- In fresh isolated browser contexts, the environment root signed into `/admin/login` without Google. Its row reads **Managed by environment**. Root reset/disable/re-enable attempts each returned **409 environment_managed**. No ordinary customer identity was promoted or repurposed.
- Two synthetic operators independently signed in without Google. Reset, replacement login, disable/re-enable, stale-session rejection and final disabled-login rejection were exercised with explicit approvals. Both remain **DISABLED**, with identities and complete lifecycle audit retained.
- Audit/list outputs exposed only safe structural identifiers, actions, outcomes and timestamps—no password, hash, token, credential body or raw request body. The root audit shows exactly one initialization event despite repeated rebuilds.
- One automation snapshot unintentionally included a test operator's first temporary credential. An explicitly approved reset invalidated it. Subsequent checks used non-sensitive controls and the user entered all later credentials directly in browser forms. No production root password was retrieved or retained.
- Root integration access returned HTTP 200; the existing integration stayed enabled and was not modified. Anonymous operator access remained denied. No accounts were deleted or repurposed.
- A transient Google-font compilation failure was separated from auth/bootstrap behavior and resolved by the authorized same-source retry, without changing fonts, styling, or authentication. The one-hour error-level log query returned no matches, and schemas for `admin.operator.login`, `admin.operator.login.duration_ms` and `admin.operator.management` are available. No external log drains or error trackers are configured.

The disabled operator's isolated browse context was closed, while the root browser remains open for the user. Legacy-Google/customer browser verification under TASK-082 remains separately open. TASK-077's standalone integration and MCP lifecycle is recorded in the next section, not inferred from this operator-only evidence.

## Admin-supervised integration/MCP verification (2026-12-31)

- The environment-root administrator can manage integrations through the guarded admin panel without a separate Google/Auth.js login requirement. Integration audit attribution uses `guard.actorUserId` from the same already-resolved environment/managed/legacy principal that produces the server-side admin token; there is no request-controlled actor ID or unverified in-memory administrator. The account-kind, role, current-row, credential-version and CSRF checks are retained, as is the legacy Google provider. No customer account or payment identity is created by this admin-management path.
- In a fresh isolated root context, the administrator provisioned synthetic `qa.mcp.20261231` and its one-time password was handled by the user in the visible browser forms, not tool arguments or logs. A separate isolated integration context signed in and completed dynamic public-client OAuth with PKCE S256 and the exact loopback redirect. Only `chat`, `charts:read` and `readings:read` were granted. A real Python MCP SDK 1.30.0 session then completed `tools/list` and a free `get_credit_balance` result. No privileged metadata was recovered from browser storage or clipboard.
- Password reset invalidated the existing website session, and the replacement credential signed in successfully. The old grant still performed the free MCP read call afterward, demonstrating that website credential rotation and agent tokens are separate. Disable revoked access and the user reported blocked integration login while disabled. Re-enable retained the previous grant's revocation, so it did not restore access automatically; a new browser consent was needed and succeeded. Refresh rotation replaced both token classes, and replaying the superseded refresh token returned 400 `invalid_grant` and rendered the corresponding MCP credential unusable with 401. The explicit grant-revoke action was also verified with a subsequent 401.
- Final state: the QA integration remains **DISABLED** with its grant revoked and audit/history retained; it was not deleted or repurposed. The original MCP test integration remains **ENABLED** with its original grant still revoked. The genuine administrator was not changed. Root reauthentication was required when its 30-minute sessions expired; no password was bypassed or read. Only the synthetic integration browser context was closed. The private callback/client process kept tokens in memory and exited normally.
- Operational authentication note: a revoked or unavailable MCP agent credential returns **401**. **403** applies to insufficient required scope, not a general disabled-integration MCP result. Do not translate the partner-write endpoint's `integration_disabled` contract into a different MCP authentication status assumption.
- Verification was performed through the existing HTTP/UI paths only. No production SQL, SSH, `railway run`, environment-secret decryption, customer chart/birth request, paid AI query, PDF/delivery or fabricated `Payment` record was used. The browser client named only a synthetic QA client, not a real commercial partner. Actual Gemini personal or Gemini Enterprise connectivity is not proven by this generic MCP evidence. TASK-078's partner birth/question ingestion is a separate run and was not exercised by these read-scoped requests.
- Limitations retained: there was no independently observed explicit rejection of the previous website password after its reset, although session invalidation, replacement login and disabled-account login blockage were verified. Production metric schemas for `admin.integration.management`, `admin.integration.management.duration_ms`, `oauth.token.revocation` and `oauth.token.revocation.duration_ms` are discoverable, but production aggregation checks returned zero/no samples for the exercised action/reason groups. **Do not report these as successful production metric counts.** Observability Plus, billing, log drains and external monitoring settings were not changed, and metrics failures do not affect authorization or lifecycle results.
- All four lifecycle metric families use fixed action/reason/outcome fields only. Integration-management actions are provision/reset_password/disable/enable/revoke_grant/delete_account, and the tested replay-revocation reasons are code_replay/code_race/refresh_replay. No actor, operator, integration or grant identifier, URL, body, password/hash, cookie, token or raw provider detail is a metric attribute. Values and scopes returned by MCP tool discovery do not themselves grant paid/write permissions.

Companion operational guidance: `docs/mcp-agent-connect.md` records the exact production MCP evidence; `docs/tasks.md` TASK-077 records the acceptance and the retained out-of-scope checks.
