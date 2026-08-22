# Task 23 — Resolution of review iteration-1 Critical finding

## Background

Task 23's mobile implementation (commit `9fcf18e`) went through review
iteration 1 (`task-23-review-iter-1.md`) and received REQUEST_CHANGES for one
Critical bug: `frontend/app/api/evaluate/route.ts` and
`frontend/app/api/subscription/route.ts` authenticated callers solely via
`auth()` (Auth.js cookie session), and were never updated to use
`resolveSession(request)` — the cookie-or-bearer-token helper Task 22
introduced (`frontend/lib/resolve-session.ts`) and already wired into
`frontend/app/api/kundli/route.ts` and `frontend/app/api/kundli/[id]/route.ts`.
Since the Expo mobile app has no cookie jar and only sends
`Authorization: Bearer <token>`, both routes always 401'd mobile callers,
and that 401 triggered `onUnauthorized()`, force-logging the user out —
making Task 23's Run Rules and AI Assistant subscription/token display
completely non-functional against the real backend.

## Fix

- `frontend/app/api/evaluate/route.ts`: replaced `const session = await
  auth();` with `const session = await resolveSession(request);`. Removed
  the now-unused `auth` import, added `resolveSession`. `getBackendToken`,
  the kundli-ownership 403/404 check, and the outbound-fetch logic are
  otherwise unchanged — they already operated on `session`/`token`, not on
  `auth()` directly.
- `frontend/app/api/subscription/route.ts`: same substitution. Since this
  route's `GET` handler previously took no parameters at all, it now takes
  `request: NextRequest` with a default value (`new NextRequest("http://
  localhost/api/subscription")`), mirroring the exact convention already
  established in `frontend/app/api/kundli/route.ts`'s `GET` (a real
  `NextRequest` default so the exported handler's type still satisfies
  Next.js's generated route-handler signature check, while this route's own
  tests can still call `GET()` with no arguments).
- Both routes' docstrings updated to document the `resolveSession` fallback,
  matching the kundli routes' docstring convention.

For web (Auth.js cookie) callers, behavior is unchanged: `resolveSession`
tries `auth()` first and returns immediately when it resolves a session, so
every pre-existing test that mocks `@/auth` directly continues to pass
unmodified — confirmed by running the pre-existing test suites for both
routes before adding any new tests.

## Test coverage added

Per the dispatch's explicit request, integration-style bearer-token tests
were added to both routes' test files, mirroring the pattern Task 22's fix
cycle used in `kundli/route.test.ts`: `@/lib/resolve-session` itself is left
unmocked (only `auth()` is mocked, returning `null` to simulate a cookie-less
mobile caller), a real HS256 JWT is signed with `jose`'s `SignJWT` using the
same shape `mintBackendTokenForUser`/`getBackendToken` produce, and the route
is called with that token as an `Authorization: Bearer` header — exercising
`resolveSession`'s actual `jwtVerify` call end to end, not a mocked
stand-in.

- `frontend/app/api/evaluate/route.test.ts` — new `describe("POST
  /api/evaluate — bearer token auth (mobile)")` block: valid bearer token
  authenticates and reaches FastAPI for a kundli the token's user owns;
  bearer-authenticated non-owner gets 403 (ownership check still applies to
  mobile callers, not just cookie callers); no cookie and no Authorization
  header still 401s and never calls `fetch`.
- `frontend/app/api/subscription/route.test.ts` — new `describe("GET
  /api/subscription — bearer token auth (mobile)")` block: valid bearer
  token authenticates and reaches FastAPI, returning the real upstream body;
  expired bearer token still 401s; no cookie and no Authorization header
  still 401s — in all 401 cases `fetch` is never called.

## Deviations / out-of-scope discoveries (not acted on)

