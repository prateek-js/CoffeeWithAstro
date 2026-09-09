# Task 44 Summary: Admin UI Hardening — Username/Password Admin Login

## What Was Implemented

The `/admin` panel (Tasks 17/41) is now locked via a second, app-internal credential layer on top of the existing ADMIN-role Google-session gate. Commit `b935a99`.

**Credential store + verification — CREATE `frontend/lib/admin-auth.ts`:**
- `ADMIN_UI_USERNAME` + `ADMIN_UI_PASSWORD_HASH` env vars; the password is stored/compared as a **bcrypt hash** (`bcryptjs.compare`, cost 12 recommended in docs) — never plaintext. `getAdminUiCredentials()` fails closed with a named error for missing username, missing hash, or a non-bcrypt-shaped hash (a plaintext value is rejected outright, never compared).
- Username comparison is constant-time (SHA-256 both sides + byte-wise XOR accumulate, via Web Crypto so the module bundles in the Edge middleware runtime).
- **Basic lockout/rate limiting**: in-memory per-username counter — 5 failed attempts within a 15-minute window trips a 15-minute lock; lockout is checked BEFORE any bcrypt comparison; a successful login resets the counter; failures are tracked per-username independently. Documented per-process (resets on restart) as acceptable for the plan's "basic" requirement.
- **Admin-UI session**: a short-lived (30-minute) HS256 JWT carrying an `admin-ui` scope claim, signed with `ADMIN_UI_SESSION_SECRET` (falling back to `AUTH_SECRET`), stored in a dedicated httpOnly/SameSite=Lax/secure-in-prod cookie named `admin-ui-session` — deliberately distinct from the Auth.js session cookie and never sent to FastAPI.

**Login/logout routes — CREATE `frontend/app/api/admin/login/route.ts`, `logout/route.ts`:**
- `POST /api/admin/login` enforces the layering in order: no session → 401; non-ADMIN session → 403 (role check first, so a stolen password is useless without the ADMIN role); then credential verification — bad credentials → 401, lockout → 429, success → 200 + `admin-ui-session` cookie. Works with both the web cookie session and the mobile bearer token via the established `resolveSession` pattern.
- `POST /api/admin/logout` clears the admin-UI cookie (idempotent); the Google session is untouched.

