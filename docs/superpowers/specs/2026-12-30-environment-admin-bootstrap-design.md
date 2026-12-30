# Environment-backed admin bootstrap design

**Date:** 2026-12-30
**Status:** Scope clarified by Prateek: initially provision one administrator from environment credentials; the requirement concerns the admin interface only.

## Decision

Configure one administrator through `ADMIN_OPERATOR_LOGIN`, `ADMIN_OPERATOR_PASSWORD`, and optionally `ADMIN_OPERATOR_CREDENTIALS_VERSION` (default 1). That administrator signs into admin without Google. No customer-facing registration, Google-authentication replacement, ordinary-user password login, or default operator account is added.

The configuration initializes an internal `ADMIN_OPERATOR` record with `role=ADMIN` for the existing live authorization and audit paths. It uses the unique, internal-only `environment-admin@operators.invalid` alias (never an email inbox or a Google/customer identity). This reuses migration `0025_admin_operators`; no new migration is required. Future managed operators remain available to an authorized administrator, but are not required for the initial single-admin deployment.

## Boundaries and invariants

- Login and password are server environment configuration, never caller-selected role, account kind, actor, hash, scope, grant, or credential-version fields. Only `/admin/login` supplies the candidate username/password over the existing bounded, exact request-body path.
- The normalized login is 3–64 ASCII characters using `^[a-z0-9][a-z0-9._-]*$`, and must differ from the legacy `ADMIN_UI_USERNAME`. Leading/trailing user input whitespace is trimmed and the login lowercased.
- The configured password must be 16–72 UTF-8 bytes and is compared without trimming. Store only its bcrypt cost-12 hash. The actual secret must never appear in documentation, log/metric/audit content, API responses, or source fixtures. The user enters it only in secure environment settings and the admin login form.
- Missing/disabled configuration leaves legacy Google ADMIN + shared admin-UI bootstrap intact. Partial or invalid configuration fails closed rather than falling back to Google or manufacturing an in-memory identity.
- Initialization and every login use the real Prisma provider. There is no generated one-time root password, automatic MCP/integration grant, subscription/payment record, chart ownership, Google account link, or user-dashboard session.
- Exactly one internal root alias may exist. Existing aliases with an incompatible record, an already-used configured login, disabled/missing/ineligible state, or an environment-username change fail closed. Do not promote, rename, delete, re-credential, or repurpose another account.
- Initialization is transactional and serialized by a fixed PostgreSQL advisory-lock key. Concurrent valid initializations produce one identity and one audit event, with deterministic reuse on repeat builds.
- Root credentials carry an explicit positive `ADMIN_OPERATOR_CREDENTIALS_VERSION`, mapped to the existing integer credential version. A higher version updates hash/version and audit atomically. A lower version never overwrites current state. Changing the password at the unchanged version is rejected; the password and version cannot silently diverge during overlapping deployments.
- Only initialization and reset of ordinary managed operators generate temporary passwords. Root credentials come from the environment and must never be revealed by list/audit reads.
- Root reset/disable/re-enable through operator-management APIs is forbidden (`409 environment_managed`). Revocation/rotation uses env credentials plus a higher credentials version and an ordinary deployment. Resetting/disabling other managed operators still works, and self-disable remains forbidden.
- Root sessions retain the 30-minute HS256, HttpOnly, production-secure, SameSite=Lax admin cookie. The signed marker is `ENVIRONMENT_ADMIN`, distinct from managed/legacy cookie claims. Current root role, kind, login, both disabled timestamps, credential hash/version and environment password match are checked on protected requests; no marker alone authorizes access.
- Root backend tokens retain the five-minute boundary and use `account_kind=ADMIN_OPERATOR` and the current numeric DB credential version, matching its real row. A root principal can never silently take the legacy token fallback. Existing generic managed and legacy token forms remain unchanged.
- Reset/disable invalidation semantics apply to all managed operators. Root lifecycle changes use the same current-row fencing so stale actors cannot acquire privilege or make root disablement/recovery bypasses. Disabling preserves identity/history; no deletion is added.
- `environmentManaged: true` is the sole additional optional safe UI/list field, present only on the environment root. Root has descriptive “Managed by environment” text instead of reset/disable controls. Other operator DTOs and legacy test fixtures stay unchanged.
- Ordinary Google login, customer accounts and dashboard, regular mobile/backend identities, integration credentials, agent grants, MCP OAuth/scopes, partner chart ownership, payments and PDF workflows receive no root privilege and no behavior change.

## Delivery and proof

Tests are test-first and include real disposable PostgreSQL, concurrent initialization, idempotence, stale-version rejection, atomic rollback, audit safety, reserved-name/alias collisions, wrong/missing configuration without Google calls, and no unrelated records. Full frontend/backend suites, types, lint, Prisma validation, real-DB operator tests, final Next build and independent review precede deployment.

The existing frontend `node scripts/migrate-deploy.js && next build` sequence invokes `scripts/migrate-deploy.js`, which performs its migration step and then runs `tsx scripts/environment-admin-bootstrap.ts`. The bootstrap therefore runs before the Next build and only when the migration step permits the build to continue. It skips its database work only when `DATABASE_URL` is absent. With environment administrator configuration enabled, database/provider and invalid-configuration failure are fatal; there is no fake successful initialization. Its dedicated Prisma connection is disconnected in `finally` so the completed CLI exits normally. Secrets remain server-side, with bounded text output only.

Production browser checks use a fresh isolated Chrome profile. The user enters the configured environment admin credentials directly in the visible form. Verify Google-free admin access, provisioning of two synthetic operators, ordinary managed login, reset/disable/re-enable, old-cookie/password rejection, safe audit, backend privilege checks, and root reset/disable denial. Disable verification-only operators afterward, discard in-memory temporary credentials, and preserve audit history. Never modify genuine ordinary/integration accounts. TASK-077's separate MCP browser verification remains open.