- **Pre-existing frontend build failure, unrelated to this fix**: `npx next
  build` fails during Next.js's route-handler type check with:
  ```
  app/api/kundli/route.ts
  Type error: Route "app/api/kundli/route.ts" has an invalid "GET" export:
    Type "NextRequest | undefined" is not a valid type for the function's
    first argument.
      Expected "Request | NextRequest", got "NextRequest | undefined".
        Expected "Request | NextRequest", got "undefined".
  ```
  This is caused by the same default-parameter convention this fix mirrors
  into `subscription/route.ts` (`request: NextRequest = new
  NextRequest(...)`), but the failure itself is **pre-existing** — confirmed
  by `git stash`-ing all of this fix's changes and re-running `npx next
  build` (including with `.next` deleted first, to rule out a stale cache):
  it fails identically on the unmodified base commit `9fcf18e`. The pattern
  was introduced in Task 22 (commit `332e64e`, `frontend/app/api/kundli/
  route.ts`'s `GET`), and Task 22's two review iterations
  (`task-22-review-iter-1.md`, `task-22-review-iter-2.md`) only ran the
  mobile build (`npx expo export`), never `npx next build` for the frontend
  — so this break went uncaught until now. Since `subscription/route.ts`'s
  `GET` now uses the identical pattern (required to keep its existing
  no-argument `GET()` test calls working, per the dispatch's instruction to
  mirror the kundli routes exactly), it will very likely surface the same
  type error once the `kundli/route.ts` occurrence is fixed — worth flagging
  for whoever picks up that fix. This is a pre-existing defect in
  `frontend/app/api/kundli/route.ts` (not a file in this task's scope) and
  was not fixed here, per the dispatch's explicit instruction not to change
  approach or touch out-of-scope files; `npx tsc --noEmit` (which does not
  perform Next.js's route-type generation/check) and the full `npx jest`
  suite both pass cleanly, so this is specifically a `next build`
  route-typing gap, not a type or logic error in the code itself.
- No changes were made to `mobile/lib/api.ts`, `ai-chat.tsx`, `run-rules.tsx`,
  or any other mobile-side file, per the dispatch's explicit instruction —
  the bug was confirmed to be entirely in the two backend proxy routes.
- The three Suggestions from the iteration-1 review (`loadingSubscription`
  stuck spinner, `sendDisabled` never passed, free-question-counter
  reset-per-visit) were left untouched, per the dispatch's explicit
  instruction that they are out of scope for this fix cycle.

## Verification performed

- `cd frontend && npx jest` — full suite: **23 suites / 162 tests passed**
  (up from 23 suites / 156 tests on the base commit `9fcf18e`, confirmed via
  `git stash`; +6 new tests — 3 bearer-token tests added to each of
  `evaluate/route.test.ts` and `subscription/route.test.ts`). No
  regressions; every pre-existing test in both files (and the rest of the
  suite) still passes unmodified.
- `cd frontend && npx tsc --noEmit` — clean, no output, exit 0.
- `cd frontend && npx next build` — **fails**, but only on the pre-existing,
  out-of-scope `frontend/app/api/kundli/route.ts` type error documented
  above; confirmed via `git stash` that this failure predates this fix and
  is not caused by it (see Deviations).
- `cd mobile && npx tsc --noEmit` — clean, no output, exit 0 (mobile
  unaffected, as expected since no mobile files were touched).
- `cd mobile && npx expo lint` — clean, no output, exit 0 (mobile
  unaffected).

## Outcome

The Critical finding from `task-23-review-iter-1.md` is resolved: both
`/api/evaluate` and `/api/subscription` now authenticate mobile bearer
tokens via `resolveSession`, proven end to end by new integration-style
tests using real signed JWTs. Web (cookie-session) behavior is unchanged and
fully covered by the pre-existing, still-passing test suites. The frontend
build failure encountered during verification is a separate, pre-existing
defect in an out-of-scope file (`frontend/app/api/kundli/route.ts`,
introduced in Task 22) and has been documented here rather than fixed, per
scope boundaries.
