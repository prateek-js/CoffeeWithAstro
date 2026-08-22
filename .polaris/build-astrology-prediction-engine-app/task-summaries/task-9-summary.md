# Task 9 Summary: Next.js Scaffold + Auth.js v5 Google OAuth

## What Was Implemented

Wired Auth.js v5 (`next-auth@5.0.0-beta.32`) into the existing Next.js 15 App Router project (scaffolded in Task 2, Tailwind already configured) with the Prisma adapter for Google OAuth, a JWT session strategy, role propagation (`Role` enum from the Task 2 schema) through the JWT and session, admin-seeding on sign-in, and Edge middleware guarding `/dashboard/*` and `/admin/*`.

### Split auth config (Edge-safe vs. full)

Auth.js v5 + Prisma requires splitting config in two, because the Prisma driver adapter (`@prisma/adapter-pg` → `pg`) is Node-only and cannot run in the Edge runtime that Next.js middleware uses by default:

- `auth.config.ts` — Edge-safe: `session: { strategy: "jwt" }`, `pages.signIn`, and a `session` callback that copies `token.role`/`token.sub` onto `session.user`. No adapter, no providers with secrets.
- `auth.ts` — full config: spreads `authConfig`, adds `PrismaAdapter(prisma)`, `providers: [Google]` (unconfigured — Auth.js auto-reads `AUTH_GOOGLE_ID`/`AUTH_GOOGLE_SECRET` by provider-id convention), and two callbacks:
  - `signIn({ user })`: if `user.email === process.env.ADMIN_EMAIL`, updates that user's `role` to `ADMIN` in Postgres via Prisma.
  - `jwt({ token, user })`: whenever `user` is present (i.e. at sign-in), re-reads the user's `role` from the database by `user.id` and stores it on `token.role`/`token.sub`. Re-reading from the DB (rather than trusting the `user` object passed into the callback) guarantees the admin-seeding update from the `signIn` callback is reflected in the very first session JWT, regardless of Auth.js's internal callback ordering.
- `middleware.ts` creates its own lightweight `NextAuth(authConfig)` instance (no adapter/providers) purely to decode the session cookie via `auth()`, then applies routing rules manually (redirect unauthenticated users to `/signin`; return 403 for authenticated non-ADMIN users on `/admin/*`).

### Prisma client singleton

