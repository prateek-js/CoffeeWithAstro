# Task 18 Review — Deployment Configuration (Vercel + Railway)

Commit: `58d57ff` | Reviewer: adversarial review, iter 1 | Date: 2026-09-01

## Verdict
APPROVE

## Summary
Reviewed commit `58d57ff` (vercel.json, Dockerfile, railway.toml, download_ephe.sh, README.md) against the Task 18 spec in plan.md (~line 496). All engineer claims verified independently. No application-code changes; no secrets committed; ephemeris binaries correctly NOT committed (gitignored, only `.gitkeep` tracked). Two live-URL ACs are honestly marked pending per the plan's own post-deploy testing instruction.

## Verification
- JSON (`frontend/vercel.json`): PASS (`python3 -m json.tool`).
- TOML (`backend/railway.toml`): PASS (parsed via tomllib; keys/values as claimed: builder=dockerfile, startCommand `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, healthcheckPath `/health`, healthcheckTimeout 100, restart policy on_failure x3).
- `bash -n backend/download_ephe.sh`: PASS. Exec bit set in git (mode `100755` confirmed via `git ls-files -s`).
- Script executed live: downloaded `sepl_18.se1` (484,061 bytes) and `semo_18.se1` (1,304,771 bytes) from `raw.githubusercontent.com/aloistr/swisseph/master/ephe/` into a temp dir; second run skipped both (`already present, skipping`) — idempotency confirmed. Hard-fail guard on missing `sepl_18.se1` present (exit 1).
- Binaries in repo: `backend/ephe/` contains only `.gitkeep`; `.gitignore` lines 45–46 ignore `backend/ephe/*.se1` and `*.swe`. Not committed. Correct and documented in both the Dockerfile comment and README.
- Dockerfile read end-to-end: `python:3.12-slim` (pinned minor, no drift risk worth blocking), gcc+curl installed, requirements installed before app copy (cache-friendly), `COPY download_ephe.sh` + `RUN ./download_ephe.sh ./ephe` into `/app` (WORKDIR) matching `EPHE_PATH` default `./ephe` from `app/config.py` and `swe.set_ephe_path` in `app/main.py` lifespan. Old unconditional `COPY ephe/` removed (would have failed: only `.gitkeep` committed). `EXPOSE 8000` + `CMD uvicorn ... --port ${PORT:-8000}` consistent with railway.toml startCommand and Railway's `$PORT`.
- Scope: `git diff 58d57ff^ 58d57ff --name-only` shows only the 5 declared files + task summary. Nothing in `backend/app/` or `frontend/` changed. PASS.
- Secrets: none. No tokens in URLs, no `.env` contents committed. README contains only placeholder examples.

## Requirements Check (plan.md ACs)
- [x] `vercel.json` rootDirectory `frontend` + buildCommand `npm run build` — met, JSON validated.
- [x] Dockerfile runs `download_ephe.sh` at build, files at `./ephe` — met (static verification; `docker build` not run — no Docker daemon locally, same as engineer's claim; script verified end-to-end directly).
- [x] `railway.toml` defines build and start commands; healthcheck added — met. *Deviation noted:* literal `buildCommand` intentionally omitted (builder=dockerfile is the build definition; a buildCommand would shadow/conflict). Service name is not discoverable from the repo; documented in a comment in `railway.toml` and in the summary as a follow-up. Honest, acceptable.
- [x] README documents prerequisites, frontend+backend(+mobile) setup, all env vars, ephemeris step — met; cross-checked against `backend/app/config.py` (DATABASE_URL, EPHE_PATH, ALLOWED_ORIGINS, SECRET_KEY, GEMINI_API_KEY, GEMINI_MODEL), `frontend/.env.example` (AUTH_GOOGLE_ID/SECRET, AUTH_SECRET, ADMIN_EMAIL, DATABASE_URL, NEXT_PUBLIC_API_URL, AUTH_GOOGLE_IOS/ANDROID_CLIENT_ID), `mobile/.env.example` (all EXPO_PUBLIC_*), `mobile/app.json` bundle id `com.coffeewithastro.mobile`, and `frontend/app/api/auth/mobile-token/route.ts` lines 79–80 confirming the mobile-token audience vars.
- [x] Seed command corrected: README says `npx prisma db seed`, matching `prisma.config.ts` seed wiring (no npm script exists).
- [ ] `GET /health` on deployed Railway URL — PENDING (honestly marked; plan says deployment validation is post-deploy). Deploy instructions present.
- [ ] Vercel `/signin` loads — PENDING (honestly marked). Deploy instructions present.
- [x] `NEXT_PUBLIC_API_URL` documented as Railway FastAPI URL in Vercel env vars — README line 117 and Deployment step 2.

## Findings

### Critical
None.

### Important
None.

### Suggestions (non-blocking)
- **backend/Dockerfile** — the ephemeral `gcc` used only to build pyswisseph's C extension stays in the final image; a multi-stage build could slim it. Cosmetic, not part of this task's scope.
- **backend/railway.toml** — the service-name placeholder comment should be resolved when the Railway service is actually created (engineer already lists it as a follow-up).
- **README.md:63-64** — "automatically promoted to the ADMIN role on first sign-in" is asserted without a pointer to where this happens in code; a file reference would help operators debug admin setup. Minor.
- **backend/Dockerfile** — base image `python:3.12-slim` is not digest-pinned; acceptable for this project stage, flag only if supply-chain hardening becomes a requirement.

## Notes for orchestrator
- The two pending live-URL ACs must be closed during finalization (post-deploy checklist in README, lines 176–182).
- Ephemeris binaries are deliberately not committed (documented choice in Dockerfile comment + README section 4); the commented `COPY ephe/` alternative is the escape hatch for offline builds.
