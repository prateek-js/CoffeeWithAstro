# Task 19 Summary: Schema Migration — Subscription Table + Rule Tier + Description Fields

## What Was Implemented

Added the Free/Premium subscription data model to both the Prisma schema (source of truth for
the Postgres schema) and the FastAPI SQLAlchemy models, and generated the corresponding real
migration SQL file.

### `frontend/prisma/schema.prisma`

- Added `enum RuleTier { FREE; PREMIUM }` and two new fields on `Rule`:
  - `tier RuleTier @default(FREE)`
  - `description String?`
- Added `enum SubscriptionTier { FREE; PREMIUM }` and a new `Subscription` model:
  ```prisma
  model Subscription {
    id                String           @id @default(cuid())
    userId            String           @unique
    tier              SubscriptionTier @default(FREE)
    tokenBalance      Int              @default(0)
    freeQuestionsUsed Int              @default(0)
    startedAt         DateTime         @default(now())
    expiresAt         DateTime?

    user User @relation(fields: [userId], references: [id], onDelete: Cascade)

    @@map("subscriptions")
  }
  ```
  (`startedAt` was given `@default(now())` — not specified either way in the plan — to match the
  existing convention used for every other "created at"-style timestamp in this schema, e.g.
  `Kundli.createdAt`, `Rule.createdAt`.)
- Added the reverse relation `subscription Subscription?` on `User` (matching the existing
  pattern of `kundlis Kundli[]` / `rules Rule[]` back-relations), and ran `npx prisma format` to
  re-align column widths.

### `frontend/prisma/migrations/0002_subscription_rule_tier/migration.sql`

Generated with a real, temporary local Postgres instance (see "How the migration was generated"
below) via `npx prisma migrate dev --create-only`, then hand-edited to remove one incorrect
statement:

- Prisma's diff engine proposed `DROP INDEX "rules_conditionTree_gin_idx"` because that GIN index
  (added by hand in `0001_initial/migration.sql`, per its own comment) isn't expressible in
  `schema.prisma` and so isn't visible to the diff engine. Dropping it would have silently
  destroyed a production index unrelated to this task's scope, so that line was removed and
  replaced with an explanatory comment. The rest of the generated SQL (`CREATE TYPE "RuleTier"`,
  `CREATE TYPE "SubscriptionTier"`, `ALTER TABLE "rules" ADD COLUMN ...`, `CREATE TABLE
  "subscriptions" ...`, unique index, FK) was left as generated.
