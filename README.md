# CoffeeWithAstro

An astrology prediction engine: a rules engine over Vedic birth-chart data, with a
Next.js web app, a FastAPI backend, and an Expo (React Native) mobile app.

- **frontend/** — Next.js (App Router) web app: Auth.js Google sign-in, kundli
  management, rule builder, admin surfaces, AI "Barista Astro" chat, coffee-cup
  readings, synastry. Prisma owns the database schema/migrations and seeds
  condition types.
- **backend/** — FastAPI service: Swiss Ephemeris chart calculation, rules
  evaluation engine, daily brew, synastry, AI provider (Google Gemini with a
  deterministic local fallback), subscriptions.
- **mobile/** — Expo app: native Google sign-in (token exchange via the web
  app's `/api/auth/mobile-token`), kundli management, chart viewing.

## Prerequisites

- **Node.js >= 20** and npm (frontend + mobile + Prisma CLI)
- **Python 3.12+** (backend; a 3.12 venv is recommended)
- **PostgreSQL** (local dev or a hosted instance — Railway Postgres works)
- **Google Cloud project** with OAuth credentials (web + native client ids)
- **curl** (for the ephemeris download script)
- Optionally: **Docker** (backend container builds), **Expo CLI** (`npm i -g eas-cli` for device builds)

## Quick start

### 1. Database

Any PostgreSQL instance works. Create one locally (or use Railway/Neon) and note
the connection string.

```bash
# Apply the Prisma schema and seed condition types
cd frontend
npm install
cp .env.example .env          # then edit values (see env reference below)
npx prisma migrate deploy     # or `npx prisma migrate dev` in development
npx prisma db seed            # seeds condition types (configured in prisma.config.ts)
```

### 2. Backend (FastAPI)

```bash
cd backend
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # edit values (see env reference below)
./download_ephe.sh            # REQUIRED: fetch Swiss Ephemeris files into ./ephe
uvicorn app.main:app --reload --port 8000
```

Verify: `curl http://localhost:8000/health` → `{"status": "ok"}`.

### 3. Frontend (Next.js)

```bash
cd frontend
npm install
cp .env.example .env          # edit values (see env reference below)
npm run dev                   # http://localhost:3000
```

Sign in with Google. The account whose email matches `ADMIN_EMAIL` is promoted
to the ADMIN role automatically on first sign-in.

### 4. Swiss Ephemeris files (required for backend)

pyswisseph computes sidereal positions with `FLG_SWIEPH`, which requires the
compressed `.se1` ephemeris files on disk (pointed at by `EPHE_PATH`, default
`./ephe` inside `backend/`). The repo intentionally does **not** commit these
binary files.

```bash
cd backend
./download_ephe.sh            # downloads sepl_18.se1 + semo_18.se1 into ./ephe
```

- Source: the official Swiss Ephemeris distribution
  ([github.com/aloistr/swisseph](https://github.com/aloistr/swisseph), the
  `ephe/` directory — the same archive astro.com's FTP now redirects to).
- `sepl_18.se1` (main planets) is the essential file; `semo_18.se1` covers the
  Moon. Both span 1800 BC–2400 AD.
- For Docker deploys the `Dockerfile` runs `download_ephe.sh` during the image
  build. To ship pre-downloaded files instead, put them in `backend/ephe/` and
  swap the commented `COPY ephe/` line in `backend/Dockerfile`.

### 5. Mobile (Expo)

```bash
cd mobile
npm install
cp .env.example .env          # edit values (see env reference below)
npx expo start
```

Notes:
- On a physical device or Android emulator, `EXPO_PUBLIC_WEB_API_URL` must be
  your machine's LAN IP (or a tunnel), not `localhost`.
- Mobile sign-in uses **native** Google OAuth client ids (one per platform,
  bound to `com.coffeewithastro.mobile` in `mobile/app.json`). The matching
  `AUTH_GOOGLE_IOS_CLIENT_ID` / `AUTH_GOOGLE_ANDROID_CLIENT_ID` must be set on
  the **frontend** so `POST /api/auth/mobile-token` accepts the token audience.
- The mobile app talks to the Next.js web app for auth/kundli CRUD and calls the
  FastAPI backend directly for chart data (`EXPO_PUBLIC_FASTAPI_URL`).

## Environment variables

### frontend/.env (Next.js + Vercel)

| Variable | Required | Description |
|---|---|---|
| `AUTH_GOOGLE_ID` | yes | Google OAuth web client id. Redirect URI: `<origin>/api/auth/callback/google`. |
| `AUTH_GOOGLE_SECRET` | yes | Google OAuth client secret. |
| `AUTH_SECRET` | yes | Auth.js v5 JWT signing secret (`npx auth secret`). **Must match `SECRET_KEY` in backend/.env** — FastAPI verifies the same secret on `Authorization: Bearer` headers. |
| `ADMIN_EMAIL` | yes | Email auto-promoted to the ADMIN role on sign-in. |
| `DATABASE_URL` | yes | PostgreSQL connection string for Prisma (e.g. `postgresql://user:pass@host:5432/db?schema=public`). |
| `NEXT_PUBLIC_API_URL` | yes | Base URL of the **FastAPI backend** (Railway URL in production, e.g. `https://<backend>.up.railway.app`). Consumed by every `/api/*` proxy route and by `frontend/lib/api.ts`. In production set this in the **Vercel** project environment variables. |
| `AUTH_GOOGLE_IOS_CLIENT_ID` | optional | iOS native Google client id; accepted audiences for `POST /api/auth/mobile-token`. Omit to disable mobile sign-in. |
| `AUTH_GOOGLE_ANDROID_CLIENT_ID` | optional | Android native Google client id; same acceptance rule as above. |
| `ADMIN_UI_USERNAME` | yes | Dedicated admin-panel username (Task 44). The `/admin` UI requires a username/password login on top of the ADMIN-role Google session. |
| `ADMIN_UI_PASSWORD_HASH` | yes | **bcrypt hash** of the admin-panel password (Task 44) — never a plaintext password. Generate with: `node -e "console.log(require('bcryptjs').hashSync(process.argv[1], 12))" 'your-password'` (run in `frontend/`). |
| `ADMIN_UI_SESSION_SECRET` | optional | Dedicated secret for the short-lived admin-UI session JWT. Falls back to `AUTH_SECRET` when unset. |

### backend/.env (FastAPI + Railway)

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL URL using the **asyncpg** driver (`postgresql+asyncpg://user:pass@host:5432/db`). |
| `SECRET_KEY` | yes | JWT verification key. **Must equal `AUTH_SECRET`** in frontend/.env. |
| `ALLOWED_ORIGINS` | yes | Comma-separated CORS origins, e.g. `http://localhost:3000,https://<frontend>.vercel.app`. |
| `EPHE_PATH` | no | Swiss Ephemeris directory; defaults to `./ephe` (relative to the backend working directory). |
| `GEMINI_API_KEY` | optional | Google Gemini key for AI features (Barista chat, prediction narrative, coffee-cup reader). Unset → deterministic canned-response fallback. |
| `GEMINI_MODEL` | no | Gemini model id for the free tier; default `gemini-3.5-flash-lite`. |
| `AI_CACHE_ENABLED` | no | Set to `1` to serve repeat AI requests from the `ai_response_cache` table instead of calling Gemini (needs migration `0016`). Off by default. Tuning: `AI_CACHE_FEATURES`, `AI_CACHE_TTL_<FEATURE>_SECONDS` — see `backend/.env.example` and `docs/ai-response-cache-design.md`. |
| `GEMINI_PREMIUM_MODEL` | no | Gemini model id for premium (thinking) features; default `gemini-3.1-pro-preview`. |

### mobile/.env (Expo)

| Variable | Required | Description |
|---|---|---|
| `EXPO_PUBLIC_WEB_API_URL` | yes | Next.js web app base URL (auth token exchange + kundli CRUD). LAN IP for devices. |
| `EXPO_PUBLIC_FASTAPI_URL` | yes | FastAPI base URL (chart data, called directly). |
| `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | if building iOS | Native iOS Google client id bound to `com.coffeewithastro.mobile`. |
| `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` | if building Android | Native Android Google client id, same binding. |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | no | Web client id, only for `expo start --web` development. |

## Deployment

Three deploy targets are live at once during the Cloud Run migration:

| Target | Trigger | Serves |
|---|---|---|
| Cloud Run (`cwa-frontend` + `cwa-backend`) | manual — `./deploy/gcp/deploy.sh` | the new stack |
| Vercel (frontend) | auto on push to `main` | the current stack |
| Railway (backend) | auto on push to `main` | the current stack |

The two stacks are self-contained — each frontend points at its own backend via
`NEXT_PUBLIC_API_URL` — but they share one PostgreSQL database. That is safe
because the FastAPI service is entirely request-driven (no scheduler, no
background jobs; its `lifespan` hook only sets the ephemeris path and pings the
DB). Anything external that writes on a schedule — n8n, Cloud Scheduler — should
point at one backend, not both.

### Google Cloud (Cloud Run) — primary

Both services run on Cloud Run: `cwa-frontend` (Next.js standalone image) and
`cwa-backend` (the existing FastAPI image), built by Cloud Build, with secrets in
Secret Manager.

```bash
cp deploy/gcp/config.env.example deploy/gcp/config.env   # fill in, gitignored
PROJECT_ID=your-project ./deploy/gcp/bootstrap.sh        # APIs, IAM, secrets
./deploy/gcp/deploy.sh                                   # build + deploy both
```

Full runbook, cost notes (the Google AI Pro plan's $10/month Cloud credit), and
the gotchas that differ from Vercel — `AUTH_TRUST_HOST=true`, the two database
URL forms, `NEXT_PUBLIC_API_URL` being baked in at build time — are in
[deploy/gcp/README.md](deploy/gcp/README.md). Migration rationale and phasing:
[docs/gcp-migration.md](docs/gcp-migration.md).

### Frontend — Vercel (live in parallel, and the rollback)

`frontend/vercel.json` pins the framework preset and build command:

```json
{ "framework": "nextjs", "buildCommand": "npm run build" }
```

The `framework` key is load-bearing: the project was created with the preset
"Other", so Vercel ran `next build` but packaged nothing (`output: []`) and every
route 404'd. The root directory (`frontend/`) is a project setting in the Vercel
dashboard, not a `vercel.json` key. `next.config.ts` skips `output: "standalone"`
when `VERCEL` is set, so the Cloud Run build config cannot affect this path.

1. Import the repository into Vercel.
2. Set the env vars from the **frontend** table above in the Vercel project
   settings — in particular `NEXT_PUBLIC_API_URL` must be the deployed
   **Railway FastAPI URL** (e.g. `https://<backend-service>.up.railway.app`).
3. Add the Vercel production URL (and preview URLs as needed) to the backend's
   `ALLOWED_ORIGINS`.
4. In the Google Cloud console, add `<vercel-origin>/api/auth/callback/google`
   to the web OAuth client's authorized redirect URIs.

### Backend — Railway (live in parallel, and the rollback)

Railway builds from `backend/Dockerfile` (builder = `dockerfile` per
`railway.toml`) and starts with
`uvicorn app.main:app --host 0.0.0.0 --port $PORT`. `/health` is configured as
the deploy healthcheck endpoint.

1. Create a Railway service pointed at the repo, root directory `backend/`.
2. Set the env vars from the **backend** table above in the Railway service.
3. The ephemeris files are downloaded automatically during the Docker build
   (`download_ephe.sh`) — no manual step needed.
4. After deploy, check `GET /health` on the Railway domain returns
   `{"status": "ok"}`.

## Verification checklist (post-deploy)

- [ ] Backend: `curl https://<backend-url>/health` → `{"status": "ok"}`
      (Cloud Run: `gcloud run services describe cwa-backend --region <region> --format='value(status.url)'`)
- [ ] Frontend: the sign-in page (`/signin`) loads without errors
- [ ] Web sign-in works end-to-end; the `ADMIN_EMAIL` account sees `/admin`
- [ ] Mobile app can sign in and fetch a chart against the deployed URLs
