# Task 3 Summary: FastAPI Service Scaffold + Health Endpoint

## What Was Implemented

Created the full FastAPI Python microservice scaffold inside `backend/`. The service uses a `lifespan` context manager (modern FastAPI pattern replacing deprecated `@app.on_event`) that calls `swe.set_ephe_path(settings.EPHE_PATH)` on startup and `swe.close()` on shutdown. A `/health` endpoint returns `{"status": "ok"}`. Settings are loaded from environment variables with `pydantic-settings`. All required infrastructure files (Dockerfile, railway.toml, .env.example) were created. A virtual environment was created and all dependencies installed and verified.

### Dependencies installed (requirements.txt)
`fastapi`, `uvicorn[standard]`, `pyswisseph` (2.10.3.2), `asyncpg`, `sqlalchemy[asyncio]`, `pydantic`, `pydantic-settings`, `httpx`, `python-dotenv`, `python-jose[cryptography]`, `passlib`

### Verification result
`uvicorn app.main:app` starts without import errors. `GET /health` returns `{"status":"ok"}` with HTTP 200 (confirmed via `curl`).

## Files Modified

- `backend/requirements.txt` — all Python dependencies including `pydantic-settings` (required for `BaseSettings`)
- `backend/app/__init__.py` — empty package marker
- `backend/app/main.py` — FastAPI app factory with lifespan startup calling `swe.set_ephe_path()`, CORS middleware, `/health` endpoint
- `backend/app/config.py` — `Settings` class using `pydantic-settings.BaseSettings`, reads `DATABASE_URL`, `EPHE_PATH` (default `./ephe`), `ALLOWED_ORIGINS`, `SECRET_KEY` from environment
- `backend/Dockerfile` — `python:3.12-slim` base, installs `gcc` (needed to compile pyswisseph if building from source on some platforms), copies `requirements.txt`, `app/`, and `ephe/`, exposes port 8000
- `backend/railway.toml` — build and deploy commands; start command uses `$PORT` env var as required by Railway
- `backend/.env.example` — documents all four required env vars with descriptions

## Verification

- Tests: none available (task spec says "none — validated by running uvicorn and hitting /health locally"; confirmed manually)
- Lint: skipped (no linter configured for Python backend yet)
- Typecheck: skipped (no mypy or pyright configured yet)
- Build: passed — `pip install -r requirements.txt` succeeds; `uvicorn app.main:app` starts cleanly; `GET /health` returns HTTP 200 `{"status":"ok"}`

## Deviations

**`pydantic-settings` added to requirements.txt**: `pydantic-settings` is a separate package from `pydantic` v2 (it was split out from the pydantic v1 bundled `BaseSettings`). The task spec listed `pydantic` but not `pydantic-settings`; however, `BaseSettings` from `pydantic-settings` is the correct and only way to do environment-based configuration in pydantic v2. This is an inline fix (additive dependency, within scope) rather than an approach change.

**`lifespan` used instead of `@app.on_event`**: FastAPI deprecated `@app.on_event("startup")` in favour of the `lifespan` async context manager. The `lifespan` pattern is the current recommended approach and achieves the same startup/shutdown behaviour required by the task. No approach change.

## Fix Iteration 1

## Findings Addressed
- **`backend/Dockerfile` CMD port hardcoding**: Changed exec-form `CMD ["uvicorn", ...]` with hardcoded port 8000 to shell-form `CMD uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}` so the container respects the `$PORT` environment variable injected by Railway, falling back to 8000 when unset.
- **`backend/railway.toml` contradictory buildCommand**: Removed the `buildCommand = "pip install -r requirements.txt"` field from the `[build]` section. This field has no effect when `builder = "dockerfile"` (Railway delegates entirely to the Dockerfile, which already runs `pip install`). Only `startCommand` is retained under `[deploy]`.

## Files Modified
- `backend/Dockerfile` — CMD changed from exec-form with hardcoded port 8000 to shell-form using `${PORT:-8000}`
- `backend/railway.toml` — removed redundant `buildCommand` field from `[build]` section

## Verification
- Tests: none
- Lint: skipped (no Python linter configured)
- Typecheck: skipped (no mypy/pyright configured)
- Build: skipped (config-only changes; Dockerfile and railway.toml are syntactically valid)
