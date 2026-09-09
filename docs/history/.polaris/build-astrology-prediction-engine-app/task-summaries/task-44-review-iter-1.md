# Task 44 Review — Iteration 1

**Commit:** `b935a99` on `polaris/build-astrology-prediction-engine-app`
**Reviewed:** 2026-09-02 (iteration 1)

## Verdict

REQUEST_CHANGES

## Summary

The layering design is sound and matches Amendment 7: bcrypt credential verification, a scoped 30-min HS256 admin-UI session in a dedicated httpOnly cookie, lockout-before-bcrypt, middleware + shared-guard enforcement across all six `/api/admin/*` proxies, and correct role/password layering (verified by tests both directions). Verification (jest / tsc / next build) all pass. However, there is one Critical runtime defect: `/admin/login` is nested under `app/admin/layout.tsx`, whose Task 44 guard redirects any visitor without an admin-UI session to `/admin/login` — an infinite redirect loop on the login page itself. The engineer claimed "build manifest contains `/admin/login`" and jest passed, but neither catches a runtime redirect loop, and there is no test exercising the login page render. As shipped, the admin login flow does not work in a browser.

## Verification

- Tests: PASS — 36 suites / 249 tests (includes 26 new: 14 admin-auth, 5 admin-guard, 7 login route).
- Lint: N/A — no separate lint script; Next build lint pass passed.
- Typecheck: PASS — `npx tsc --noEmit` clean.
- Build: PASS — `npm run build` compiled; all admin routes + login/logout present in manifest.

## Requirements Check (Task 44 ACs)

- [ ] **AC 1: `/admin` pages + `/api/admin/*` proxies reject without admin-UI session, including ADMIN-role Google sessions lacking the password login** — *partially met, broken by Critical finding*. API layer: correct — `requireAdminBackendToken` enforces the admin-UI session after the role check (401 `admin_ui_session_required`), and all six proxies use it (verified via grep). Pages: middleware redirects correctly and exempts `/admin/login`, but the **layout guard makes the login page unreachable** (redirect loop, see Critical #1). Guarded pages themselves are fine.
- [x] **AC 2: Login accepts configured credentials, issues short-lived admin session, provides logout** — met at the API level (30-min TTL asserted via `Max-Age=1800` HttpOnly cookie in tests; logout route + layout server action both clear the cookie), but the flow is unusable end-to-end due to the redirect loop.
- [x] **AC 3: Credentials hashed, never plaintext-compare; failed-attempt rate limiting** — met. bcrypt via `bcryptjs.compare`; a non-bcrypt-shaped `ADMIN_UI_PASSWORD_HASH` fails closed (`bad_hash`) before any comparison (tested). Lockout (5 failures / 15 min → 15 min lock) checked before bcrypt (no CPU oracle), counter reset on success, per-username independence all tested. In-memory per-process store is within the plan's "basic" scope and was disclosed.
- [x] **AC 4: Non-admin with stolen password cannot access (role check retained)** — met. `/api/admin/login` checks role before credentials (403, tested); `requireAdminBackendToken` retains the role check first (tested: USER session with a valid admin-UI session → 403).
- [x] **AC 5: tsc/jest/next build pass; new jest tests cover login route + guard** — met (results above).

### `Testing:` expectation
Honored — jest covers credential verification (hash match/mismatch, lockout, config fail-closed), admin-API gating with/without the admin-UI session, and the login route's layered status codes. Manual browser flow is explicitly deferred to QA per the plan.

### Web Crypto deviation (requested check)
Properly classified (auto-fix with rationale) and safe. The Edge bundle rejected `node:crypto`; replacement is `crypto.subtle.digest` for the constant-time username compare plus `jose` (Web Crypto-native) for JWT sign/verify. No JWT semantics changed: `jwtVerify` with pinned `algorithms: ["HS256"]` prevents alg-confusion; the scope claim (`admin-ui`) is checked on validation, and a test proves a backend-shaped `role`-only token signed with the same secret is rejected. Digest-then-XOR compare is constant-time with no length leak. No deviation concern.

## Findings

### Critical

- **`frontend/app/admin/layout.tsx:69` (redirect) + `frontend/app/admin/login/page.tsx`**: `/admin/login` renders inside `app/admin/layout.tsx` (Next.js layout nesting — there is no `app/admin/login/layout.tsx` to escape it). The layout's Task 44 guard runs for the login page too: an ADMIN user without an admin-UI session hitting `/admin/login` is `redirect("/admin/login")` — an infinite redirect loop. A non-ADMIN visitor also loops (the layout's `redirect("/dashboard")` fires first for non-admins, fine, but the target ADMIN user can never render the login page). This breaks the entire admin login flow and makes AC 1/AC 2 fail in practice, despite jest/build passing (nothing exercises the page render). Fix direction: move the login route outside the guarded layout (e.g. `app/admin-login/` with the middleware redirect updated, or a route-group layout that opts out), or move the admin-UI session guard from the shared layout into the individual admin pages.

