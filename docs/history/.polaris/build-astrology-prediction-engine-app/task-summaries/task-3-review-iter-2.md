# Task 3 Review — Iteration 2

## Verdict
APPROVE

## Summary
This is a targeted re-review of the fix commit (`58120c3`) for Task 3. Only two files changed — `backend/Dockerfile` (line 18) and `backend/railway.toml` (line 3 removed). Both findings from iter-1 are directly addressed: the Dockerfile CMD now uses shell form with `${PORT:-8000}`, and the contradictory `buildCommand` field has been removed from `railway.toml`. No regressions were introduced and all previously passing acceptance criteria remain intact.

## Verification
- Tests: NOT_RUN — task spec states "none"; no test files exist for this task
- Lint: NOT_RUN — no Python linter configured for the backend yet
- Typecheck: NOT_RUN — no mypy/pyright configured yet
- Build: NOT_RUN — config-only change to two infrastructure files; Dockerfile and railway.toml are syntactically valid as read; no runnable code changed

## Requirements Check

Checking only the two ACs directly affected by the fixes:

- [x] AC 4 (Dockerfile): `backend/Dockerfile:18` — `CMD uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}` now uses shell form; `${PORT:-8000}` expands the environment variable at container start time, falling back to 8000 when `$PORT` is unset. This is consistent with the Railway start command and correct for standalone `docker run` invocations.

- [x] AC 5 (railway.toml): `backend/railway.toml` — `[build]` section now contains only `builder = "dockerfile"`. The `buildCommand = "pip install -r requirements.txt"` line has been removed. With `builder = "dockerfile"`, Railway delegates the entire build to the Dockerfile (`RUN pip install --no-cache-dir -r requirements.txt` at line 11); no `buildCommand` override is needed or valid. `[deploy].startCommand` still correctly specifies `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.

All other ACs (AC 1–3, AC 6) were passing in iter-1 and no code touching those paths was modified in this commit.

## Findings

### Critical
None.

### Important
None — both iter-1 Important findings are resolved:

- **`backend/Dockerfile:18` [RESOLVED]**: CMD is now shell form `CMD uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}`. The `${PORT:-8000}` default-value expansion is syntactically correct for `/bin/sh` shell form in Docker. Railway's injected `$PORT` will be respected; non-Railway invocations fall back cleanly to 8000.

- **`backend/railway.toml:3` [RESOLVED]**: `buildCommand` line removed. The `[build]` section is now minimal and unambiguous — only `builder = "dockerfile"` remains, which is the correct and sufficient declaration for a Dockerfile-based Railway service.

### Suggestions
The iter-1 suggestions carry over unchanged (not blocking, not re-raised as findings here since they were non-blocking in iter-1):

- **`backend/requirements.txt:10-11`**: `python-jose[cryptography]` and `passlib` remain listed but unused in Task 3 code. These belong in Task 11. Not a blocker, but worth cleaning up when Task 11 lands.

- **`backend/app/config.py`**: The no-op `@field_validator` and the pydantic v1-style inner `class Config` carry over from iter-1. Neither was changed in this fix commit (they were Suggestions, not Important findings). Still non-blocking.
