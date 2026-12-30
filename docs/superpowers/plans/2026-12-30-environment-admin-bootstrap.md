# Environment-backed Admin Bootstrap Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Initialize one internal administrator from environment credentials so admin sign-in and management work without Google while changing no customer-facing auth flow.

**Architecture:** Reuse the existing ADMIN_OPERATOR identity, lifecycle, session and backend-token boundaries. A transactional bootstrap synchronizes the fixed internal alias from trusted server configuration and an explicit source version. Separate environment, managed and legacy principal/tokens prevent fallback into the wrong identity family.

**Tech Stack:** Next.js, TypeScript, Prisma 7/PostgreSQL, bcrypt, jose, Jest/RTL, Python/Playwright for browser verification and an independent final review.

**Spec:** `docs/superpowers/specs/2026-12-30-environment-admin-bootstrap-design.md`

## Global Constraints

- Server-only `ADMIN_OPERATOR_LOGIN`, `ADMIN_OPERATOR_PASSWORD` and positive `ADMIN_OPERATOR_CREDENTIALS_VERSION` own root identity. No body/header/cookie can select actor, role, kind, source, version, hash, email or MCP/integration grants.
- The unique `environment-admin@operators.invalid` identifies only the root. Do not alter/promote/dispose of another account or create a second root when the configured username changes or conflicts. Never return its secret/hash.
- Preserve existing managed operator operations and Google/integration/customer behavior. No ordinary-user login, chart/payment/subscription or MCP scope changes.
- `ENVIRONMENT_ADMIN` cookies need verified HS256/type/expiry/version plus live root account/config validation. Wrong configuration/provider data cannot fall back to generic managed cookies, legacy Google, or an in-memory provider.
- All credential changes require current or higher source versions; a higher source version is stored as the new DB credential version. Never allow a stale deployment or same-version password mutation to overwrite state.
- Current authorization is never accepted from actor-supplied fields or only a client-hidden button. Root reset/disable is denied by target/service checks in addition to UI suppression.
- Use actual production deployment paths only after user has securely configured the production env values. No secrets in logs, docs, durable fixtures or tool prompts, and no direct production SQL, SSH or `railway run`.

## Review Focus

1. First-login/concurrent bootstrap collisions, exact root uniqueness and audit atomicity: Tasks 1/2 tests assert one identity/audit on concurrent valid initializes, invalid alias/account preservation and rollback.
2. Wrong/missing/reset configuration or marker-type fallback: Tasks 2/3 assert no Google call, no ordinary managed fallback, and safe failures without secret echo.
3. Source revision races and rotation: Tasks 1/3 prove v1→v2 revocation, stale v1 rejection and same-version password mismatch without overwriting history.
4. Root mutation/actor-target confusion: Task 2 rejects root reset/disable from root, managed or legacy actors while preserving allowed ordinary operator mutation.
5. Real browser direct access and cleanup: Task 4 verifies no Google session for env-root and managed logins, lifecycle/bitmask boundaries, old-cookie rejection, safe audit and disabling synthetic identities only.

---

### Task 1: Environment configuration and identity bootstrap

**Files:**
- Create: `frontend/lib/environment-operator.ts`, `frontend/lib/environment-operator.test.ts`, `frontend/lib/environment-operator.integration-race.ts`, `frontend/scripts/environment-admin-bootstrap.ts`
- Modify: `frontend/lib/operator-types.ts`, `frontend/package.json`

**Interfaces:**
- Produce `ENVIRONMENT_OPERATOR_EMAIL = "environment-admin@operators.invalid"`.
- Produce `environmentOperatorLogin(): string | null`; `ensureEnvironmentOperator({db?}): Promise<EnvironmentOperatorPrincipal|null>`; and the typed root principal `{id, role:"ADMIN", kind:"ENVIRONMENT_ADMIN", credentialsVersion:number}`. Reads trusted `process.env`, never request bodies.
- Initialization uses root alias, advisory lock, bounded secret/password/revision validation, bcrypt cost 12 and atomic audit (`operator.environment_initialized` or `operator.credentials_synchronized`). Reuse when idempotent; fail closed on incompatible identity/config/provider state.

- [ ] **Step 1: Write failing tests** for first initialization, idempotent reuse, proof role/kind/hash/version without plaintext disclosure, canonical/legacy-name collisions, partial/invalid config, incompatible or disabled alias state, one-row uniqueness, concurrent initialize and atomic rollback.
- [ ] **Step 2: Run `npm test -- --runInBand lib/environment-operator.test.ts` and see missing-module failures.**
- [ ] **Step 3: Implement only the config/bootstrap service and CLI wrapper with non-secret text output.**
- [ ] **Step 4: Re-run focused unit tests and run the new real-Postgres integration race with named disposable URLs.**
- [ ] **Step 5: Commit `feat(admin): bootstrap the environment operator identity` with session attribution.**

### Task 2: Environment login, helper tokens and root lifecycle fencing

**Files:**
- Modify: `frontend/lib/operator-auth.ts`, `frontend/lib/admin-ui-session.ts`, `frontend/lib/backend-token.ts`, `frontend/lib/admin-guard.ts`, `frontend/app/api/admin/login/route.ts`
- Modify: `frontend/lib/operator-accounts.ts`, `frontend/app/api/admin/operators/route.ts`, `frontend/app/api/admin/operators/[id]/actions/route.ts`, `frontend/lib/operator-route.ts`, `frontend/lib/operator-metrics.ts`, `frontend/types/admin.ts`, `frontend/components/admin/OperatorManager.tsx`
- Test: new focused env-login/token/lifecycle tests and updated existing auth/UI fixtures.

