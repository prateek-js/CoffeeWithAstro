# Deploying CoffeeWithAstro to Google Cloud

Two Cloud Run services — `cwa-frontend` (Next.js) and `cwa-backend` (FastAPI) —
built by Cloud Build, images in Artifact Registry, secrets in Secret Manager.

## Cost and the Google AI Pro credit

Google AI Pro includes **$10/month in Google Cloud credits** via the Google
Developer Program's Premium tier ([Google One](https://one.google.com/about/google-ai-plans/),
[Developer Program](https://developers.google.com/program/plans-and-pricing)).
Two things to know before you rely on it:

- **It is a credit, not a spending cap.** You still attach a real Cloud Billing
  account, and spend past $10 lands on your card. `MAX_INSTANCES` in
  `config.env` is the guardrail; a [budget alert](https://console.cloud.google.com/billing/budgets)
  at $10 is worth five minutes.
- **The credit is separate from the subscription's Gemini app usage.** Gemini
  *API* calls (`GEMINI_API_KEY`) bill as Cloud spend, so they draw on the same
  $10 — verify eligibility in the billing console rather than assuming.

Cloud Run's monthly free tier (2M requests, 360k GiB-seconds, 180k vCPU-seconds
in Tier 1 regions, `asia-south1` included) covers single-user traffic, so with
`--min-instances 0` on both services the compute bill is effectively $0. What
this deploy does *not* include is a database: see "Database" below.

## Prerequisites

- `gcloud` CLI ([install](https://cloud.google.com/sdk/docs/install)), then
  `gcloud auth login`
- A GCP project with billing enabled
- No local Docker needed — images build in Cloud Build

## First deploy

```bash
cp deploy/gcp/config.env.example deploy/gcp/config.env   # fill in, gitignored
PROJECT_ID=your-project ./deploy/gcp/bootstrap.sh        # APIs, IAM, secrets
./deploy/gcp/deploy.sh                                   # build + deploy both
```

`bootstrap.sh` prompts for the secret values (`AUTH_SECRET`,
`AGENT_TOKEN_SECRET`, `AUTH_GOOGLE_SECRET`, `DATABASE_URL`,
`ADMIN_UI_PASSWORD_HASH`, optional `GEMINI_API_KEY`) and writes them to
Secret Manager. Both scripts are idempotent; re-run `deploy.sh` (optionally
`deploy.sh backend` / `deploy.sh frontend`) for every subsequent release.

Then, once, in the Google Cloud console → APIs & Services → Credentials, on the
**web** OAuth client:

- Authorized redirect URI: `https://<frontend-url>/api/auth/callback/google`
- Authorized JavaScript origin: `https://<frontend-url>`

Keep the Vercel entries in place. Vercel and Railway stay live and keep
auto-deploying from `main` alongside Cloud Run for now, so both origins need to
be valid redirect targets at the same time.

## Running alongside Vercel + Railway

Both stacks are deployed in parallel during the migration. They do not interfere:

- Each frontend talks to its own backend (`NEXT_PUBLIC_API_URL` is baked per
  image / per Vercel env), and each backend allows only its own frontend origin.
- `next.config.ts` sets `output: "standalone"` only when `VERCEL` is unset, so
  the Cloud Run image build and the Vercel build cannot affect each other.
- Push to `main` deploys Vercel + Railway automatically; Cloud Run does not move
  until you run `deploy.sh`. The two can therefore sit at different commits — the
  image tag is `<git-short-sha>-<timestamp>`, so to see which commit Cloud Run is
  actually serving:

  ```bash
  gcloud run services describe cwa-frontend --region asia-south1 \
    --format='value(spec.template.spec.containers[0].image)'
  ```
- They share one database. Safe, because the FastAPI service is request-driven
  (no scheduler; `lifespan` only sets the ephemeris path and pings the DB). Point
  n8n or any scheduled writer at one backend, not both.
- Set `EXTRA_ALLOWED_ORIGINS` in `config.env` to the Vercel origin if you ever
  want the Vercel frontend to call the Cloud Run backend directly.

## Database

The scripts point Cloud Run at whatever `DATABASE_URL` you supply — the existing
Railway/Neon/Supabase instance is fine and is the cheapest path (see
`docs/gcp-migration.md` §3). Cloud SQL's smallest instance costs roughly the
whole $10 credit on its own, so it is deliberately not part of this setup.

Two secrets hold the same database, in two dialects, because the stacks disagree:

| Secret | Consumer | Form |
|---|---|---|
| `cwa-database-url` | Prisma (frontend) | `postgresql://…?schema=public` |
| `cwa-database-url-async` | SQLAlchemy + asyncpg (backend) | `postgresql+asyncpg://…`, no query string |

asyncpg cannot parse Prisma-only parameters such as `?schema=public`, so
`bootstrap.sh` strips the query string when deriving the second value. Sharing
one secret between both services fails at backend startup.

Schema changes are applied from your machine, not from the container:

```bash
cd frontend && DATABASE_URL='<prod url>' npx prisma migrate deploy
```

## Verifying a deploy

```bash
curl "$(gcloud run services describe cwa-backend --region asia-south1 --format='value(status.url)')/health"
```

Expect `{"status":"ok"}`, then walk the sign-in → kundli → chart flow using the
recipes in `docs/bugs.md`. Logs: `gcloud run services logs tail cwa-frontend --region asia-south1`.

Rollback to the previous revision:

```bash
gcloud run services update-traffic cwa-frontend --region asia-south1 --to-revisions=<previous>=100
```

## Things that bite

- **`AUTH_TRUST_HOST=true`** is set by `deploy.sh` on the frontend. Auth.js v5
  auto-trusts the proxy host only when it detects Vercel; without this flag
  every sign-in on Cloud Run fails with `UntrustedHost`.
- **`NEXT_PUBLIC_API_URL` is baked in at build time.** Changing it with
  `gcloud run services update` alone does not fully take effect — rebuild the
  frontend (`deploy.sh frontend`) whenever the backend URL changes.
- **`AUTH_SECRET` and the backend's `SECRET_KEY` must be byte-identical.** Both
  read the single `cwa-auth-secret` secret for that reason; see `docs/bugs.md`
  BUG-002 for what drift looks like (401 on every authenticated call).
- **`AGENT_TOKEN_SECRET` must differ from `AUTH_SECRET`/`SECRET_KEY`.** It signs
  the scoped agent tokens (TASK-053); both the frontend (`lib/agent-token.ts`,
  fails at mint time) and the backend (`app/config.py` validator, refuses to
  boot) enforce the separation in a real deployment.
- **The backend is deliberately public** (`--allow-unauthenticated`): the Expo
  app calls it directly, so it cannot sit behind Cloud Run IAM. Authorization is
  the in-app JWT check. Cloud Run IAM is not a substitute for fixing BUG-003.
- **Cold starts.** `--min-instances 0` keeps the bill at zero and costs a
  1–3 second first hit. `--min-instances 1` removes it and costs real money.

## Not included

- **Deploy-on-push, on the Cloud Run side.** Vercel and Railway still deploy
  themselves on every push to `main`; Cloud Run releases are a manual `deploy.sh`.
  To close the gap, create a Cloud Build trigger on `main` — note that
  `gcloud run deploy --image` preserves existing env vars and secrets, so a
  trigger only needs the build + deploy steps, not the full flag list.
- **Custom domain.** Services answer on `*.run.app`. Cloud Run domain mapping
  or a load balancer can front them later.
- **Mobile.** Only `mobile/.env` changes: point `EXPO_PUBLIC_WEB_API_URL` and
  `EXPO_PUBLIC_FASTAPI_URL` at the new URLs and rebuild with EAS.