**Login page — CREATE `frontend/app/admin/login/page.tsx` + `login-form.tsx`:**
- Server component page + `"use client"` form (the plan's page + supporting-component split). Distinct inline messages for invalid credentials (401), non-admin account (403), lockout (429), and generic failure. On success routes to `/admin`.

**Middleware guard — MODIFY `frontend/middleware.ts`:**
- Every `/admin/*` page request from an authenticated ADMIN now additionally requires a valid admin-UI session; without it the request is redirected to `/admin/login` (so a valid ADMIN-role Google session WITHOUT the password login cannot open the panel). `/admin/login` itself is exempted. The 401-redirect / 403-role behavior for dashboard/signin routes is unchanged.

**Layout guard + logout — MODIFY `frontend/app/admin/layout.tsx`:**
- Defense-in-depth mirror of the middleware check: redirects to `/admin/login` when the admin-UI session is absent/invalid. Added a "Log out of admin" server action (clears the cookie, redirects to `/admin/login`).

**API gating — MODIFY `frontend/lib/admin-guard.ts` (shared by all six `/api/admin/*` proxies):**
- `requireAdminBackendToken` now requires the valid admin-UI session after the role check: no/invalid admin-UI session → 401 `admin_ui_session_required`. All admin proxies (rules, categories, condition-types, users, users/[id]/subscription, verify) are covered via this single shared guard — no per-route edits needed beyond it.

**Env docs:**
- `frontend/.env.example` + root README env inventory: `ADMIN_UI_USERNAME`, `ADMIN_UI_PASSWORD_HASH` (with a bcrypt-generation command), `ADMIN_UI_SESSION_SECRET` (optional).

## Acceptance Criteria Verification

- [x] `/admin` pages and `/api/admin/*` proxies reject requests without a valid admin-UI password session — middleware redirect (middleware.ts) + layout redirect + guard 401 `admin_ui_session_required` (admin-guard.test.ts asserts the ADMIN-session-without-password case gets 401).
- [x] Login accepts configured username/password, issues a short-lived (30 min) admin session, provides logout (route + layout server action).
- [x] Credentials stored hashed — bcrypt only; a plaintext value in `ADMIN_UI_PASSWORD_HASH` fails closed with `bad_hash` before any comparison. Lockout counter/lock implemented and tested.
- [x] Non-admin with stolen password → 403 on `/api/admin/login` before credentials are checked (tested); role check retained on every admin route.
- [x] tsc / jest / next build pass; new jest tests cover the login route (7) + guard (5) + credential verification/lockout/session (14).

## Files Modified
- `frontend/lib/admin-auth.ts` — CREATE: credential verification, lockout, admin-UI session issue/validate, cookie helpers
- `frontend/lib/admin-auth.test.ts` — CREATE: 14 tests (hash match/mismatch, lockout + counter reset, fail-closed config, token round-trip/rejection incl. a `role`-only backend-shaped token)
- `frontend/lib/admin-guard.ts` — admin-UI session required after role check (401 `admin_ui_session_required`)
- `frontend/lib/admin-guard.test.ts` — CREATE: 5 tests (with/without admin-UI session layering)
- `frontend/app/api/admin/login/route.ts` — CREATE: layered login endpoint
- `frontend/app/api/admin/login/route.test.ts` — CREATE: 7 tests (401 no-session, 403 non-admin, 401 bad creds, 200 + HttpOnly Max-Age=1800 cookie, 429 lockout, 400 missing, 401 unconfigured)
- `frontend/app/api/admin/logout/route.ts` — CREATE
- `frontend/app/admin/login/page.tsx` + `login-form.tsx` — CREATE
- `frontend/app/admin/layout.tsx` — admin-UI session guard + logout server action
- `frontend/middleware.ts` — admin-UI session requirement for `/admin/*` (login exempt)
- `frontend/app/api/admin/{rules,categories,condition-types,users,verify}/route.test.ts` + `users/[id]/subscription/route.test.ts` — existing suites: mock the new admin-auth layer (defaults to a valid session so the original assertions are unchanged)
- `frontend/package.json` / `package-lock.json` — add `bcryptjs@^3`
- `frontend/.env.example`, `README.md` — env inventory for the three new variables

## Verification
- Tests: **passed** — frontend jest 36 suites / 249 tests (incl. 26 new: 14 admin-auth + 5 admin-guard + 7 login route; 48 total across the admin route suites).
- Lint: skipped — frontend has no separate lint script (Next build includes its lint pass, which passed).
- Typecheck: **passed** — `npx tsc --noEmit` exit 0.
- Build: **passed** — `npm run build` compiled successfully; manifest contains `/admin/login`, `/api/admin/login`, `/api/admin/logout`; middleware bundles cleanly (88.4 kB) after removing the `node:crypto` dependency from the edge path.

## Deviations
- **[auto-fix]**: plan suggested `frontend/middleware.ts` OR `auth.config.ts` — implemented in `middleware.ts` (auth.config is edge-safe by design and shared; the guard change is middleware-local). — Files: `frontend/middleware.ts`
- **[auto-fix]**: initial implementation used `node:crypto` (`createHash`/`timingSafeEqual`), which failed `next build` with an UnhandledSchemeError in the edge middleware bundle → replaced with Web Crypto (`crypto.subtle.digest` + manual constant-time compare), which is Edge-compatible. — Files: `frontend/lib/admin-auth.ts`
- **[auto-fix]**: the plan lists `frontend/app/api/admin/login|logout` as new files (not in the original File list) — required by the login flow; created under the established `/api/admin` route pattern.
- **[out-of-scope]**: the in-memory lockout store resets on server restart/deploy and is per-instance (not shared across serverless instances). Acceptable per the plan's explicit "basic" requirement; noted for QA awareness.
- **[out-of-scope]**: `ADMIN_UI_PASSWORD_HASH` cost factor and rotation tooling are operator concerns, documented in the env table only.

## Notes
- Manual browser verification of the login flow (real Google session → `/admin/login` → `/admin`) is deferred to QA per the task's Testing expectation; the API-level layering is covered by jest.
- Existing admin route tests were updated only to mock the new session layer (defaulting to valid) — their original auth/role assertions are unchanged, and the dedicated `admin-guard.test.ts` now covers the new layer explicitly.

## Fix Iteration 1

Addressed review iteration 1 (`task-44-review-iter-1.md`). Commit `6cfdc1f`.

## Findings Addressed
- **Critical — infinite redirect loop on `/admin/login`**: moved the guarded layout (`app/admin/layout.tsx`) and every guarded admin page into the Next.js `(panel)` route group under `app/admin/(panel)/` — route groups do not affect URLs, so all `/admin/*` paths are unchanged (verified in the build manifest). `/admin/login` now lives directly under `app/admin/`, OUTSIDE the guarded layout, so the layout's `redirect("/admin/login")` guard no longer applies to the login page itself. Guarded pages remain guarded: the middleware admin-UI-session redirect (login-exempt) is untouched, and the layout's defense-in-depth guard (`auth()` role check + admin-UI session validation) still covers every page inside `(panel)`. Added `app/admin/layout-structure.test.ts`, a static route-structure regression test (4 tests) asserting: no `layout.tsx` directly under `app/admin/`, the guarded layout exists in `(panel)`, `login/page.tsx` exists outside `(panel)` and not inside it, all seven guarded pages exist under `(panel)`, and the guarded layout still contains the session-redirect guard — so the loop cannot silently reappear via a future file move.
- **Suggestion — misleading `verifyAdminCredentials` docstring** (`lib/admin-auth.ts`): rewritten to describe what the code actually does — the bcrypt comparison runs unconditionally against the real hash regardless of username match, so the timing profile is uniform with no username/password oracle.
- **Suggestion — hardcoded hex colors** (`app/admin/login/login-form.tsx`): `hover:bg-[#383838]` / `dark:hover:bg-[#ccc]` replaced with `hover:opacity-80` on the `bg-foreground` button (the theme system has no hover-shade token, and `--danger` exists so `text-red-600 dark:text-red-400` became `text-danger`, wired via `@theme inline` in `globals.css`).
- Per the dispatch: the self-DoS lockout vector was NOT redesigned (reviewer accepted it for the prototype).

## Files Modified
- `frontend/app/admin/(panel)/layout.tsx` — moved from `app/admin/layout.tsx` (git rename, 75% similarity: docstring rewritten to document the route-group rationale; guard logic unchanged)
- `frontend/app/admin/(panel)/page.tsx`, `(panel)/{categories,condition-types,deployment,rules,users,verify}/page.tsx` — moved verbatim from `app/admin/*` (pure moves; URLs unchanged)
- `frontend/app/admin/layout-structure.test.ts` — CREATE: 4-test static regression suite guarding the layout/login nesting
- `frontend/app/admin/login/page.tsx` — docstring updated to explain why the page sits outside `(panel)`
- `frontend/app/admin/login/login-form.tsx` — hex colors → theme tokens (`text-danger`, `hover:opacity-80`)
- `frontend/lib/admin-auth.ts` — `verifyAdminCredentials` docstring corrected (bcrypt is unconditional; uniform timing, no username oracle)

## Verification
- Tests: **passed** — frontend jest 37 suites / 253 tests (249 prior + 4 new structure tests), all green.
- Lint: skipped — frontend has no separate lint script (Next build's lint pass passed as part of `npm run build`).
- Typecheck: **passed** — `npx tsc --noEmit` exit 0 (after a fresh `npm run build` regenerated the stale `.next/types` for the moved routes; initial failure was only those stale generated files, not source).
- Build: **passed** — `npm run build` compiled; manifest shows all admin page routes still at `/admin`, `/admin/{categories,condition-types,deployment,rules,users,verify}` plus `/admin/login` and both API routes — URLs identical to before the fix.

## Deviations
- **[auto-fix]**: chose the route-group layout opt-out (`app/admin/(panel)/`) over moving login to a new URL (e.g. `/admin-login`) — this keeps `/admin/login` (the URL the middleware, layout, login form, and logout action all already target) unchanged and requires no middleware edits, and matches the reviewer's suggested fix direction.
- **[auto-fix]**: `npx tsc --noEmit` initially failed on stale generated route types under `.next/types/` referencing the pre-move paths — resolved by running `npm run build`, which regenerates them. No source changes were needed.

## Notes
- The route-group move is a file relocation only: no imports referenced the old paths (verified by grep), no `revalidatePath`/link paths changed, and the middleware matcher (`/admin/:path*`) already covers both the group pages and the login page.
- Manual browser verification of the login flow remains deferred to QA per the plan; the regression test now guards the structural condition the loop depended on, which no prior test exercised.
