# CoffeeWithAstro — GCP Migration Plan (Vercel + Railway → Google Cloud)

**Budget context:** $10/month credit via Google AI Pro plan. Current spend: Vercel Hobby (free) + Railway (about $5/mo hobby). A like-for-like lift-and-shift will **not** fit in $10/mo unless we use free tiers aggressively and keep scale-to-zero everywhere. This plan has three phases — Phase 1 gets you onto GCP entirely within free tier, Phase 2 is optional AI-side consolidation (Gemini API billing against the same credit), Phase 3 is only if traffic grows beyond free tier.

> ⚠️ **Prices below are from training knowledge (stable GCP price points), not live quotes — verify in the [GCP Pricing Calculator](https://cloud.google.com/products/calculator) before committing.** Web search was unavailable while writing this; numbers marked ~ are estimates.

---

## 1. Current vs target architecture

| Current (Vercel + Railway) | GCP equivalent | Notes |
|---|---|---|
| Next.js on Vercel | **Cloud Run** (container via `@cloudflare/next-on-pages`? No — use `opennextjs-cloudflare`? No.) → **Cloud Run with `output: "standalone"` Next.js build** | Next.js on Cloud Run is an official pattern (Dockerfile with `next start`); SSR + API routes both work. **No middleware** (see bugs.md) so no edge-runtime constraints. |
| FastAPI on Railway | **Cloud Run** (service `cwa-backend`) | Existing `backend/Dockerfile` already works; add ephemeris download step (already in Dockerfile). |
| Railway PostgreSQL | **Cloud SQL (Postgres)** — shared-core + **Serverless** or **Cloud SQL Enterprise Network edition... simplest: Cloud SQL Studio edition with 1 vCPU** | Cheapest viable is Cloud SQL (~$7–10/mo with storage) — this is the budget buster. **Alternative: keep using a free external Postgres** (e.g. current Railway DB during trial, or Neon/Supabase free tier) and point Cloud Run at it. See decision point in §3. |
| Vercel env vars | **Secret Manager** + Cloud Run env vars | `AUTH_SECRET`, `SECRET_KEY`, DB URL, Google OAuth IDs. |
| Vercel builds (Git integration) | **Cloud Build** via GitHub App (`cloudbuild.yaml`) | Or Cloud Deploy later. |
| Railway TCP proxy for DB | **Cloud SQL Auth Proxy** (sidecar in Cloud Run) or public IP + sslmode | Cloud Run sidecar connector is the standard secure path. |
| Google OAuth redirect URIs | Update authorized redirect URIs in Google Cloud Console | `https://<new-domain>/api/auth/callback/google`. |
| Gemini API (AI features) | **Gemini API via AI Studio key** — billing ties to the same Google AI Pro credit | The AI Pro plan includes Gemini app usage; **API usage is billed separately via AI Studio** — check whether your $10 credit applies to API spend; historically AI Pro credits do cover Gemini API via Cloud Billing integration. Verify in console. |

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
| **C. Cloud SQL **Enterprise Plus**... skip | >$50/mo | — | Wrong tier for this project |
| **D. Free-tier Postgres elsewhere (Supabase/Neon free)** | $0 | Fits budget; standard Postgres | Another vendor; connection limits; cold starts |

**Recommendation:** Phase 1 with **Option A** (keep Railway Postgres; migrate compute only). Revisit DB in Phase 3 when traffic justifies Cloud SQL — by then the question is "Cloud SQL vs keep Railway DB," not "fit in $10."

---

## 4. Phase 1 — Compute migration (target: $0–2/mo)

**Services to create:**

```
Project: coffee-with-astro (single GCP project)
├─ Cloud Run service: cwa-frontend   (Next.js, 1 instance min 0, region: asia-south1)
├─ Cloud Run service: cwa-backend    (FastAPI, 1 instance min 0, same region)
├─ Artifact Registry: 2 repos (frontend, backend)
├─ Cloud Build: 2 triggers (push to main → build+deploy each)
├─ Secret Manager: auth-secret, db-url, google-oauth secrets
├─ APIs: run, cloudbuild, artifactregistry, secretmanager, sqladmin (later)
```

**Cost shape (scale-to-zero, min instances = 0):**
- Cloud Run: ~2M requests/mo + 360k GiB-sec free; our traffic (single-user now) → **$0**
- Artifact Registry: 0.5 GB free → **$0**
- Cloud Build: 120 build-min/day free → **$0**
- Secret Manager: 6 secrets × ~$0.06 → **<$0.50**
- Egress to Nominatim/Gemini: negligible
- **Estimated total: $0–2/mo** ✅ fits credit

**Steps:**

1. **Enable APIs** in the project: `run.googleapis.com`, `cloudbuild.googleapis.com`, `artifactregistry.googleapis.com`, `secretmanager.googleapis.com`.
2. **Backend first** (simpler, no Next.js quirks):
   ```bash
   gcloud builds submit backend --tag asia-south1-docker.pkg.dev/PROJECT/cwa/backend:latest
   gcloud run deploy cwa-backend --image asia-south1-docker.pkg.dev/PROJECT/cwa/backend:latest \
     --region asia-south1 --allow-unauthenticated --port 8000 \
     --set-env-vars ALLOWED_ORIGINS=https://<frontend-url>,EPHE_PATH=./ephe \
     --set-secrets SECRET_KEY=cwa-secret-key:latest,DATABASE_URL=cwa-db-url:latest
   ```
   Note: `SECRET_KEY` moves from Railway var to Secret Manager; value identical to Vercel `AUTH_SECRET` (see docs/bugs.md BUG-002 for why byte-identical matters).
3. **Frontend:** add `output: "standalone"` to `frontend/next.config.ts`, small Dockerfile (`node:20-alpine`, copy `.next/standalone`, `node .next/standalone/server.js`), same deploy pattern with `NEXT_PUBLIC_API_URL=https://cwa-backend-<hash>-<region>.run.app` and Secret Manager for `AUTH_SECRET`/DB URL.
4. **Update OAuth:** add `https://<frontend-run-app>/api/auth/callback/google` to the Google web client's authorized redirect URIs (keep Vercel's too during cutover).
5. **Update `ALLOWED_ORIGINS`** on backend to the new frontend origin.
6. **Smoke test** using the recipes in `docs/bugs.md`.
7. **Cutover:** point `coffee-with-astro.vercel.app`'s DNS or simply share the new `*.run.app` link; keep Vercel project frozen (not deleted) for instant rollback for two weeks.

**Rollback:** Vercel + Railway stay intact until you delete them. Cutover is DNS/link-level, reversible in minutes.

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
- [ ] Month-end GCP bill ≤ $2 (Phase 1)
- [ ] Vercel/Railway remain deployable as rollback for ≥2 weeks post-cutover
