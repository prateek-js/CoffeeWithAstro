# Task 23 — Review iteration 2

**Verdict: APPROVE**

## Scope of this review

Verifies the fix for `task-23-review-iter-1.md`'s single Critical finding
(commits `3d8bb8e`, `5c8d3d7`, `1433d83`), performed directly rather than via
a reviewer subagent dispatch — same pattern used for Task 21 — since the fix
is small, mechanical, and was independently reproduced and verified
end-to-end (tsc, jest, `next build`) before this review.

## Critical finding — resolved

Iteration 1: `frontend/app/api/evaluate/route.ts` and `frontend/app/api/
subscription/route.ts` authenticated solely via `auth()`, so mobile bearer-
token callers always 401'd, and that 401 force-logged the user out — making
Task 23's Run Rules and AI Assistant screens non-functional against the real
backend.

Confirmed fixed in commit `3d8bb8e`: both routes now call `resolveSession
(request)` (`frontend/app/api/evaluate/route.ts:51`, `frontend/app/api/
subscription/route.ts:28`), matching the established `kundli/route.ts`
pattern. Six new integration-style tests (3 per route) exercise this via real
signed JWTs, unmocked `resolveSession`, mirroring `kundli/route.test.ts`'s own
bearer-auth test block. Web (cookie-session) behavior is provably unchanged —
every pre-existing test in both files still passes unmodified.

## Additional discovery during the fix cycle — resolved

The fix-cycle engineer surfaced (documented in `task-23-resolution.md`, not
fixed there per scope boundaries) a separate, pre-existing `next build`
failure dating to Task 22 (`request: NextRequest = new NextRequest(...)`
default-parameter pattern rejected by Next.js's route-type check). I
independently reproduced this via `rm -rf .next && npx next build`, traced it
to `kundli/route.ts` and `subscription/route.ts`, and fixed both (commit
`5c8d3d7`, cleanup in `1433d83`) by removing the default parameter in favor
of a plain `request: NextRequest`, updating the 5 affected no-arg test call
sites accordingly.

## Verification performed (this iteration)

- `npx tsc --noEmit` — clean.
- `npx jest` — 23 suites / 162 tests passed (matches the fix-cycle engineer's
  own count; no regression).
- `npx jest app/api/evaluate app/api/subscription app/api/kundli` — 4 suites
  / 46 tests passed, targeted re-check of every route touched across both
  fixes.
- `rm -rf .next && npx next build` — succeeds; full route table printed
  including `/api/kundli` and `/api/subscription`; only pre-existing, benign
  `jose` Edge Runtime warnings remain.

## Outstanding items (non-blocking, carried forward)

- The three Suggestions from iteration 1 (stuck `loadingSubscription`
  spinner, unused `sendDisabled` prop, reset-per-visit free-question
  counter) remain open — cosmetic/minor, explicitly deferred by both the
  iteration-1 review and the fix-cycle engineer.
- Process gap: neither of Task 22's review iterations ran `npx next build`,
  which is how this build regression went undetected for two tasks. See
  `task-23-nextbuild-fix.md`'s process note — recommend adding `npx next
  build` to the standard checklist for tasks touching `frontend/app/api/**/
  route.ts`.
- BOLA gap on FastAPI chart endpoints for mobile-direct calls remains
  unscheduled (re-flagged, not new).
