# Connecting an AI agent to CoffeeWithAstro (MCP + OAuth login)

> **Status:** built and deployed (TASK-053, Phases 1-4). **Not yet verified with a real MCP
> client** (Claude Desktop, ChatGPT, MCP Inspector) - see [Known gaps](#known-gaps).
> Last updated: 2026-11-07.

A user can connect their own AI agent to their CoffeeWithAstro account. The agent signs in
through the normal Google login, the user approves a short list of permissions, and the agent can
then read the user's saved charts and ask the astrologer questions, spending the user's own
credits under a daily cap.

Contents: [Overview](#overview) - [For users](#for-users-connect-an-agent) -
[What the agent can do](#what-the-agent-can-do) - [How the login works](#how-the-login-works) -
[Try it by hand](#try-the-flow-by-hand-curl) - [Limits](#limits-and-lifetimes) -
[Operator setup](#operator-setup-and-deploy-checklist) - [Troubleshooting](#troubleshooting) -
[Known gaps](#known-gaps) - [Source map](#source-map)

---

## Overview

Two services take part. Placeholders used below: `<FRONTEND_URL>` is the public URL of the Next.js
web app; `<BACKEND_URL>` is the FastAPI service (production today:
`https://coffeewithastro-production.up.railway.app`).

| Piece | Lives in | URL |
|---|---|---|
| MCP server (Streamable HTTP) | backend | `<BACKEND_URL>/mcp` |
| REST agent API | backend | `<BACKEND_URL>/agent/v1/...` |
| OAuth 2.1 authorization server | frontend | `<FRONTEND_URL>/oauth/...` |
| Discovery documents | frontend | `<FRONTEND_URL>/.well-known/oauth-authorization-server` and `/.well-known/oauth-protected-resource` |
| "Connected apps" page (view / revoke) | frontend | `<FRONTEND_URL>/dashboard/connected-apps` |

**The MCP URL a user pastes into their agent is `<BACKEND_URL>/mcp`.** Everything else is
discovered automatically by the agent.

```
 Agent (MCP client)                  Backend (/mcp)              Frontend (OAuth server + Google)
        |  POST /mcp (no token)           |                                  |
        |-------------------------------->|                                  |
        |  401 + WWW-Authenticate:        |                                  |
        |  resource_metadata=<FRONTEND>/.well-known/oauth-protected-resource |
        |<--------------------------------|                                  |
        |  GET .well-known/oauth-protected-resource, then ...authorization-server
        |------------------------------------------------------------------->|
        |  POST /oauth/register  (client registers itself)                   |
        |------------------------------------------------------------------->|
        |  open browser -> /oauth/authorize (PKCE) -> Google sign-in -> consent
        |  user clicks "Allow access"  -> redirect back with ?code=...       |
        |  POST /oauth/token  (code + PKCE verifier)                         |
        |------------------------------------------------------------------->|
        |  access token (1 h) + refresh token (30 d)                         |
        |<-------------------------------------------------------------------|
        |  POST /mcp  Authorization: Bearer <access token>                   |
        |-------------------------------->|  checks token + live grant       |
        |  tool results                   |                                  |
        |<--------------------------------|                                  |
```

---

## For users: connect an agent

You need a CoffeeWithAstro account (Google sign-in) and an AI app that supports remote MCP
servers with sign-in.

1. In your AI app, find the option to **add a custom / remote MCP server (connector)**. The menu
   name differs by app.
2. Enter the server URL: **`<BACKEND_URL>/mcp`**. Leave any "client ID" or "client secret" fields
   empty - the app registers itself.
3. The app opens your browser at CoffeeWithAstro. **Sign in with Google** if asked.
4. You see a **consent screen** with:
   - the app's name (self-declared, so check it),
   - **"After approving you will be sent to `<host>`"** - make sure this is the app you expect,
   - the permissions requested, in plain words,
   - a note that AI questions the app asks use your credits and that each connection has a daily
     credit limit (resets 00:00 UTC).
5. Click **Allow access** (or **Deny**). You are returned to your AI app, now connected.
6. Try: *"List my CoffeeWithAstro charts"*, then *"Check my credit balance"*.

**Manage or remove access any time:** open **Dashboard -> Connected apps**
(`<FRONTEND_URL>/dashboard/connected-apps`) and click **Revoke**. The app loses access
immediately - its next request fails, even if it still holds an unexpired token.

### Permissions (scopes)

| Scope | Shown to the user as | Allows |
|---|---|---|
| `chat` | Ask the AI astrologer questions on your behalf | `ask_astrologer` |
| `charts:read` | See the birth charts you have saved | `list_charts`, `get_chart` |
| `readings:read` | See your saved readings | `jaimini_reading`, `prediction`, `transit_forecast` |

An agent only ever acts for the one user who approved it, and only on that user's own charts.

---

## What the agent can do

Seven tools. Each tool description tells the agent its cost, so it can budget.

| Tool | Scope | Cost | Notes |
|---|---|---|---|
| `list_charts` | `charts:read` | Free | id, name, birth date, birth place |
| `get_chart` | `charts:read` | Free | Full computed chart, own chart only |
| `ask_astrologer` | `chat` | 1 credit | Optional `kundli_id`, `persona`, `history`. Chatting about a specific saved chart is **premium-only** for the user. Instant mode only |
| `jaimini_reading` | `readings:read` | 1 credit | One Jaimini life reading for a chart |
| `prediction` | `readings:read` | 1 credit | 12-month transit narrative + Sade Sati. Needs `category`, optional `question` |
| `transit_forecast` | `readings:read` | Free | Sign ingresses and Sade Sati analysis (pure ephemeris) |
| `get_credit_balance` | any | Free | Free questions left, token balance, today's cap state. Never charges |

Rates come from the app's per-feature credit rates (default 1 each). The same operations are also
available over REST under `/agent/v1/` for non-MCP clients (chat, charts, and the three readings).

**Credit rules.** A paid call first uses the user's free-question allowance, then their token
balance. It also counts toward the connection's **daily credit cap**. If the AI call fails, both
charges are refunded.

**Errors** come back as MCP tool errors (`isError: true`) with a stable code in the JSON text:
`cap_reached`, `quota_exhausted`, `premium_required`, `rate_limited`, `not_found`, `forbidden`,
`not_authenticated`, `internal_error`. No stack traces or internals are included.

---

## How the login works

Standards used: OAuth 2.1 authorization code flow with **PKCE (S256 only)**, dynamic client
registration (RFC 7591), authorization-server metadata (RFC 8414), protected-resource metadata
(RFC 9728), and the MCP authorization spec.

1. **Challenge.** The agent calls `POST <BACKEND_URL>/mcp` with no token. The backend answers
   **401** with
   `WWW-Authenticate: Bearer resource_metadata="<FRONTEND_URL>/.well-known/oauth-protected-resource"`.
   (This URL comes from the backend setting `PUBLIC_FRONTEND_BASE_URL`.)
2. **Discovery.** The agent fetches that document (it names the resource and the authorization
   server), then `<FRONTEND_URL>/.well-known/oauth-authorization-server`, which lists the
   `authorization_endpoint`, `token_endpoint`, `registration_endpoint`, supported scopes, and
   `code_challenge_methods_supported: ["S256"]`.
3. **Registration.** The agent registers itself: `POST /oauth/register` with `client_name` and
   exact `redirect_uris`. Registration is **open (no sign-in)** because agents have no browser
   session at this point. Redirect URIs must be `https://`, or `http://` on `localhost`,
   `127.0.0.1` or `[::1]`; no query string or fragment; at most 10 URIs. The agent gets a
   `client_id` (public client, no secret). Registered clients can do nothing until a user approves
   them. Rate limit: 10 registrations per minute per IP.
4. **Authorize.** The agent opens `<FRONTEND_URL>/oauth/authorize` in the user's browser with
   `response_type=code`, `client_id`, the exact `redirect_uri`, `scope`, `state`,
   `code_challenge` and `code_challenge_method=S256`. If the user is not signed in they go through
   **Google sign-in**, then return to the same authorize request.
5. **Consent.** The user sees the consent screen (see above) and chooses **Allow access** or
   **Deny**. Approving creates a single-use authorization code (valid 60 seconds) and redirects
   to the agent's `redirect_uri` with `code` and `state`. Denying redirects with
   `error=access_denied`.
6. **Token exchange.** The agent calls `POST /oauth/token` with
   `grant_type=authorization_code`, the `code`, `redirect_uri`, `client_id` and the PKCE
   `code_verifier` (form-encoded or JSON). It receives an **access token** (1 hour), a **refresh
   token** (30 days) and the granted `scope`. This is also when the **grant** is created - the
   record that links the user, the app and the permissions.
7. **Use.** The agent calls `POST <BACKEND_URL>/mcp` with `Authorization: Bearer <access token>`.
   On **every request** the backend verifies the token and re-reads the grant. A revoked grant, or
   a token wider than its grant, is rejected at once. Each tool then checks its own scope.
8. **Refresh.** Before the access token expires, the agent calls `POST /oauth/token` with
   `grant_type=refresh_token`. Refresh tokens are **single-use**: each refresh returns a new
   pair. Presenting an already-used refresh token is treated as theft and **revokes the whole
   grant**.
9. **Revoke.** The user clicks Revoke on **Connected apps**; the grant is marked revoked and its
   refresh tokens are killed. The next MCP request from that app returns 401.

### Security properties worth knowing

- PKCE is mandatory and only S256 is accepted; no implicit or password flows.
- The redirect URI must **exactly** match a registered one; the consent page shows the real
  destination host so a spoofed app name is visible.
- Authorization codes and refresh tokens are stored only as SHA-256 hashes.
- Replaying a used authorization code revokes the grant it created.
- Agent tokens are a **different token type** from web/mobile tokens: separate signing key
  (`AGENT_TOKEN_SECRET`), audience `cwa-agent`. A web/mobile token is rejected by `/mcp` and
  `/agent/v1`, and an agent token is rejected by the app's own routes.
- Agents act with no admin rights and only on the approving user's charts.

---

## Try the flow by hand (curl)

For operators testing a deployment. Replace the placeholders. These are **HTTP examples,
not a verbatim production transcript**. A separate synthetic-integration browser plus
Python MCP SDK flow was completed on 2026-12-31; see the verified-production section below.
Never put real credentials, callback codes, verifiers or bearer responses in chat, documentation,
logs or screenshots.

```bash
FE="<FRONTEND_URL>"; BE="<BACKEND_URL>"

# 0) The 401 challenge (also proves the backend setting is right)
curl -si -X POST "$BE/mcp" -H 'Content-Type: application/json' -d '{}' | grep -i -E '^HTTP|www-authenticate'
#   expect: 401 and resource_metadata="$FE/.well-known/oauth-protected-resource"

# 1) Discovery
curl -s "$FE/.well-known/oauth-protected-resource"
curl -s "$FE/.well-known/oauth-authorization-server"

# 2) Register a test client (loopback redirect)
curl -s -X POST "$FE/oauth/register" -H 'Content-Type: application/json' \
  -d '{"client_name":"Manual test client","redirect_uris":["http://localhost:8765/callback"]}'
#   -> note the "client_id"

# 3) PKCE pair
VERIFIER=$(openssl rand -base64 48 | tr -d '=+/\n' | cut -c1-64)
CHALLENGE=$(printf '%s' "$VERIFIER" | openssl dgst -sha256 -binary | openssl base64 -A | tr '+/' '-_' | tr -d '=')

# 4) Open this URL in a browser, sign in, click "Allow access".
#    Prefer a loopback listener that immediately removes the callback query and
#    exchanges the single-use code in memory. Do not copy the callback code or
#    token response bodies into chats, logs or durable artifacts; documents may
#    show only redacted/non-sensitive status and scope evidence.
echo "$FE/oauth/authorize?response_type=code&client_id=CLIENT_ID&redirect_uri=http%3A%2F%2Flocalhost%3A8765%2Fcallback&scope=chat%20charts%3Aread%20readings%3Aread&state=abc&code_challenge=$CHALLENGE&code_challenge_method=S256"

# 5) Exchange the code within 60 seconds
curl -s -X POST "$FE/oauth/token" \
  -d grant_type=authorization_code -d code=CODE -d client_id=CLIENT_ID \
  -d redirect_uri=http://localhost:8765/callback -d code_verifier="$VERIFIER"
#   -> access_token, refresh_token, expires_in, scope

# 6) Call the MCP server
ACCESS="<access_token>"
curl -s -X POST "$BE/mcp" -H "Authorization: Bearer $ACCESS" \
  -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'

curl -s -X POST "$BE/mcp" -H "Authorization: Bearer $ACCESS" \
  -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"get_credit_balance","arguments":{}}}'

# 7) Refresh (single-use; keep the NEW refresh token it returns)
curl -s -X POST "$FE/oauth/token" -d grant_type=refresh_token -d refresh_token=REFRESH -d client_id=CLIENT_ID
```

The server runs in **stateless** mode, so each request stands alone; no session id is needed.
Beware: step 6 `tools/call` of a paid tool spends real credits of the signed-in user.

---

## Limits and lifetimes

| Item | Value | Where to change |
|---|---|---|
| Authorization code | 60 seconds, single use | `AUTH_CODE_TTL_SECONDS` in `frontend/lib/oauth-token.ts` |
| Access token | 1 hour | `ACCESS_TOKEN_TTL_SECONDS` (frontend) and `AGENT_TOKEN_TTL_SECONDS` (backend) |
| Refresh token | 30 days, single use, rotating | `REFRESH_TOKEN_TTL_DAYS` in `frontend/lib/oauth-token.ts` |
| Daily credit cap per connection | **5 credits/day** default, resets 00:00 UTC | env `AGENT_DEFAULT_DAILY_CREDIT_CAP` (backend); a grant's own `dailyCreditCap` overrides it |
| Request rate per connection | 30 requests/minute (tool calls and REST) | env `AGENT_RATE_LIMIT_PER_MINUTE` (backend) |
| Client registrations | 10/minute per IP | `frontend/app/oauth/register/route.ts` |
| Credit cost per tool | 1 each by default | env `AI_CREDIT_RATE_*` (backend) |

---

## Operator setup and deploy checklist

**Backend (Railway)** - environment variables:

| Variable | Required | Notes |
|---|---|---|
| `SECRET_KEY` | yes | Must equal the frontend `AUTH_SECRET` (existing) |
| `AGENT_TOKEN_SECRET` | **yes** | Long random value, **different from `SECRET_KEY`**, **identical to the frontend's**. The backend refuses to boot in a deployment without it |
| `PUBLIC_FRONTEND_BASE_URL` | **yes in production** | Public frontend URL, no trailing slash. Defaults to `http://localhost:3000`, which makes the 401 challenge point agents at localhost |
| `DATABASE_URL`, `CHART_PAYLOAD_KEY` | yes | Existing |
| `AGENT_DEFAULT_DAILY_CREDIT_CAP`, `AGENT_RATE_LIMIT_PER_MINUTE`, `AI_CREDIT_RATE_*` | optional | See limits above |

**Frontend (Vercel / Cloud Run):**

| Variable | Notes |
|---|---|
| `AGENT_TOKEN_SECRET` | Same value as the backend. Used to sign access tokens at `/oauth/token`. Minting fails closed if unset in a deployment |
| `NEXT_PUBLIC_API_URL` | Backend origin. It is advertised as the `resource` in the protected-resource document, and must match the MCP URL users enter |
| `AUTH_SECRET`, Google OAuth ids/secrets, `DATABASE_URL` | Existing |

On GCP, `deploy/gcp/bootstrap.sh` and `deploy.sh` already create and mount `AGENT_TOKEN_SECRET` as
the secret `cwa-agent-token-secret` for both services.

**Database migrations:** `0013_agent_grants`, `0014_oauth_authorization_server`,
`0015_agent_daily_usage`. The frontend build runs `prisma migrate deploy`; since 2026-11-07 it
**fails the build** on any error except an unreachable database. The Railway backend never runs
migrations. Confirm they applied:

```sql
SELECT migration_name, finished_at IS NOT NULL AS applied FROM _prisma_migrations ORDER BY started_at DESC LIMIT 6;
SELECT table_name FROM information_schema.tables WHERE table_schema='public'
  AND table_name IN ('agent_grants','oauth_clients','oauth_auth_codes','oauth_refresh_tokens','agent_daily_usage');
```

**Smoke test after a deploy:**
1. `curl <BACKEND_URL>/health` -> 200.
2. `curl -si -X POST <BACKEND_URL>/mcp -d '{}' -H 'Content-Type: application/json'` -> 401 whose
   `resource_metadata` is your real frontend URL (not localhost).
3. `curl <FRONTEND_URL>/.well-known/oauth-protected-resource` -> `resource` equals your backend
   origin, `authorization_servers` equals your frontend origin.
4. Run the manual flow above with a real account.

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Backend crashes on boot: "AGENT_TOKEN_SECRET is unset or still the placeholder" | Variable missing on the backend | Set it (different from `SECRET_KEY`), redeploy |
| Agent is sent to `localhost` to sign in | `PUBLIC_FRONTEND_BASE_URL` not set on the backend | Set it, redeploy the backend |
| Agent connects, then every call is 401 | `AGENT_TOKEN_SECRET` differs between frontend and backend | Make them identical |
| `invalid_redirect_uri` on register | Redirect URI is http on a non-loopback host, has a query/fragment, or is not a URL | Use https, or http on localhost |
| Authorize page shows an error page (HTTP 400) instead of the consent screen | Unknown `client_id`, or `redirect_uri` does not exactly match a registered one | Fix the client's authorize URL / re-register |
| Authorize redirects back with `error=invalid_request` or `invalid_scope` | PKCE `code_challenge` missing or not S256, wrong `response_type`, or an unknown/duplicate scope | Fix the client's authorize URL |
| `invalid_grant` on token exchange | Code expired (60 s), already used, wrong verifier or redirect URI | Restart the authorize step |
| `invalid_grant ... grant has been revoked` | User revoked it, or a used code/refresh token was replayed | User must reconnect |
| Tool error `cap_reached` | The connection used its daily credits | Wait for 00:00 UTC; free tools still work |
| Tool error `quota_exhausted` | The user is out of free questions and tokens | User tops up credits |
| Tool error `premium_required` | Chat about a specific chart needs a premium account | Use chat without `kundli_id`, or upgrade |
| Tool error `rate_limited` | More than 30 requests in a minute | Retry after the delay |
| Agent calls fail with database errors | Migrations 0013-0015 not applied | Apply them (see checklist) |
| Frontend build fails in `[migrate-deploy]` | A real migration error (no longer hidden) | Read the Prisma error in the log |

---

## Verified production browser/MCP evidence (2026-12-31)

With a **synthetic integration only**, a fresh isolated browser profile completed admin
provisioning and integration password sign-in. A public dynamic client reused its exact
loopback redirect, and the browser approved authorization-code + PKCE S256 with only
`chat`, `charts:read`, and `readings:read`. The real Python MCP SDK 1.30.0 completed MCP
initialization, `tools/list`, and the free `get_credit_balance` tool.

The token response reported a 3600-second access lifetime, with matching optional
unverified JWT TTL metadata. Refresh rotation replaced both access and refresh credentials.
Replaying a used authorization code returned **400 `invalid_grant`**; reuse of the rotated
refresh token also returned **400 `invalid_grant`**, and the corresponding MCP access was
rejected with **401**. Password reset invalidated the old website session and allowed the
new replacement login, while the agent grant continued to make the free MCP read call.
Admin disable revoked access and disabled/revoked credentials returned **401**; **403 here
means deficient required scope**, not generic disabled-account MCP authentication. Re-enable
left the old grant visibly revoked, so it did not automatically restore access. A new
browser consent restored access, which was then explicitly revoked in admin and rejected
with **401**. Disabling/re-enabling the website account did not automatically revive a grant.

Three issues found by this verification were fixed through reviewed deployments:
integration mutations now use the already verified admin principal for audit attribution,
the consent form posts the exact snake_case OAuth context expected by the server, and
replay revocations run through Prisma's interactive transaction client. No schema changes,
broad auth fallbacks, customer account promotions or unrelated framework upgrades were used.

The synthetic integration was finally left **disabled** with its grant revoked and identity
and lifecycle records retained. The original MCP test integration remains **enabled** with
its original grant still revoked. The credential panel was dismissed, the in-memory client
exited cleanly, and only its isolated integration browser context was closed. No paid AI
tool, personal birth data, partner chart/question submission, PDF/delivery, fabricated payment
or privilege escalation was used. Tool names shown by discovery were not treated as permission
to call write/paid tools. Frontend verification covered 203 suites / 2,140 tests; real
PostgreSQL replay/race tests passed 3/3, and the production Next build passed. Relevant MCP
runtime error-level JSON scans returned zero records.

Bounded metric names are documented in `docs/tasks.md` and `docs/admin-operators.md`.
Schema discovery succeeded, but production aggregation queries produced zero/no samples for
the tested integration-management and replay-revocation operations. **Actual metric-count
collection remains unverified.** No observability plan, entitlement, billing setting or
external log drain was enabled or changed to make this verification appear successful.


## Known gaps

- **Provider-specific commercial clients remain unverified.** The real browser and installed
  Python SDK 1.30.0 flow is verified against this server. That does not establish Claude
  Desktop, ChatGPT, MCP Inspector, **Gemini personal**, or **Gemini Enterprise** integration.
  Their supported transports, registration, redirect and consent options can differ. Validate
  the exact client/provider separately rather than claiming generic Gemini compatibility.
- **Explicit old-password rejection after reset remains unverified.** The old session and new
  replacement login were checked, and the user reported login failure while disabled. No claim
  is made that a literal old-password rejection was independently observed. TASK-082's legacy
  Google/customer/mobile flows also remain outside this MCP/browser evidence.
- **Production birth/question ingestion was not exercised.** The browser/MCP token requested
  only read/chat scopes; no partner-birth or question write, consent attestation, cross-owner
  call, PDF, answer generation or external delivery is claimed by this identity/lifecycle proof.
- **The daily cap cannot be changed by users yet.** The Connected apps page shows "Daily credit
  cap: standard limit applies" (the default of 5 credits/day, env-configurable) unless a grant has
  its own value, and offers only Revoke. The consent page now says only that a daily limit exists;
  it no longer promises that users can set it. Adding a user-facing cap control would need a new
  API route and UI.
- **Migration status now has deployment and real-database evidence.** Current production builds
  report 25 migrations with none pending. A fresh loopback PostgreSQL database also applied all
  25 existing migrations during the replay investigation, and its replay/error-race checks passed
  after the transaction correction. No production SQL, SSH or ad-hoc migration command was used.
- **Rate limits are in-memory per server instance** (both the 30/min agent limit and the 10/min
  registration limit), so with several instances they are a speed bump, not a guarantee.
- **Open registration** means anyone can create inert client records. Each needs a user's approval
  to do anything; stale ones are not cleaned up automatically.
- **Instant mode only** for `ask_astrologer`; no streaming; `jaimini_reading`, `prediction` and
  `transit_forecast` return full results in one response.
- The MCP code reaches into a private attribute of the Python MCP SDK (`mcp._session_manager`) to
  restart its session manager; the SDK is pinned `<2`, but an upgrade may need attention.

---

## Source map

| Area | Files |
|---|---|
| Discovery | `frontend/app/.well-known/oauth-authorization-server/route.ts`, `.../oauth-protected-resource/route.ts` |
| Registration, authorize, token | `frontend/app/oauth/register/route.ts`, `frontend/app/oauth/authorize/page.tsx` + `AuthorizeConsentForm.tsx`, `frontend/app/api/oauth/authorize/route.ts`, `frontend/app/oauth/token/route.ts` |
| OAuth rules and token logic | `frontend/lib/oauth.ts`, `oauth-authorize.ts`, `oauth-token.ts`, `agent-token.ts` |
| Connected apps | `frontend/app/dashboard/connected-apps/`, `frontend/app/api/oauth/grants/route.ts` |
| Agent token verification | `backend/app/agent_auth.py` |
| MCP server | `backend/app/routers/mcp.py` |
| Shared tool logic (ownership, cap, rate limit) | `backend/app/services/agent_tools.py`, `agent_usage.py`, `agent_rate_limit.py` |
| REST agent API | `backend/app/routers/agent.py`, `backend/app/schemas/agent.py` |
| Data model | `frontend/prisma/schema.prisma` (AgentGrant, OauthClient, OauthAuthCode, OauthRefreshToken, AgentDailyUsage), migrations `0013`-`0015` |
| Planning and history | `docs/tasks.md` -> TASK-053 |
