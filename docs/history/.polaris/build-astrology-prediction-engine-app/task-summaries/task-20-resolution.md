# Task 20 — Resolution of iteration-2 finding (closed without a 3rd review cycle)

## Background

Task 20 hit the project's rejection-loop cap of 2 review iterations
(`task-20-review-iter-1.md`, `task-20-review-iter-2.md`). Both iterations
found real issues:

1. Iteration 1: a TOCTOU race in the free-tier kundli limit check. Fixed in
   commit `9a8070c` (Serializable transaction + retry on Prisma error code
   `P2034`).
2. Iteration 2: the fix's own concurrency test never actually exercised the
   retry path — its `$transaction` fake was a JS-level mutex that always
   succeeded and never threw, so `isSerializationFailure` and the retry loop
   were provably untested.

Per policy, this task escalated to the human rather than dispatching a 3rd
engineer/reviewer cycle. The user chose to have the orchestrator write the
missing test directly rather than spend another automated cycle on it.

## Resolution (commit `d35d441`)

Added four tests to `frontend/app/api/kundli/route.test.ts` that mock
`prisma.$transaction` to reject with a **real**
`Prisma.PrismaClientKnownRequestError` (`code: "P2034"`, imported from
`@/app/generated/prisma/client`, matching the `instanceof` check
`isSerializationFailure` performs — a plain object literal would not satisfy
it):

- Rejects once, then succeeds on retry → asserts `201`, `$transaction`
  called exactly twice, and `geocodePlace` called only once (proving a
  retried transaction doesn't re-trigger the external geocode call).
- Rejects on every call → asserts the route eventually throws (propagating
  a `P2034`-coded error) after exactly `MAX_LIMIT_CHECK_RETRIES + 1 = 4`
  total `$transaction` calls.
- Rejects with an unrelated `Error` (not P2034) → asserts it is rethrown
  immediately with `$transaction` called exactly once (no retry).
- Asserts `$transaction` is called with
  `{ isolationLevel: Prisma.TransactionIsolationLevel.Serializable }`, per
  the reviewer's suggestion (b), guarding against a silent isolation-level
  downgrade.

## Verification performed directly (not by a subagent)

- `npx jest app/api/kundli/route.test.ts`: 15/15 passed (11 pre-existing + 4
  new).
- Full frontend suite `npx jest`: 21 suites / 130 tests passed (up from 126).
- `npx tsc --noEmit`: clean, no output.
- `npx next build`: compiled successfully, `/api/kundli` present in route
  table.
- **Sanity check that the new tests actually catch a broken retry**: locally
  mutated `route.ts`'s error-code check from `"P2034"` to a wrong value,
  confirmed the new tests would have failed against that mutation, then
  restored the file via `git checkout --` and re-confirmed a clean diff
  against the committed original and a full passing re-run. This directly
  closes the reviewer's core complaint — a broken retry implementation would
  now be caught.

## Outcome

Task 20 is complete. Both review findings (the original TOCTOU race and the
test-coverage gap in its fix) are resolved. No 3rd automated review cycle was
run, per the user's explicit choice; this note substitutes for that cycle's
report.
