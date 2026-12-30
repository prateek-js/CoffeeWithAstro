# Standalone admin operators

## Purpose and current evidence

`ADMIN_OPERATOR` accounts let multiple administrators use their own usernames and passwords at `/admin/login`, without first signing in with Google. They use the existing `User` model and `ADMIN` role but have a distinct account kind and credential lifecycle. The protected `/admin/operators` screen provisions and manages those accounts.

The existing Google `ADMIN` session plus the shared admin-UI credential remains available as the **legacy bootstrap**. It allows the existing owner to provision the first managed operators and continue using the admin panel. This is not a migration of ordinary Google users to password accounts, and the shared operator does not become a new global account.

Local implementation and automated tests cover the schema, credential lifecycle, live session/backend checks, throttling, management routes, and management UI. Independent final review, deployment, migration-build evidence, and real-browser production checks must be recorded in TASK-082 before claiming production completion. TASK-077's integration browser/OAuth/MCP verification is a separate open task and is not completed by this feature.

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

Check the actual frontend build log for successful deployment of `0025_admin_operators`; do not infer migration health solely from a green application page. The Railway backend uses its normal Dockerfile build/start configuration, with `/health` configured as the health check. Check that the deployed frontend SHA, backend SHA, and `/health` result correspond to the reviewed release.

Exceptional production SQL, SSH, `railway run`, or one-off production migration commands require separate action-specific approval. They are not implied by permission to commit, push, or deploy the reviewed feature.

## Synthetic production-browser verification

Use a separately launched isolated debug browser profile. Do not copy or reuse the normal Chrome profile/cookies. If the first provisioning requires legacy Google/shared-secret entry, let the human enter those secrets directly in that isolated browser; never ask tool calls to carry their values.

With synthetic operators only:

1. From the genuine administrator, provision two independent operators with synthetic logins and no personal birth/chart data.
2. In a context with no Google cookies, sign in through `/admin/login` as a synthetic operator. Confirm it can open the guarded operators page and no ordinary/integration credentials acquire equivalent management access.
3. Verify provision, reset, disable, and re-enable. After reset, the old password and cookie must stop working. While disabled, fresh login and existing cookies must fail. After re-enable, a new login may work, but an old cookie must remain invalid.
4. Verify one-time disclosure, single-use copy behavior, safe audit actor/action/outcome/timestamps, and that list/audit responses do not expose password or hash material.
5. From a still-authorized genuine legacy administrator or second operator, **disable every verification-only operator**, discard its temporary passwords without printing or storing them, and retain its audit history. Verify disabled status, failed fresh login, and failure of previously issued cookies after a reset/re-enable/re-disable check.
6. Confirm the genuine administrator and the earlier MCP test integration were not disabled, converted, or repurposed. Do not use real user charts or birth details during these checks.

Production verification is complete only when those actions and the corresponding deployed build/migration evidence are recorded in TASK-082. Unsupported Vercel Observability features must not block authentication; they should be reported as an observability limitation rather than bypassed in the application.