### Important

- None.

### Suggestions

- **`frontend/lib/admin-auth.ts` (lockout key)**: the failure counter is keyed by attacker-supplied username, so any user with a valid ADMIN-role Google session (the only callers who reach `POST /api/admin/login`) can trivially lock the configured username indefinitely by spamming failures — a self-DoS of the admin UI. Acceptable for the plan's "basic" requirement, but worth noting for QA/hardening (e.g. also binding lockout to the session user or IP, or capping the lockout duration).
- **`frontend/lib/admin-auth.ts` (`verifyAdminCredentials` docstring)**: the comment says the bcrypt comparison is "intentionally NOT timing-avoided when the username is wrong" and that a dummy-hash compare is skipped — but the code runs `bcrypt.compare` unconditionally against the real hash regardless of username match, so the timing profile is actually uniform (no username oracle). The comment misdescribes the code; minor doc cleanup.
- **`frontend/app/admin/login/login-form.tsx`**: hardcoded hex colors `hover:bg-[#383838]` / `dark:hover:bg-[#ccc]` and `text-red-600` — the repo convention (per the pre-check skill) is Tailwind semantic tokens (`bg-foreground`/`text-destructive`-style) and no hardcoded colors. Also inline Tailwind classes appear consistent with the rest of the admin panel, but the hex values are new to this area.
- **`frontend/lib/admin-guard.ts` (layer order)**: role check runs before the admin-UI session check, so a stolen admin-UI cookie alone yields 401 not 403 — fine, but note the login endpoint deliberately returns 403 (not 401) for non-ADMIN sessions, which slightly leaks role information to whoever can reach the endpoint; consistent with the established pattern, no action needed.
- **`frontend/app/api/admin/logout/route.ts`**: no session/role requirement on logout — intentional idempotency, harmless (clearing a cookie can't grant access). No action.

## Security-sensitive checks (per dispatch)

- Credential storage: bcrypt only; plaintext hash value fails closed before compare — PASS.
- Timing/lockout correctness: lockout checked before bcrypt; constant-time username compare; window/lock/reset semantics implemented and tested — PASS.
- Admin-API proxy coverage: all six `/api/admin/*` routes go through the single shared `requireAdminBackendToken` guard which now requires the admin-UI session (verified by grep over non-test route files) — PASS.
- ADMIN-role Google session without password: denied on pages (middleware redirect; login page loop bug aside) and 401 on all proxies — PASS at API layer, broken at page layer by Critical #1.
- Role check retained (stolen password alone insufficient): role checked first on login endpoint and in the shared guard — PASS.
- JWT hardening: pinned HS256, dedicated scope claim, distinct secret with documented fallback, wrong-secret/wrong-scope/back-end-shaped-token rejections tested — PASS.

## Summary

Strong, well-tested implementation of the layered admin-UI lock with a genuinely correct security model (bcrypt-only, fail-closed config, scoped short-lived session, role-first layering both directions). The single Critical defect — the login page being nested inside the guarded admin layout, causing a redirect loop — means the feature does not work end-to-end and must be fixed before approval.
