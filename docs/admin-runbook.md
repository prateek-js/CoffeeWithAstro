# Admin Panel Runbook — Private Ops Exposure

The `/admin` panel (rules, condition types, categories, users, **Rule
Verification**, **Deployment Hub**) is gated in code by the `ADMIN` role
check only. There is deliberately **no IP-allowlist or VPN middleware** in
the app (human-locked decision, plan.md Amendment 6): if you need the
surface to be unreachable from the public internet, apply one of the
network patterns below at the infrastructure layer.

## 1. Code-level enforcement (what exists)

- `frontend/middleware.ts`: `/admin/:path*` matcher redirects unauthenticated
  requests to `/signin` and returns 403 for authenticated non-ADMIN sessions.
- `frontend/app/admin/layout.tsx`: defense-in-depth `auth()` + role check.
- `frontend/lib/admin-guard.ts` + `frontend/app/api/admin/*`: every admin
  proxy route independently enforces 401 (no session) / 403 (non-ADMIN) —
  API routes are not covered by the page middleware matcher.
- Admin identity is configured by `ADMIN_EMAIL` in the frontend env; there
  is no self-serve path to ADMIN.
- Failed-password lockout (5 fails / 15 min, 15-min lock) is backed by the
  `admin_login_failures` table (BUG-006, migration `0004`), so the counter
  is shared across Vercel serverless instances — the lockout is as strong
  as the configured numbers, not per-instance.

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

## 5. Deployment runbook

The env vars, migrations, and health-check runbook content is embedded in
the **Deployment Hub** tab (`/admin/deployment`, source:
`frontend/lib/deployment-targets.ts`) and derived from the root
`README.md`'s Deployment section (Vercel + Railway walkthrough, post-deploy
verification checklist) and `reference/admin-scaffold/DEPLOYMENT.md`
(reference-only scaffold covering Railway/Cloud Run/Vercel/EAS).