- The folder was renamed from Prisma's default timestamp-prefixed name
  (`20260821184706_subscription_rule_tier`) to `0002_subscription_rule_tier` to match this repo's
  existing `0001_initial`-style sequential naming convention (there is no
  `migrations/migration_lock.toml`-level requirement forcing timestamp names; the folder name is
  cosmetic as long as it's unique and sorts correctly).

Also added `frontend/prisma/migrations/migration_lock.toml` to git tracking — it existed on disk
(Prisma writes/maintains it) but had never been committed (verified via `git log` — the file was
untracked prior to this task). This is a required migration-history artifact for
`prisma migrate dev`/`deploy` to function; without it, `migrate dev` cannot determine the
migrations provider and is not safe to omit going forward.

### `frontend/prisma/seed.ts`

**No changes made.** The plan's acceptance criterion is "`seed.ts` sets `tier: "FREE"` on admin
rules created during seeding." Inspected `seed.ts` in full: it seeds only `ConditionType` and
`Category` records — there is no `prisma.rule.create`/`upsert` call anywhere in the file, and no
admin rules are seeded at all. There is nothing to add a `tier` field to. This is documented here
as a deviation rather than silently skipped; the criterion is vacuously satisfied because its
precondition ("admin rules created during seeding") does not exist in this codebase. If a future
task introduces seeded admin rules, it should set `tier: "FREE"` on them per this convention.

### `backend/app/models/rule.py`

Added, matching the plan's explicit instruction to map `tier` as a plain SQLAlchemy `String`
(not a Python/SQLAlchemy `Enum` type, and not the underlying Postgres native `"RuleTier"` enum
type — mirroring how `sentiment` is also a plain `String` column despite being enum-like):

```python
tier: Mapped[str] = mapped_column(String, nullable=False, default="FREE")
description: Mapped[Optional[str]] = mapped_column(String, nullable=True)
```

Docstring updated to list the two new fields.

### `backend/app/models/subscription.py` (new file)

New SQLAlchemy model mirroring the Prisma `Subscription` model, following the exact style of the
sibling models in this directory (`kundli.py`, `chart_cache.py`): module docstring describing the
Prisma-to-SQLAlchemy field mapping, `from __future__ import annotations`, camelCase DB column
names passed as the first positional arg to `mapped_column`, `func.now()` server default for the
timestamp, `ForeignKey("users.id", ondelete="CASCADE")` for `userId` (no ORM-level `relationship`
back-reference, consistent with `Kundli`/`Rule` which also don't define a `user` relationship —
there is no backend `User` SQLAlchemy model in this codebase; user data lives only on the
Prisma/Next.js side and FastAPI treats `userId` as an opaque string FK).

### `backend/app/models/__init__.py`

Added `from app.models.subscription import Subscription` import and `"Subscription"` to
`__all__`, matching the existing pattern for every other model.

## How the migration was generated

No local Postgres server or `DATABASE_URL`-reachable database was running at the start (the
committed `.env` points at a placeholder `localhost:5432/mydb`). To generate a real migration
(not a hand-written guess) and to actually verify it applies cleanly, a temporary local Postgres
container was used:

```
docker run -d --name coffeewithastro-pg-temp -e POSTGRES_USER=johndoe \
  -e POSTGRES_PASSWORD=randompassword -e POSTGRES_DB=mydb -p 5432:5432 postgres:16-alpine
npx prisma migrate deploy                                    # applies 0001_initial as baseline
npx prisma migrate dev --name subscription_rule_tier --create-only   # generates 0002 SQL only
# (renamed folder, removed the erroneous DROP INDEX line — see above)
npx prisma migrate dev                                        # applies 0002 to verify it works
npx prisma migrate status                                      # "Database schema is up to date!"
docker exec coffeewithastro-pg-temp psql -U johndoe -d mydb -c '\d subscriptions' -c '\d rules'
docker stop coffeewithastro-pg-temp && docker rm coffeewithastro-pg-temp
```

The container was stopped and removed after verification; nothing in the repo depends on it
being present. `.env`'s placeholder `DATABASE_URL` was left untouched.

`\d rules` after applying confirmed the GIN index `rules_conditionTree_gin_idx` survived
(proving the hand-edit was correct) alongside the new `tier` (`"RuleTier"` enum, default `'FREE'`)
and `description` (`text`, nullable) columns. `\d subscriptions` confirmed the new table with all
seven fields, the `subscriptions_userId_key` unique index, and the
`subscriptions_userId_fkey` FK to `users(id)` with `ON DELETE CASCADE`.

## Commands Run and Output

```
$ npx prisma format
Formatted prisma/schema.prisma in 15ms 🚀

$ npx prisma validate
The schema at prisma/schema.prisma is valid 🚀

$ npx prisma generate
✔ Generated Prisma Client (7.9.1) to ./app/generated/prisma in 68ms

$ npx prisma migrate dev --name subscription_rule_tier --create-only
Prisma Migrate created the following migration without applying it 20260821184706_subscription_rule_tier
(folder subsequently renamed to 0002_subscription_rule_tier)

$ npx prisma migrate dev        # (after removing the DROP INDEX line)
Applying migration `0002_subscription_rule_tier`
The following migration(s) have been applied: migrations/ └─ 0002_subscription_rule_tier/ └─ migration.sql

$ npx prisma migrate status
2 migrations found in prisma/migrations
Database schema is up to date!

$ npx tsc --noEmit -p tsconfig.json   # frontend typecheck
(exit code 0, no output)

$ npm test --silent                   # frontend jest
Test Suites: 20 passed, 20 total
Tests:       118 passed, 118 total

$ cd backend && python -m pytest -q   # full backend suite
296 passed, 1 warning in 2.39s

$ python -c "from app.models import Category, ChartCache, ConditionType, Kundli, Rule, Subscription; ..."
Rule columns: ['id', 'userId', 'name', 'categoryId', 'conditionTree', 'sentiment', 'strength',
  'summary', 'isAdminRule', 'tier', 'description', 'createdAt', 'updatedAt']
Subscription columns: ['id', 'userId', 'tier', 'tokenBalance', 'freeQuestionsUsed', 'startedAt',
  'expiresAt']
OK
```

No pre-existing frontend or backend tests reference `tier`/`description`/`Subscription` yet
(they are consumed starting Task 20), so no test failures were expected or seen from adding
these fields with safe defaults.

## Acceptance Criteria

- [x] `schema.prisma` defines `Subscription` with: id, userId (unique FK to User), tier
  (SubscriptionTier enum: FREE/PREMIUM, default FREE), tokenBalance (Int default 0),
  freeQuestionsUsed (Int default 0), startedAt (DateTime), expiresAt (DateTime?) — confirmed by
  reading the final schema and by the `\d subscriptions` output above.
- [x] `schema.prisma` adds `tier` (RuleTier enum, default FREE) and `description` (String?) to
  the `Rule` model — confirmed by reading the final schema and by the `\d rules` output above.
- [x] `prisma generate` succeeds; `prisma validate` passes — both ran clean, output above.
- [x] SQLAlchemy `Rule` model includes `tier` (String) and `description` (String nullable)
  columns — confirmed by the Python import check above.
- [x] SQLAlchemy `Subscription` model mirrors the Prisma schema — confirmed by the Python import
  check above (all 7 fields present, correct column name mapping).
- [x] `seed.ts` sets `tier: "FREE"` on admin rules created during seeding — no admin rules are
  created during seeding in this codebase (`seed.ts` only seeds `ConditionType` and `Category`
  records); criterion is vacuously satisfied. Documented above as a deviation for visibility.

## Deviations

1. **`seed.ts` no-op** (documented above): no admin rules exist in the seed script to apply
   `tier: "FREE"` to. No file change made; this is a discrepancy between the plan's wording and
   the actual current state of `seed.ts`, not something requiring an approach change.
2. **Removed an auto-generated `DROP INDEX` statement** from the migration SQL that would have
   dropped the hand-maintained `rules_conditionTree_gin_idx` GIN index (added out-of-band in
   `0001_initial` because it isn't expressible in `schema.prisma`). This is an auto-fix within
   scope of "generate a correct migration" — leaving it in would have broken an existing,
   unrelated index. Verified via `\d rules` on a real Postgres instance that the index survives
   after applying `0002_subscription_rule_tier`.
3. **Added `frontend/prisma/migrations/migration_lock.toml` to git** — it existed on disk but was
   never committed. Included it in this task's commit since it is a required Prisma
   migration-history artifact, not because it's specific to this task's schema changes.
4. **`Subscription.startedAt` given `@default(now())`** — the plan just says "startedAt
   (DateTime)" without specifying a default. Added the default to match this schema's existing
   convention for every other creation timestamp. Does not change the field's type or nullability
   and is compatible with Task 20's plan to explicitly create `Subscription(tier=FREE)` records on
   sign-in (an explicit value, if ever passed, would simply override the default).
5. **Out-of-scope discovery (not acted on)**: the SQLAlchemy `tier` columns on both `Rule` and
   `Subscription` are mapped as plain `String` per the plan's explicit instruction, while the
   underlying Postgres column is a native `"RuleTier"`/`"SubscriptionTier"` enum type (created by
   the Prisma migration). This works fine for reads. Depending on the asyncpg driver's handling of
   plain string binds against native enum columns, writes from FastAPI (Task 20+) may need an
   explicit cast (e.g. `text(...)::"RuleTier"` or a SQLAlchemy `Enum`/`ENUM` type) if a
   "invalid input value for enum" or type-mismatch error surfaces at runtime. Not fixed here
   since the plan explicitly specifies `String`, no runtime DB is wired into backend tests, and
   changing the column type would be a scope change beyond this task's SQL/model-only mandate.
   Flagging for whoever implements Task 20 (subscription creation) and Task 20/21 write paths for
   `Rule.tier`.

## Files Changed

- `frontend/prisma/schema.prisma` (modified)
- `frontend/prisma/migrations/0002_subscription_rule_tier/migration.sql` (new)
- `frontend/prisma/migrations/migration_lock.toml` (new — see Deviations #3)
- `backend/app/models/rule.py` (modified)
- `backend/app/models/subscription.py` (new)
- `backend/app/models/__init__.py` (modified)
- `frontend/app/generated/prisma/**` (regenerated by `prisma generate`; this directory is
  `.gitignore`d — see `frontend/.gitignore` — so it is not part of the commit)

No changes were made to any API routes, UI components, or `seed.ts` — all out of scope per
Task 19's Scope line.