`lib/prisma.ts` — Prisma v7 requires a driver adapter for all SQL providers and the generated client lives at the custom output path `app/generated/prisma` (per Task 2's Deviations note). Instantiates `PrismaClient({ adapter: new PrismaPg({ connectionString }) })` once and caches it on `globalThis` in non-production to avoid exhausting the connection pool across Next.js dev hot-reloads — the standard Next.js/Prisma singleton pattern.

### Type augmentation

`types/next-auth.d.ts` augments `Session.user` (adds `id: string`, `role: Role`) and `User.role`. It also augments `JWT.role` — declared against **both** `next-auth/jwt` and `@auth/core/jwt`, because `next-auth/jwt.d.ts` re-exports its `JWT` interface from `@auth/core/jwt` via `export *`, and TypeScript's declaration merging does not follow through a pure re-export for augmentation purposes (confirmed by a `TS2322: Type '{}' is not assignable...` typecheck failure until the `@auth/core/jwt` augmentation was added — see Deviations).

### Route handler, pages, providers

- `app/api/auth/[...nextauth]/route.ts` — re-exports `handlers.GET`/`handlers.POST` from `auth.ts`.
- `app/providers.tsx` — client component wrapping `next-auth/react`'s `SessionProvider`; wired into `app/layout.tsx` around `{children}` so `useSession()` works in client components.
- `app/(auth)/signin/page.tsx` — Server Component with a server action form calling `signIn("google", { redirectTo: "/dashboard" })`.
- `app/(auth)/signout/page.tsx` — Server Component with a server action form calling `signOut({ redirectTo: "/" })`.
- `app/dashboard/page.tsx` — Server Component calling `auth()`; redirects to `/signin` if no session (defense-in-depth alongside middleware), otherwise renders the user's name/email and `role`.
- `.env.example` — documents `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `AUTH_SECRET`, `ADMIN_EMAIL`, `DATABASE_URL`, `NEXT_PUBLIC_API_URL`, with inline notes (e.g. `AUTH_SECRET` must match backend `SECRET_KEY` for Task 11's JWT verification).

`next.config.ts` was left unchanged — it already exists from Task 2's scaffold and no remote-image domains or other config are needed for this task's pages.

## Files Modified

- `frontend/auth.config.ts` — NEW: Edge-safe Auth.js config (session strategy, pages, session callback)
- `frontend/auth.ts` — NEW: full Auth.js config (Prisma adapter, Google provider, admin-seeding `signIn` callback, `jwt` callback)
- `frontend/middleware.ts` — NEW: route guard for `/dashboard/*` and `/admin/*`
- `frontend/lib/prisma.ts` — NEW: Prisma Client singleton using the `@prisma/adapter-pg` driver adapter
- `frontend/types/next-auth.d.ts` — NEW: module augmentation for `Session`, `User`, and `JWT` (`role`, `id`)
- `frontend/app/api/auth/[...nextauth]/route.ts` — NEW: Auth.js route handler
- `frontend/app/providers.tsx` — NEW: client `SessionProvider` wrapper
- `frontend/app/(auth)/signin/page.tsx` — NEW: sign-in page
- `frontend/app/(auth)/signout/page.tsx` — NEW: sign-out page
- `frontend/app/dashboard/page.tsx` — NEW: minimal authenticated dashboard page
- `frontend/app/layout.tsx` — MODIFY: wraps `{children}` in `<Providers>`; updated page metadata title/description
- `frontend/.env.example` — NEW: documents required env vars
- `frontend/.gitignore` — MODIFY: added `!.env.example` exception (see Deviations)
- `frontend/package.json` / `frontend/package-lock.json` — MODIFY: added `next-auth@^5.0.0-beta.32`, `@auth/prisma-adapter@^2.11.3`

## Verification

- Tests: none authored — the plan's Testing spec for this task is explicit: "none — auth flow is validated manually in the browser; middleware logic is straightforward conditional checks." Consistent with that, verification here is typecheck/build plus a manual dev-server smoke check (below), matching Task 2's precedent of no test runner being configured for the frontend yet.
- Lint: skipped — no ESLint config exists in `frontend/` (confirmed no `.eslintrc*`/`eslint.config.*`); consistent with Task 2's summary ("Lint: skipped (no linter configured yet)"). Adding an ESLint setup is out of this task's scope.
- Typecheck: passed — `npx tsc --noEmit` reports 0 errors.
- Build: passed — `npm run build` compiles successfully and generates all routes (`/`, `/signin`, `/signout`, `/dashboard`, `/api/auth/[...nextauth]`) plus the middleware bundle. Two non-fatal Edge Runtime warnings are emitted (see Deviations).
- Manual smoke check: started `npm run dev`, confirmed `GET /signin` returns 200 and renders "Sign in with Google", `GET /dashboard` returns 307 redirecting to `/signin` (unauthenticated, proving the middleware guard works), and `GET /` returns 200. Full OAuth round-trip was not exercised (no real Google credentials in this sandbox), matching the plan's "validated manually in the browser" testing note, which implies a human with real credentials completes that step.

## Deviations

- **[auto-fix]**: `frontend/.gitignore` had a blanket `.env*` rule (added in Task 2) that also matched `.env.example`, which is meant to be committed so other engineers/reviewers can see required variables — this directly blocked this task's acceptance criterion. Added `!.env.example` exception. Files: `frontend/.gitignore`.
- **[auto-fix]**: TypeScript module augmentation for `JWT.role` declared only against `next-auth/jwt` failed to merge (`token.role` typed as `unknown` from `@auth/core/jwt`'s `Record<string, unknown>` base, producing a `TS2322: Type '{}' is not assignable to type "USER" | "ADMIN"` error) because `next-auth/jwt.d.ts` re-exports its `JWT` interface from `@auth/core/jwt` via `export *`, which TS declaration merging does not follow through. Fixed by adding an identical augmentation directly against `@auth/core/jwt`. Files: `frontend/types/next-auth.d.ts`.
- **[auto-fix]**: Added `auth.config.ts` (not in the task's file list, which names only `auth.ts`). This is the standard Auth.js v5 + Prisma adapter pattern (documented at authjs.dev's Edge-compatibility guide) needed because `middleware.ts` must avoid importing the Prisma adapter (Node-only, uses `pg`) into the Edge runtime bundle. `auth.config.ts` holds the Edge-safe subset (session strategy, pages, session callback); `auth.ts` (the full config with the adapter, Google provider, and admin-seeding logic) spreads it. This does not change the approach described in the task — it is the conventional implementation split for exactly the scenario the task describes — but is noted here since it's an additional file beyond the plan's explicit list.
- **[out-of-scope discovery]**: `npm run build` emits two non-fatal warnings ("A Node.js API is used (CompressionStream/DecompressionStream) which is not supported in the Edge Runtime") originating from `jose` (a transitive dependency of `@auth/core/jwt`, pulled in by any `next-auth` import in middleware). This is a widely-known, harmless warning in the Next.js + Auth.js v5 ecosystem — the code paths using those APIs are for optional JWE "zip" compression, not exercised by default JWT encode/decode, and modern Edge runtimes (including Vercel's) do support both APIs. Build output and middleware generation are unaffected. Not fixed here since there is no actionable code change on our side; documented for awareness.
- **[out-of-scope discovery]**: The dev server logs `[auth][error] MissingSecret` when `AUTH_SECRET` is unset (the sandbox `.env` only has a placeholder `DATABASE_URL` from Task 2). This is expected — real deployments must populate `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, and `ADMIN_EMAIL` per `.env.example` before OAuth will function; the middleware still degrades safely (treats the request as unauthenticated and redirects to `/signin`) rather than crashing.

## Fix Iteration 1

## Findings Addressed

- **Critical (`frontend/auth.ts:24-30` — admin-seeding update throws and aborts sign-in for a brand-new ADMIN_EMAIL sign-up)**: Fixed by splitting the admin-seeding logic across two Auth.js v5 hooks instead of relying solely on the `signIn` callback:
  - Added an `events.createUser` handler, which Auth.js v5 fires *after* the Prisma adapter's `createUser()` write completes — confirmed by tracing `@auth/core`'s `handleLoginOrRegister` (`node_modules/@auth/core/lib/actions/callback/handle-login.js`): `user = await createUser({ ...profile, emailVerified: null }); await events.createUser?.({ user }); await linkAccount(...)`. At this point `user.id` is guaranteed to be the real, persisted Prisma id (confirmed the Prisma adapter's `createUser: ({ id, ...data }) => p.user.create(...)` discards the `crypto.randomUUID()` id Auth.js generates pre-persistence and lets Postgres assign its own id — so the `signIn` callback's `user.id` for a new sign-up was never going to match a DB row by id anyway). `events.createUser` updates `role: "ADMIN"` by the now-guaranteed-to-exist `user.id` when the email matches `ADMIN_EMAIL`.
  - Kept the `signIn` callback's admin-seeding update (by email) for the case of an *already-existing* user (e.g. they signed in before `ADMIN_EMAIL` was configured, or their role was reset) but wrapped the `prisma.user.update()` call in a try/catch that swallows only `PrismaClientKnownRequestError` with code `P2025` (record-not-found) — the exact failure mode identified by the review — and rethrows anything else. This guarantees the `signIn` callback itself can never throw due to a not-yet-created row, closing the failure path even if callback ordering assumptions ever change.
  - Verified the fix does not depend on Google OAuth credentials being present: traced the exact `@auth/core` code paths (`callback/index.js`, `callback/handle-login.js`) and the Prisma adapter source (`@auth/prisma-adapter/index.js`) to confirm the new sequencing (adapter `createUser` → `events.createUser` (our ADMIN promotion) → `linkAccount` → `callbacks.jwt` re-read) resolves the race identified in the review, since no real Google credentials are available in this sandbox to exercise a live OAuth round-trip.
- **Suggestion 1 (case-sensitive `ADMIN_EMAIL` comparison)**: Fixed. Added an `isAdminEmail()` helper that lower-cases both sides before comparing, used in both the `events.createUser` handler and the `signIn` callback.
- **Suggestion 2 (whether wrapping the whole app in `<SessionProvider>` is appropriate)**: Not changed — left as a documented deviation below. Restructuring this (e.g. moving `<SessionProvider>` to a route-group-scoped layout) would require adding App Router route groups that don't yet exist and no non-auth pages exist yet for the current per-page `/api/auth/session` fetch to meaningfully cost anything, so a change here is more likely to affect the file layout that later tasks (Task 10 kundli pages, Task 12 chart pages, etc.) build on than to fix an active problem at this stage. Flagging this as a candidate to revisit once public/marketing pages are added.

## Files Modified

- `frontend/auth.ts` — Replaced the single admin-seeding `prisma.user.update()` call in the `signIn` callback (which threw `PrismaClientKnownRequestError` P2025 and aborted sign-in for brand-new `ADMIN_EMAIL` sign-ups) with: (1) an `events.createUser` handler that promotes the role to `ADMIN` after the adapter has created the row, guaranteeing the row exists; (2) a try/catch-guarded version of the original `signIn`-callback update (for already-existing users) that swallows only the not-found case and rethrows anything else; (3) a new `isAdminEmail()` helper doing a case-insensitive comparison against `ADMIN_EMAIL`, used by both hooks.

## Deviations

- **[not fixed — documented deviation]**: Suggestion 2 from the review (reconsider whether the whole app should be wrapped in `<SessionProvider>`) was left unchanged. See "Findings Addressed" above for rationale — fixing it now would touch the app's route/layout structure ahead of the pages that will actually justify (or not justify) that structure, which is out of this fix cycle's scope per the review's own framing ("only fix if trivial and doesn't change scope").

## Verification

- Tests: N/A — task's Testing spec is "none" (manual browser validation); no tests were added or existed to run, consistent with the original task summary and the review's confirmation of this.
- Lint: skipped — no ESLint config exists in `frontend/` (confirmed no `.eslintrc*`/`eslint.config.*` and no `lint` script in `package.json`), same as the original task summary and Task 2 precedent.
- Typecheck: passed — `npx tsc --noEmit` reports 0 errors.
- Build: passed — `npm run build` compiles successfully and generates all routes (`/`, `/signin`, `/signout`, `/dashboard`, `/api/auth/[...nextauth]`) plus the middleware bundle, matching the original summary's build output.
- Manual smoke check: started `npm run dev`, confirmed `GET /signin` returns 200 and renders the sign-in page, `GET /dashboard` returns 307 (unauthenticated, middleware guard still works), and `GET /` returns 200. The pre-existing, expected `[auth][error] MissingSecret` log (no real `AUTH_SECRET` in this sandbox) still appears, unchanged from before this fix. Full OAuth round-trip still could not be exercised (no real Google credentials in this sandbox); the fix's correctness for that path was instead verified by tracing the exact `@auth/core` and `@auth/prisma-adapter` source referenced above.
