# CoffeeWithAstro — GCP Migration Plan (Vercel + Railway → Google Cloud)

**Budget context:** $10/month credit via Google AI Pro plan. Current spend: Vercel Hobby (free) + Railway (about $5/mo hobby). A like-for-like lift-and-shift will **not** fit in $10/mo unless we use free tiers aggressively and keep scale-to-zero everywhere. This plan has three phases — Phase 1 gets you onto GCP entirely within free tier, Phase 2 is optional AI-side consolidation (Gemini API billing against the same credit), Phase 3 is only if traffic grows beyond free tier.

> **Status (2026-09-05):** Phase 1 is implemented in the repo — see `deploy/gcp/` (bootstrap + deploy scripts, Cloud Build configs) and `deploy/gcp/README.md` for the runbook. The credit figure is now verified: Google AI Pro carries **$10/month in Google Cloud credits** through the Google Developer Program Premium tier ([Google One plans](https://one.google.com/about/google-ai-plans/), [Developer Program pricing](https://developers.google.com/program/plans-and-pricing)). It is a credit against a real billing account, **not** a spending cap — set a budget alert and cap `--max-instances`. Cloud Run's free tier (2M requests, 360k GiB-s, 180k vCPU-s/month, Tier 1 regions incl. `asia-south1`) is confirmed; Cloud SQL and other dollar figures below are still estimates — check the [pricing calculator](https://cloud.google.com/products/calculator) before committing.

---

## 1. Current vs target architecture

| Current (Vercel + Railway) | GCP equivalent | Notes |
|---|---|---|
| Next.js on Vercel | **Cloud Run** (`cwa-frontend`), container built from `frontend/Dockerfile` with `output: "standalone"` | The official Next.js-on-Cloud-Run pattern: `node .next/standalone/server.js`. SSR + route handlers both work. **No middleware** (see bugs.md) so no edge-runtime constraints. Needs `AUTH_TRUST_HOST=true` — Auth.js v5 only auto-trusts the proxy host on Vercel. |
| FastAPI on Railway | **Cloud Run** (service `cwa-backend`) | Existing `backend/Dockerfile` already works; add ephemeris download step (already in Dockerfile). |
| Railway PostgreSQL | **Cloud SQL for PostgreSQL**, smallest shared-core Enterprise instance | Cheapest viable is ~$7–10/mo with storage — this is the budget buster. **Alternative: keep using a free external Postgres** (e.g. current Railway DB during trial, or Neon/Supabase free tier) and point Cloud Run at it. See decision point in §3. |
| Vercel env vars | **Secret Manager** + Cloud Run env vars | `AUTH_SECRET`, `SECRET_KEY`, DB URLs, OAuth secret, admin password hash. Two DB secrets, not one: Prisma needs `postgresql://…?schema=public`, asyncpg rejects that query string and needs `postgresql+asyncpg://…`. |
| Vercel builds (Git integration) | **Cloud Build** — `deploy/gcp/cloudbuild.{frontend,backend}.yaml`, driven by `deploy/gcp/deploy.sh` | Deploy-on-push is not wired up yet; releases are a manual script run. A trigger on `main` can be added later. |
| Railway TCP proxy for DB | Public IP + TLS from Cloud Run (current DB), or **Cloud SQL Auth Proxy** if/when Cloud SQL happens | Nothing to do while the database stays external. |
| Google OAuth redirect URIs | Update authorized redirect URIs in Google Cloud Console | `https://<new-domain>/api/auth/callback/google`. |
| Gemini API (AI features) | **Gemini API key in Secret Manager** (`cwa-gemini-api-key`), unset = deterministic local fallback | Gemini API usage bills as Cloud spend and so draws on the same $10 credit, but the AI Pro subscription's *app* usage is a separate allowance. Confirm in the billing console rather than assuming; the fallback path means an unset key degrades gracefully instead of breaking. |

---

## 2. What maps cleanly, what doesn't

**Clean:**
- Both services are already containerized (Next.js is trivial to containerize with standalone output; FastAPI already has a working Dockerfile).
- Stateless JWT auth chain (AUTH_SECRET/SECRET_KEY) — nothing platform-specific. Copy the values, done.
- Healthchecks exist (`GET /health`) — Cloud Run startup probes can use it.

**Friction points:**
1. **Cloud SQL is the cost problem.** The cheapest Enterprise edition instance is roughly $7–9/mo before storage/IP — that alone eats the whole budget. Decision point below.
2. **Vercel niceties you lose:** preview deployments per PR, zero-config builds, instant rollback UI, `vercel` CLI workflows. Cloud Build + Cloud Run gives you equivalents but more YAML.
3. **Ephemeris files:** already handled in `backend/Dockerfile` (`download_ephe.sh`) — no change.
4. **Nominatim egress:** server-side calls from Cloud Run — free, but keep the 1 req/s Nominatim policy in mind for batch jobs.
5. **Custom domain + TLS:** Cloud Run gives you a `*.run.app` URL with auto-TLS; custom domain via Global external HTTPS LB or Cloud Run domain mapping (cheap, but LB adds ~$1–3/mo if you outgrow domain mapping).
6. **Vercel Analytics/speed insights** (if used) — replaceable by Cloud Monitoring uptime checks.

---

## 3. Decision point: database strategy

| Option | Cost | Pros | Cons |
|---|---|---|---|
| **A. Keep Railway Postgres for now** (Cloud Run → Railway public proxy URL over TLS) | $0 extra (Railway hobby continues) | Zero migration risk, fast Phase 1 | Not actually off Railway; two platforms |
| **B. Cloud SQL Studio/Enterprise 1 vCPU + 10 GB** | ~$7–10/mo | Single platform, real prod DB | Blows the $10 budget alone; backups/IP extra |
| **C. Cloud SQL Enterprise Plus** | >$50/mo | High availability, fast failover | Wrong tier for this project |
| **D. Free-tier Postgres elsewhere (Supabase/Neon free)** | $0 | Fits budget; standard Postgres | Another vendor; connection limits; cold starts |

**Recommendation:** Phase 1 with **Option A** (keep Railway Postgres; migrate compute only). Revisit DB in Phase 3 when traffic justifies Cloud SQL — by then the question is "Cloud SQL vs keep Railway DB," not "fit in $10."

---

## 4. Phase 1 — Compute migration (target: $0–2/mo)

**Services to create:**

```
Project: coffee-with-astro (single GCP project)
├─ Cloud Run service: cwa-frontend   (Next.js, min instances 0, region: asia-south1)
├─ Cloud Run service: cwa-backend    (FastAPI, min instances 0, same region)
├─ Artifact Registry: 1 repo (cwa) holding both frontend/ and backend/ images
├─ Cloud Build: manual `gcloud builds submit` per release (no trigger yet)
├─ Service account: cwa-run (runtime identity, secretAccessor only)
├─ Secret Manager: cwa-auth-secret, cwa-google-client-secret, cwa-database-url,
│                  cwa-database-url-async, cwa-admin-ui-password-hash,
│                  cwa-gemini-api-key (optional)
├─ APIs: run, cloudbuild, artifactregistry, secretmanager
```

**Cost shape (scale-to-zero, min instances = 0):**
- Cloud Run: 2M requests/mo + 360k GiB-s + 180k vCPU-s free (Tier 1 regions, `asia-south1` included); single-user traffic → **$0**
- Artifact Registry: 0.5 GB free → **$0** (prune old tags; two Node/Python images exceed it quickly)
- Cloud Build: 120 build-min/day free on the default machine type → **$0**
- Secret Manager: 6 secrets × ~$0.06 → **<$0.50**
- Egress to Nominatim/Gemini: negligible
- **Estimated total: $0–2/mo** ✅ fits credit

**Steps** — implemented as scripts; see `deploy/gcp/README.md` for the full runbook:

1. `cp deploy/gcp/config.env.example deploy/gcp/config.env` and fill it in.
2. `PROJECT_ID=… ./deploy/gcp/bootstrap.sh` — enables APIs, creates the Artifact Registry repo and the `cwa-run` service account, grants Cloud Build's builder role, and writes secrets (prompted, never echoed, no trailing newline — `SECRET_KEY` and `AUTH_SECRET` share one secret so they cannot drift; docs/bugs.md BUG-002).
3. `./deploy/gcp/deploy.sh` — builds and deploys backend, then frontend, then reconciles the backend's `ALLOWED_ORIGINS` with the frontend URL. The order is forced: Next.js inlines `NEXT_PUBLIC_API_URL` at build time, so the backend URL must exist before the frontend image is built.
4. **Update OAuth:** add `https://<frontend-run-app>/api/auth/callback/google` to the Google web client's authorized redirect URIs (keep Vercel's too during cutover).
5. **Migrations:** `cd frontend && DATABASE_URL='<prod>' npx prisma migrate deploy` — run from a workstation; no migration job runs in-container.
6. **Smoke test** using the recipes in `docs/bugs.md`.
7. **Run in parallel, don't cut over yet (current posture, 2026-09-05):** Vercel and Railway keep auto-deploying from `main`, so the old stack stays warm and current rather than frozen — a rollback is just handing out the old link again. Cloud Run is deployed manually with `deploy.sh` in the meantime. Cutover (DNS / shared link / `mobile/.env`) happens once the `*.run.app` stack has been exercised end to end. Note the two stacks share one Postgres; that is safe because the API is request-driven, but point n8n at one backend, not both.

**Gotchas discovered while implementing this (all handled in the scripts):**
- `AUTH_TRUST_HOST=true` is mandatory on Cloud Run — Auth.js v5 auto-trusts the forwarded host only when it detects Vercel, and otherwise fails every sign-in with `UntrustedHost`.
- The backend cannot reuse the frontend's `DATABASE_URL`: asyncpg chokes on Prisma's `?schema=public`. Hence two secrets.
- `frontend/lib/prisma.ts` throws at import time without `DATABASE_URL`, and `app/layout.tsx` imports it, so `next build` needs the variable *set* — a placeholder suffices, since the root layout's `auth()` call forces dynamic rendering and nothing queries the DB at build time.
- Cloud Build's default (Compute Engine) service account has no default logs bucket, so both build configs set `options.logging: CLOUD_LOGGING_ONLY`.

**Rollback:** Vercel + Railway stay live and keep auto-deploying from `main` until you deliberately retire them, so there is nothing to un-freeze. Cutover is DNS/link-level, reversible in minutes. One code-level dependency to keep in mind: `next.config.ts` sets `output: "standalone"` only when `VERCEL` is unset, so the Cloud Run image build and the Vercel build stay isolated from each other.

---

## 5. Phase 2 — AI consolidation (same $10 credit)

- Switch `GEMINI_API_KEY` provisioning from AI Studio ad-hoc to the same GCP project's billing (Vertex AI or Gemini API with Cloud Billing linked to AI Pro credit — **verify credit eligibility for API spend in the console**).
- Put `GEMINI_API_KEY` into Secret Manager too.
- Benefits: single bill, Gemini usage visible in one place, model naming (`gemini-2.0-flash` default in `backend/app/config.py`) unchanged.

---

## 6. Phase 3 — Only when needed

- Cloud SQL Postgres (Option B) when user data matters enough to consolidate, or Railway hobby expires.
- Min instances = 1 on either service if cold starts hurt (adds ~$5–15/mo each — don't do it on $10).
- Global HTTPS LB + custom domain if `run.app` domain mapping isn't enough.
- Scheduler: Cloud Scheduler → hits an n8n webhook (our `docs/n8n-workflows.json` template already drives the batch flow) — replaces the n8n schedule trigger if you move n8n to GCP too (Cloud Run job or a tiny Compute Engine e2-micro ~$6/mo, or keep n8n on its current host).

---

## 7. Risks & mitigations

| Risk | Mitigation |
|---|---|
| Cold starts (min instances 0) hurt first-hit latency | Acceptable now; revisit with min-instances=1 if users complain (costs money) |
| Next.js on Cloud Run is DIY vs Vercel's turnkey | Standalone output is stable; keep Vercel frozen as rollback |
| SECRET_KEY/AUTH_SECRET drift during migration (BUG-002 recurrence) | Set both from the same Secret Manager value; the n8n deploy workflow's auth-gate check catches the signature (401-on-everything) instantly |
| Gemini credit doesn't cover API spend | Verify in console before Phase 2; fallback: keep `GEMINI_API_KEY` from AI Studio free tier |
| Nominatim rate limits from a cloud IP | Server-side calls unchanged; add 1 req/s throttle in `suggestPlaces`/geocode if batch volumes grow |
| Cloud Run region → DB latency (Railway DB in us/eu) | Pick region near Railway's Postgres region, or migrate DB in Phase 3 |
| The $10 credit is a credit, not a cap — a traffic spike or a loop bills the card | `--max-instances 3` (config.env `MAX_INSTANCES`) plus a Cloud Billing budget alert at $10 |
| Artifact Registry creeps past the 0.5 GB free tier as images accumulate | Every deploy pushes a new SHA-tagged image; delete old tags periodically, or add a cleanup policy on the `cwa` repo |
| Backend URL change silently breaks the frontend | `NEXT_PUBLIC_API_URL` is inlined at build time — always re-run `deploy.sh frontend`, never just `gcloud run services update` |

---

## 8. What NOT to migrate (yet)

- **n8n** — keep where it runs; it only needs HTTPS access to the two services.
- **Domain/DNS** — keep as-is until cutover day.
- **Mobile app** — only `mobile/.env` URLs change (`EXPO_PUBLIC_WEB_API_URL` / `EXPO_PUBLIC_FASTAPI_URL` → `*.run.app`), no code changes.

---

## 9. Success criteria

- [ ] `cwa-frontend` and `cwa-backend` serve production traffic from `*.run.app`
- [ ] `GET /health` 200 on backend; frontend signin/dashboard/chart flow works end-to-end (docs/bugs.md recipes)
- [ ] Google OAuth callback updated and working on the new origin
- [ ] Cloud Billing budget alert set at $10 (the credit does not stop spend on its own)
- [ ] Month-end GCP bill ≤ $2 (Phase 1)
- [ ] Vercel/Railway remain deployable as rollback for ≥2 weeks post-cutover