**Interfaces:**
- Root name branch in `/api/admin/login` verifies the supplied password against current env configuration and then synchronizes root; it never calls Google/resolveSession. Wrong or missing configuration fails generically through the existing named throttle/401/503 paths.
- `createAdminUiSessionToken()` accepts managed or root principals; root marker is `ENVIRONMENT_ADMIN`. Decoding rejects unsupported/kind-partial markers. `getOperatorPrincipal()` validates a root only by alias/login/current root env hash/version and current roles/disabled state, never marker-only claims.
- `mintBackendTokenForOperator()` maps managed/root principals to `account_kind=ADMIN_OPERATOR` and the current numeric credential version. No root-to-legacy fallback.
- Service options add trusted `actorKind`, and reset/disable target handling excludes the internal root alias with `409 environment_managed`. Mutations of ordinary managed operators keep their existing exact-body/actor lock/version behavior.
- Optional `environmentManaged: true` appears only on the root safe list projection and switches off reset/disable controls in the UI.

- [ ] **Step 1: Write failing root login, cookie/tamper, current-root backend-token role/version, root-immutability and ordinary-operator compatibility tests.** Assert that stale environment cookies and any fallback to legacy require-auth calls fail, while ordinary managed consumers retain exact old responses.
- [ ] **Step 2: Run those tests and verify missing root behavior/acceptance regressions.**
- [ ] **Step 3: Implement the smallest root marker, live auth/token routing and actor/target/service exclusions.**
- [ ] **Step 4: Run focused auth/token/routes/UI tests, direct TypeScript and original managed integration races.**
- [ ] **Step 5: Commit `feat(admin): accept environment operator credentials` with session attribution.**

### Task 3: Rotation proof and deployment configuration

**Files:**
- Modify: `frontend/lib/environment-operator.integration-race.ts`, `frontend/lib/environment-operator.test.ts` and bootstrap/test helpers only as needed.
- Modify: `frontend/.env.example`, `docs/admin-operators.md`, `docs/tasks.md`, this spec and plan; add `TASK-083` without claiming TASK-077/082 browser closure.

**Interfaces:**
- `ADMIN_OPERATOR_CREDENTIALS_VERSION` defaults to 1 and is a safe integer up to 2,147,483,647. A higher revision atomically updates hash/version and invalidates old sessions/tokens. Version decrease never replaces current state; password mismatch at the current revision is rejected.
- Build command invokes existing migrations then the environment bootstrap, skipping only with no database URL. Database/invalid configuration failure fails the build and emits no credential values.
- Execution binding: the existing `scripts/migrate-deploy.js` invokes the bootstrap after its migration step, before the already-chained Next build. Subprocess tests assert actual ordering and exit propagation rather than inspecting command text. The real CLI must disconnect after a successful idempotent initialization; rotation races explicitly retain the same root row ID through rollback and higher-version updates.

- [ ] **Step 1: Write failing tests for v1→v2 rotation, stale v1 rejection, same-version password replacement, unchanged-id audit safety and transaction rollback.**
- [ ] **Step 2: Run RED tests against the focused services and real-Postgres concurrency suite.**
- [ ] **Step 3: Implement minimal version-fencing refinements, env examples and normal build-pipeline bootstrap.**
- [ ] **Step 4: Run all focused real-DB tests, complete frontend/backend suites, TypeScript, lint, Prisma validation, pre-check and production Next build.**
- [ ] **Step 5: Commit `feat(admin): rotate environment admin credentials safely` with session attribution.**

### Task 4: Independent review, deployment and synthetic production verification

**Files:**
- Modify verification docs/ledger only with actual evidence; no secrets in any fixture.

- [ ] **Step 1: Request fresh review of `f8a6a64..HEAD` with the spec, Root/legacy marker separation, root uniqueness, revision races, immutable-target enforcement, deployment bootstrap and ordinary-user/MCP preservation as required checks. Fix all valid Critical/Important findings failing-first and re-green the suites.**
- [ ] **Step 2: Commit documentation/review fixes; fetch main and verify the exact fast-forward branch has fresh tests.**
- [ ] **Step 3: Ask the user to securely confirm production `ADMIN_OPERATOR_LOGIN`, `ADMIN_OPERATOR_PASSWORD` and optional source revision in Vercel; never request or print their values. Confirm before the authorized production push.**
- [ ] **Step 4: Fast-forward push the reviewed commit to main. Monitor exact-SHA Vercel/Railway success and `/health`; verify the exact build cloned the commit, ran migrations and completed the environment bootstrap without provider failure.**
- [ ] **Step 5: In fresh isolated Chrome, have the user enter env-root credentials. Without an ordinary Google session, verify admin access, two synthetic operators, managed login, reset/disable/re-enable, stale credential/cookie rejection, root reset/disable denial, safe audit and privileged API status. Check metrics availability only, without sensitive tags or raw logs.**
- [ ] **Step 6: Disable verification-only operators, discard temporary in-memory secrets, retain audit history, verify disabled login/cookie rejection and confirm genuine ordinary/integration records were untouched. Record the deployed app commit, build/bootstrap and browser evidence. TASK-077 remains a separate open browser task.**
