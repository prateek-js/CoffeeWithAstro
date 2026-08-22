# Task 3 Review — Iteration 1

## Verdict
REQUEST_CHANGES

## Summary
Task 3 creates the FastAPI service scaffold: `main.py`, `config.py`, `requirements.txt`, `Dockerfile`, `railway.toml`, and `.env.example`. All six acceptance criteria are technically met — `/health` returns `{"status": "ok"}` with HTTP 200, startup calls `swe.set_ephe_path(settings.EPHE_PATH)`, the Dockerfile uses `python:3.12-slim` and copies `app/` and `ephe/`, railway.toml sets the correct start command with `$PORT`, and `.env.example` documents all four required vars. However, there are two Important findings: the Dockerfile hard-codes port 8000 in `CMD` while Railway will substitute `$PORT` (which may be a different value at runtime), and `railway.toml` sets `builder = "dockerfile"` alongside a `buildCommand` that duplicates what the Dockerfile already does — the combination is contradictory and likely to cause a Railway build failure. Two extra-scope packages (`python-jose`, `passlib`) were added without being used or noted as intentional forward-placement.

## Verification
- Tests: NOT_RUN — task spec states "none"; no test files exist for this task
- Lint: NOT_RUN — no Python linter configured for the backend yet (confirmed by task summary)
- Typecheck: NOT_RUN — no mypy/pyright configured yet
- Build: NOT_RUN — cannot execute `uvicorn app.main:app` in this review environment; implementer confirmed it starts cleanly in task summary

## Requirements Check

- [x] AC 1: `uvicorn app.main:app` starts without import errors — `app/main.py` imports are clean; `swisseph`, `fastapi`, `pydantic_settings` are all present in `requirements.txt`; no circular imports
- [x] AC 2: `GET /health` returns `{"status": "ok"}` with HTTP 200 — `backend/app/main.py:40-42` defines `@app.get("/health")` returning `{"status": "ok"}`; confirmed by task summary via curl
- [x] AC 3: Startup calls `swe.set_ephe_path(settings.EPHE_PATH)` where `EPHE_PATH` defaults to `./ephe` — `main.py:16` calls this inside the `lifespan` context manager; `config.py:8` sets `EPHE_PATH: str = "./ephe"`
- [x] AC 4: Dockerfile uses `python:3.12-slim`, copies `requirements.txt`, `app/`, and `ephe/`, installs deps, exposes port 8000 — `Dockerfile:1,10,13-14,16` satisfy all sub-criteria; **with caveats noted under Findings**
- [x] AC 5: `railway.toml` sets build command to `pip install -r requirements.txt` and start command to `uvicorn app.main:app --host 0.0.0.0 --port $PORT` — `railway.toml:3,6` match exactly; **with caveats noted under Findings**
- [x] AC 6: `.env.example` documents `DATABASE_URL`, `EPHE_PATH`, `ALLOWED_ORIGINS`, `SECRET_KEY` — all four present at `backend/.env.example:3,7,11,14`

## Findings

### Critical
None.

### Important

- **`backend/Dockerfile:18`**: `CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]` hard-codes port 8000. On Railway, `$PORT` is injected at runtime and is not guaranteed to be 8000. When Railway uses the `railway.toml` `startCommand` (which correctly uses `$PORT`), it overrides the Dockerfile `CMD` — so Railway deployments will work. But any `docker run` invocation without Railway (CI smoke tests, local container testing, Task 18 validation) will use the hardcoded CMD and bind to 8000 regardless of the host `$PORT`. The `EXPOSE 8000` line reinforces this mismatch. The Dockerfile `CMD` should use `$PORT` (via shell form, e.g. `CMD uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}`) to be consistent with the Railway start command and portable outside Railway.

- **`backend/railway.toml:2-3`**: `builder = "dockerfile"` combined with `buildCommand = "pip install -r requirements.txt"` is contradictory. When `builder = "dockerfile"`, Railway builds the image via the Dockerfile (which already runs `pip install -r requirements.txt` at line 11). The `buildCommand` field under `[build]` is only meaningful for the Nixpacks builder — with the Dockerfile builder it is either ignored or causes a conflict, depending on the Railway version. Per Railway docs, `[build].buildCommand` is not a valid key for the Dockerfile builder; the build is entirely controlled by the Dockerfile. This field should be removed to avoid confusion and potential Railway schema validation errors. The task AC requires the build command to be set, but the correct location for a Dockerfile builder is inside the Dockerfile itself (already done).

### Suggestions

- **`backend/requirements.txt:10-11`**: `python-jose[cryptography]` and `passlib` are listed but not imported anywhere in the Task 3 code. Task 11 (JWT verification) is where these belong. Adding them here is forward-placement that inflates the image size unnecessarily. The task summary does not note this as an intentional deviation. These should either be moved to Task 11 or the deviation should be acknowledged.

- **`backend/app/config.py:12-14`**: The `@field_validator("ALLOWED_ORIGINS", mode="before")` method is a no-op — it receives the value and returns it unchanged. It neither validates the format of ALLOWED_ORIGINS nor transforms it. It can be removed without any behavior change. The actual parsing logic is in `get_allowed_origins_list()`.

- **`backend/app/config.py:20-22`**: `class Config` inner class is the pydantic v1 / pydantic-settings v1 style. In pydantic-settings v2, the modern approach is `model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")`. The inner `class Config` still works in v2 for backward compatibility but will produce deprecation warnings in future pydantic-settings releases.

## Deviation Assessment

**`pydantic-settings` added**: Correctly classified as an inline fix. `BaseSettings` requires the `pydantic-settings` package in pydantic v2; listing only `pydantic` would cause an `ImportError`. The deviation is necessary and properly scoped.

**`lifespan` instead of `@app.on_event`**: Correctly classified as no approach change. The `lifespan` async context manager is the current FastAPI-recommended pattern (the `@app.on_event` decorator is deprecated since FastAPI 0.93). The startup/shutdown behavior is identical. No objection.
