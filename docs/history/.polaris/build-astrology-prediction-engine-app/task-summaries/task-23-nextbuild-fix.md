# Task 23 — Fix for `next build` regression surfaced during the fix cycle

## Background

`task-23-resolution.md` (fix-cycle engineer, commit `3d8bb8e`) documented but
deliberately did not fix a pre-existing, out-of-scope `next build` failure:

```
app/api/kundli/route.ts
Type error: Route "app/api/kundli/route.ts" has an invalid "GET" export:
  Type "NextRequest | undefined" is not a valid type for the function's
  first argument.
    Expected "Request | NextRequest", got "NextRequest | undefined".
      Expected "Request | NextRequest", got "undefined".
```

The engineer correctly traced this to a default-parameter convention
(`request: NextRequest = new NextRequest("http://localhost/api/...")`)
introduced in Task 22 (commit `332e64e`, `frontend/app/api/kundli/route.ts`)
so that route's existing tests could call `GET()` with no arguments. The same
convention was then deliberately mirrored into `frontend/app/api/subscription
/route.ts` as part of the Task 23 fix, per explicit dispatch instructions to
match the kundli routes exactly — which the engineer flagged would "very
likely surface the same type error once the `kundli/route.ts` occurrence is
fixed."

This pattern passes `tsc --noEmit` (which does not run Next.js's route-type
codegen) but fails Next.js's build-time route-handler type check, which
requires an exported `GET`'s parameter type to be exactly `Request |
NextRequest` — not `NextRequest | undefined`. It escaped both of Task 22's
review iterations because neither ran `npx next build`; the accompanying
code comment's claim that the default "satisfies Next.js's generated
route-handler signature check" was never actually verified and was wrong.

## Fix (commit `5c8d3d7`)

- `frontend/app/api/kundli/route.ts` and `frontend/app/api/subscription/
  route.ts`: removed the default-parameter pattern and its now-incorrect
  comment; both `GET` handlers now take a plain, non-optional `request:
  NextRequest`.
- `frontend/app/api/kundli/route.test.ts` (2 call sites) and `frontend/app/
  api/subscription/route.test.ts` (3 call sites): updated no-arg `GET()`
  calls to pass an explicit `new NextRequest("http://localhost/api/...")`.

No other files changed; no behavior change for any caller (web or mobile) —
this is purely a type-level fix to the handler signature.

## Verification

- `cd frontend && npx tsc --noEmit` — clean, exit 0.
- `cd frontend && npx jest` — 23 suites / 162 tests passed (same count as
  before this fix — no regression, no tests lost or newly skipped).
- `cd frontend && rm -rf .next && npx next build` — **succeeds**, full route
  table printed including `/api/kundli` and `/api/subscription`; only
  pre-existing, unrelated Edge Runtime warnings about `jose`'s
  `CompressionStream`/`DecompressionStream` remain.

## Process note for future tasks

Neither of Task 22's two review iterations ran `npx next build` on the
frontend — only `tsc --noEmit`, `jest`, and the mobile-side `expo export`/
`expo lint` checks. This class of route-handler-signature bug is invisible to
`tsc` and only caught by Next.js's own build step. Recommend adding `npx next
build` to the standard verification checklist for any task that touches
`frontend/app/api/**/route.ts` files, to prevent recurrence.
