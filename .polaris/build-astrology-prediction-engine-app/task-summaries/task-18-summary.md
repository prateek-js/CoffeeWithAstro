# Task 18 Summary: Deployment Configuration — Vercel + Railway

## What was implemented

Deployment configuration for the final stack state, with no application-code changes:

1. **`frontend/vercel.json`** (CREATE) — `rootDirectory: "frontend"` and
   `buildCommand: "npm run build"`, exactly per the acceptance criterion.
2. **`backend/Dockerfile`** (MODIFY) — added `curl` to the apt packages and a build
   step that `COPY download_ephe.sh ./` and runs it (`./download_ephe.sh ./ephe`) so
   `sepl_18.se1` + `semo_18.se1` are present at `./ephe` in the image. A commented
   `COPY ephe/ ./ephe/` alternative is documented in the file for pre-downloaded
   files. (The old Dockerfile's unconditional `COPY ephe/ ./ephe/` would fail the
   build because only `.gitkeep` is committed.)
3. **`backend/railway.toml`** (MODIFY) — kept `builder = "dockerfile"` and the
   `uvicorn ... --port $PORT` startCommand; added `healthcheckPath = "/health"` and
   `healthcheckTimeout = 100`. NOTE: `buildCommand` was intentionally NOT set —
   with the Dockerfile builder, Railway builds from the Dockerfile natively; adding
   a `buildCommand` here would shadow it.
4. **`backend/download_ephe.sh`** (CREATE, chmod +x) — downloads the official Swiss
   Ephemeris `sepl_18.se1` (main planets, required) and `semo_18.se1` (Moon) from
   `https://raw.githubusercontent.com/aloistr/swisseph/master/ephe/` — the official
   distribution repo that astro.com's FTP archive
   (`https://www.astro.com/ftp/swisseph/ephe/`) now links to (verified: the FTP
   listing page serves a link to `github.com/aloistr/swisseph/tree/master/ephe`).
   Idempotent (skips existing files), override via `EPHE_BASE_URL`/target dir
   argument, hard-fails if `sepl_18.se1` is missing after download (guards against
   silent Moshier fallback degrading chart accuracy).
5. **`README.md`** (root, revised from a title-only stub) — prerequisites; quick
   start for DB/Prisma seeding, backend, frontend, mobile; ephemeris setup step;
   full env-var reference tables for frontend/backend/mobile (see env inventory
   below); Vercel and Railway deployment walkthrough; post-deploy verification
   checklist.

## Environment-variable inventory (source of truth for the README)

- Backend (`backend/app/config.py`, `backend/.env.example`): `DATABASE_URL`
  (asyncpg), `EPHE_PATH` (default `./ephe`), `ALLOWED_ORIGINS`, `SECRET_KEY`
  (must match `AUTH_SECRET`), `GEMINI_API_KEY` (optional; canned fallback),
  `GEMINI_MODEL` (default `gemini-2.0-flash`).
- Frontend (grep of `process.env`, `frontend/.env.example`, `auth.ts`,
  `auth.config.ts`, `lib/backend-token.ts`, `lib/resolve-session.ts`):
  `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `AUTH_SECRET`, `ADMIN_EMAIL`,
  `DATABASE_URL`, `NEXT_PUBLIC_API_URL` (consumed by every `/api/*` proxy route
  and `lib/api.ts`), `AUTH_GOOGLE_IOS_CLIENT_ID`,
  `AUTH_GOOGLE_ANDROID_CLIENT_ID` (mobile-token audience acceptance).
- Mobile (`mobile/.env.example`, `mobile/lib/config.ts`, `mobile/app.json`):
  `EXPO_PUBLIC_WEB_API_URL`, `EXPO_PUBLIC_FASTAPI_URL`,
  `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`,
  `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`. Mobile auth bridge: the Expo app exchanges
  its native Google ID token at the web app's `POST /api/auth/mobile-token`,
  which requires the matching frontend `AUTH_GOOGLE_{IOS,ANDROID}_CLIENT_ID` to
  be set.

## Verification of acceptance criteria

- `vercel.json` rootDirectory + buildCommand: verified by `python3 -m json.tool`
  parse (valid JSON, correct keys/values). PASS.
- Dockerfile runs `download_ephe.sh` during build, files land at `./ephe`
  (`EPHE_PATH` default per `config.py`; `main.py` lifespan calls
  `swe.set_ephe_path(settings.EPHE_PATH)`). PASS (static). Note: `docker build`
  could not be executed — Docker daemon is not running locally ("docker-up"
  check failed). The script itself was executed end-to-end successfully
  (downloaded sepl_18.se1, 484061 bytes, and semo_18.se1, 1304771 bytes, into a
  temp dir; both URLs verified HTTP 200 before wiring them in).
- `railway.toml` defines build (builder=dockerfile) and start commands; TOML
  parses cleanly (`tomli`). Service name: **not discoverable from the repo** —
  no service/project name is committed; documented in a comment in
  `railway.toml` that it must be verified against the Railway dashboard.
- `README.md` documents prerequisites, local dev setup for backend + frontend +
  mobile, all env vars for both services (+ mobile), and the ephemeris setup
  step; cross-checked against `config.py`, both `.env.example` files, the
  `process.env` grep, and `prisma.config.ts` (seed is wired as
  `npx prisma db seed`, not an npm script — README reflects that). PASS.
- `NEXT_PUBLIC_API_URL` documented as the Railway FastAPI URL set in Vercel env
  vars (Deployment → step 2, and the frontend env table). PASS.

## Live-URL criteria — PENDING LIVE DEPLOYMENT (not verified)

- [ ] `GET /health` on the deployed Railway URL returns `{"status": "ok"}`:
      **pending**. Deploy: Railway service from repo, root directory `backend/`,
      env vars per README backend table. Check: `curl https://<railway-domain>/health`.
- [ ] Deployed Next.js frontend on Vercel loads the sign-in page: **pending**.
      Deploy: import repo into Vercel (config picked up from
      `frontend/vercel.json`), set frontend env vars, ensure
      `NEXT_PUBLIC_API_URL` points at the Railway URL, and add the Vercel origin
      to backend `ALLOWED_ORIGINS` + Google OAuth redirect URIs. Check: load
      `/signin` in a browser.

## Deviations from plan

- Chose "Dockerfile runs `download_ephe.sh`" over `COPY ephe/` because the repo
  intentionally does not commit the binary `.se1` files; the COPY alternative is
  preserved as a commented line. (Plan allowed either.)
- Root `README.md` already existed (title-only stub) — revised per dispatch
  guidance rather than blindly created.
- Added `curl` + `COPY download_ephe.sh` to the Dockerfile (needed for the RUN
  step); added `healthcheckPath` to `railway.toml` (enhancement supporting the
  `/health` criterion).
- `buildCommand` not added to `railway.toml` (criterion says "defines build and
  start commands" — builder=dockerfile is the build definition; a literal
  buildCommand would override Dockerfile build behavior on Railway).

## Out-of-scope discoveries

- None.

## Follow-ups

- Execute the post-deploy checklist in README.md once Vercel/Railway services
  exist; mark the two live criteria done.
- Confirm the Railway service name matches the project and note it in
  `railway.toml` (currently commented).
