# Task 4 Summary: FastAPI Database Layer — SQLAlchemy Models + Async Session

## What Was Implemented

Added the full SQLAlchemy 2.0 async database layer to the FastAPI service. This includes:

- **`backend/app/database.py`**: Async engine built with `create_async_engine` using the `postgresql+asyncpg://` driver scheme (auto-converted from a plain `postgresql://` URL if needed). `async_sessionmaker` produces `AsyncSession` instances. A `Base` declarative base class is shared by all models. `get_db()` is a FastAPI dependency that yields an `AsyncSession` and guarantees closure. Engine and session factory are `None` when `DATABASE_URL` is empty, preventing import-time errors with no config.

- **`backend/app/models/__init__.py`**: Package marker that imports all five model classes so they are registered in `Base.metadata` when the package is imported.

- **`backend/app/models/kundli.py`**: `Kundli` ORM class mapping to the `kundlis` table. All Prisma camelCase column names preserved (`userId`, `dateOfBirth`, `timeOfBirth`, `placeOfBirth`, `createdAt`, `updatedAt`). Python attributes use snake_case via SQLAlchemy's column-name argument. Has a `chart_caches` relationship with cascade delete.

- **`backend/app/models/chart_cache.py`**: `ChartCache` ORM class mapping to `chart_cache`. `chartData` stored as PostgreSQL `JSONB`. `UniqueConstraint` on `(kundliId, houseSystem, cacheDate)` matching the Prisma `@@unique` directive. FK to `kundlis.id` with `CASCADE` delete.

- **`backend/app/models/condition_type.py`**: `ConditionType` ORM class mapping to `condition_types`. `paramSchema` stored as `JSONB`. `slug` has a unique index.

- **`backend/app/models/category.py`**: `Category` ORM class mapping to `categories`. `slug` unique index. Has `rules` relationship back-populated from `Rule`.

- **`backend/app/models/rule.py`**: `Rule` ORM class mapping to `rules`. `conditionTree` stored as `JSONB` (the GIN index is in the migration SQL, not in ORM metadata — Prisma owns that). All camelCase column names preserved (`userId`, `categoryId`, `conditionTree`, `isAdminRule`, `createdAt`, `updatedAt`). Nullable FK `categoryId` → `categories.id` with `SET NULL` delete. `category` relationship back to `Category`.

- **`backend/app/main.py` (modified)**: Added `_check_db_connectivity()` async helper that issues `SELECT 1` on startup. Called from the `lifespan` context manager. Logs a warning (not an error) when `DATABASE_URL` is absent or the DB is unreachable; the service continues starting without crashing. `engine` and `text` are imported from the database and SQLAlchemy modules.

## Files Modified

- `backend/app/database.py` — created: async engine, session factory, `Base`, `get_db()` dependency
- `backend/app/models/__init__.py` — created: package marker, imports all models
- `backend/app/models/kundli.py` — created: `Kundli` SQLAlchemy model
- `backend/app/models/rule.py` — created: `Rule` SQLAlchemy model with JSONB `conditionTree`
- `backend/app/models/condition_type.py` — created: `ConditionType` SQLAlchemy model
- `backend/app/models/category.py` — created: `Category` SQLAlchemy model
- `backend/app/models/chart_cache.py` — created: `ChartCache` SQLAlchemy model with unique constraint
- `backend/app/main.py` — modified: added `_check_db_connectivity()` and wired it into `lifespan`

## Verification

- Tests: none available (task spec says "none — validated by starting the service and confirming startup log")
- Lint: skipped (no Python linter configured)
- Typecheck: skipped (no mypy/pyright configured)
- Build: passed — `python -c "from app.main import app"` from `backend/` succeeds with `Import OK`
- Startup DB check: confirmed logs `DATABASE_URL is not configured — skipping DB connectivity check` and does not raise when no `DATABASE_URL` is set

Column name verification: all five tables confirmed to expose camelCase DB column names matching the Prisma schema exactly (`userId`, `dateOfBirth`, `timeOfBirth`, `placeOfBirth`, `kundliId`, `houseSystem`, `cacheDate`, `chartData`, `createdAt`, `updatedAt`, `categoryId`, `conditionTree`, `isAdminRule`, `paramSchema`, `createdBy`).

## Deviations

**Python 3.9 — `X | None` union syntax not supported**: The virtual environment runs Python 3.9.6. The `float | None` and `str | None` union syntax (PEP 604) is only valid at runtime in Python 3.10+. Fixed inline by adding `from __future__ import annotations` (makes all annotations lazy strings) and importing `Optional` from `typing` for the affected `Mapped[Optional[...]]` annotations in `kundli.py` and `rule.py`. No approach change.

**`Double` column type for latitude/longitude**: Prisma uses `Float` which maps to PostgreSQL `float8` (double precision). SQLAlchemy's `Double` type (added in 2.0) maps to `DOUBLE PRECISION` directly, which is the correct equivalent. `sqlalchemy.Float` without precision would map to `REAL` (float4) on some dialects. This is more precise, not a change in behaviour.
