# Admin Panel Runbook — Private Ops Exposure

The `/admin` panel (rules, condition types, categories, users, **Rule
Verification**, **Deployment Hub**) is gated in code by the `ADMIN` role
check only. There is deliberately **no IP-allowlist or VPN middleware** in
the app (human-locked decision, plan.md Amendment 6): if you need the
surface to be unreachable from the public internet, apply one of the
network patterns below at the infrastructure layer.

## 1. Code-level enforcement (current authorization)

The current administrator identity model is documented in
[`admin-operators.md`](admin-operators.md): managed operators plus the
preserved Google ADMIN + shared-credential legacy bootstrap. The network
patterns below are optional infrastructure defense in depth, not a replacement
for those live identity checks.

- `frontend/app/admin/(panel)/layout.tsx`: resolves the current operator
  principal for every protected panel page. The older `frontend/middleware.ts`
  path described in this runbook does not exist in the current checkout.
- `frontend/lib/admin-guard.ts`, `lib/operator-guard.ts` and
  `frontend/app/api/admin/*`: admin proxy and operator-management routes each
  resolve authorization independently rather than inheriting a caller-led role.
- Managed operators have individual normalized logins and credential versions;
  there is no public self-serve provisioning or physical deletion route.
- The legacy shared-credential lockout remains backed by
  `admin_login_failures` (BUG-006, migration `0004`). Managed operator login
  uses the newer namespaced PostgreSQL throttle documented in the operator
  guide, so it is not an in-memory/serverless-instance-only lock.

## 2. Recommended private-network pattern: Vercel/Cloudflare IP allowlist

The frontend is deployed on Vercel. The simplest concrete exposure
restriction is a reverse-proxy allowlist in front of the app. Two options:

### Option A — Vercel Firewall (no code changes)

1. Open the project in the Vercel dashboard → **Settings → Firewall**.
2. Add an **IP Access Rule** (Firewall → Configure → IP rules): allow your
   office/VPN egress IPs (and your own current IP), then add a **System
   Bypass / Block** rule for all other traffic to path prefix `/admin` —
   or, for full lockdown, switch the system bypass to "All requests" and
   allow only the listed IPs.
3. Save and deploy. Verify: from a non-allowlisted network,
   `https://<domain>/admin` must not return the admin page (403/404 from
   the edge, before Next.js runs).

### Option B — Cloudflare (if DNS is proxied through Cloudflare)

1. Point the domain's DNS at Cloudflare and proxy (orange-cloud) it.
2. Create a **WAF custom rule**: `http.request.uri.path contains "/admin"`
   → **Block**, with an exception expression allowing
   `ip.src in {<office-ip> <vpn-ip>}`.
3. Enable **Under Attack / managed challenge** for `/api/admin/*` as a
   second layer.

### Option C — Self-hosted reverse proxy (nginx) for full control

If you move the frontend off Vercel:

```nginx
location /admin {
    allow 203.0.113.10;   # office
    allow 198.51.100.0/24; # VPN pool
    deny all;
    proxy_pass http://127.0.0.1:3000;
}
location /api/admin/ {
    allow 203.0.113.10;
    allow 198.51.100.0/24;
    deny all;
    proxy_pass http://127.0.0.1:3000;
}
```

Reload nginx and verify a non-allowlisted source gets `403 Forbidden`.

## 3. VPN alternative

If the team already runs a VPN (WireGuard/Tailscale), the simplest variant
is to deploy the frontend privately (e.g. a small VM running
`npm run build && npm start` behind nginx with the Option C rules, or a
Tailscale Funnel/proxy restricted to the tailnet) and treat the public
Vercel deployment as a staging surface without `ADMIN_EMAIL` set.

## 4. What NOT to do

- Do not add IP/VPN checks inside the app and treat them as the security
  boundary — the `ADMIN` role check remains the sole code enforcement;
  network controls here are defense-in-depth only.
- Do not commit any real IP addresses of your infrastructure beyond
  documentation examples (`203.0.113.0/24`, `198.51.100.0/24` are reserved
  documentation ranges).
- Do not store provider credentials in the app — the Deployment Hub is
  links + runbooks only.

## 5. Yearly Report: feature flag and credit rate

The Yearly Report (`/dashboard/kundlis/[id]/yearly-report`, backend
`POST /yearly-report`) is operated through one runtime flag and one backend
env var. Nothing else needs configuring.

**Feature flag `yearly_report`** (web only; admin page **Feature Flags**,
`/admin/feature-flags`, group *Features*). Default **Free**. All four modes
are allowed and take effect without a deploy (open clients pick the change
up on their next flag refresh, currently a poll of about a minute):

| Mode | What users see |
|---|---|
| Free | Report available to everyone (still metered by credits, below) |
| Premium | Free-tier users keep the entry and get the upgrade prompt; Premium users and admins use it |
| Disabled | Entry stays visible, page says it is temporarily unavailable (use as a kill switch) |
| Hidden | Birth Chart button and callout disappear; the page shows a not-available notice |

**Credit rate `AI_CREDIT_RATE_YEARLY_REPORT`** (backend env, Railway).
Each report consumes one free question first (the shared allowance,
`AI_FREE_QUESTIONS_LIMIT`, default 10), then tokens at this rate. Default
`1`; a missing, non-numeric, zero or negative value falls back to `1`
(never to free use). It is read on every request, so after changing the
variable the new rate applies as soon as the service restarts with it.
Admins are never charged. The rate is per report, so raise it if reports
cost noticeably more than other AI features.

**Which model answers:** `GEMINI_PREMIUM_MODEL` for Premium users and
admins, `GEMINI_MODEL` for everyone else (both backend env vars, shared
with the other AI features). If `GEMINI_API_KEY` is missing or the
provider is failing, reports still load with the factual timeline and
cards, show an "AI narrative unavailable, you were not charged" banner and
refund the credit, so a provider outage costs users nothing and shows up as
many degraded responses rather than errors.

**Troubleshooting**

| Symptom | Likely cause |
|---|---|
| Every report shows the "AI narrative unavailable" banner | `GEMINI_API_KEY` unset or invalid, or the provider is down; check the Railway logs for `ai_provider:` lines |
| User gets "not enough tokens" | Free allowance used and token balance below the rate (402 `quota_exhausted`); they can buy tokens from the prompt |
| "Year is before this chart's birth year" / "too far ahead" | Year outside birth year .. current year + 5 (422; no credit taken) |
| "This chart has no …" or "… does not cover <year>" (422) | The chart lacks Jaimini, dasha or Moon / Ascendant data for that year; the credit is refunded |
| Entry missing from the Birth Chart page | Flag is Hidden, or its state is still loading |

## 6. Deployment runbook

The env vars, migrations, and health-check runbook content is embedded in
the **Deployment Hub** tab (`/admin/deployment`, source:
`frontend/lib/deployment-targets.ts`) and derived from the root
`README.md`'s Deployment section (Vercel + Railway walkthrough, post-deploy
verification checklist).
