# Generic Partner MCP + REST Birth/Question Ingestion Design

**Date:** 2026-12-29<br>
**Tasks:** TASK-077 (identity prerequisite) and TASK-078 (ingestion)<br>
**Status:** Approved by Prateek on 2026-12-29<br>
**Client contract:** `docs/partner-api.md`<br>
**Verification closeout:** `docs/tasks.md` TASK-077/078; implementation evidence and unresolved manual/alignment items are recorded there without treating design approval as completion.

## Intent

Allow an authorized outside application to submit a person's birth details and astrology questions to CoffeeWithAstro. The application can use either the existing Streamable HTTP MCP endpoint or the versioned REST agent API. Both paths create the same genuine persisted chart, enforce the same integration ownership and consent rules, and return stable references safe for later API calls.

Prateek selected the generic dual MCP + REST approach on 2026-12-29. No named commercial partner, autonomous answer pipeline, PDF export, or outbound delivery is part of this design.

The work starts with the TASK-077 identity foundation: standalone admin-provisioned integration accounts with separate website passwords and OAuth-based agent credentials. It then adds TASK-078 ingestion through one shared backend service.

## Goals

- An authorized integration can create a real chart from birth details using MCP or REST.
- One or more questions can accompany chart creation or be added later.
- Every resource belongs to the authenticated integration account, never a payload-supplied integration ID or rotatable credential.
- A random public `chart_ref` and `question_ref` identify partner resources without exposing database IDs.
- A bounded, integration-scoped client submission key makes retries safe, including concurrent retries.
- Retries cannot duplicate charts/questions or trigger AI processing or billing. TASK-078 performs neither.
- The actual existing chart engine, geocoding, historical timezone handling, Lahiri computation, caches, and birth-data model remain the source of truth.
- Existing read-only personal-user MCP/API clients continue working without gaining write powers.
- Birth details, questions, coordinates, partner destinations, credentials, and generated content do not enter logs, analytics, or safe operational error bodies.
- An owner can deliberately hard-delete an integration-owned chart and its questions.

## Non-goals

- Gemini answer generation, answer review/confirmation, credit charging, PDF generation, or delivery to an outside destination.
- A second chart engine, approximate chart response, or new astrology model.
- Public chart creation, self-service integration provisioning, or a Premium upgrade route.
- Arbitrary metadata, partner URLs, provider options, webhooks, or callback destinations.
- A long-lived API-key system parallel to the existing OAuth grant/token system.
- An MCP SDK upgrade or a second MCP transport.
- External production activation or delivery to a real commercial partner before a separate approval.

## Anti-goals / failure conditions

- A valid token can create/read/delete another integration's resources.
- Ownership changes when a password, refresh token, grant, or other credential rotates.
- The same submission retried after a timeout creates a second chart or question.
- A premium integration is treated as unlimited, paid, or exempt from abuse controls.
- A failed request leaves a chart marked ready or silently loses the idempotency outcome.
- Raw partner data appears in logs, exception text, analytics, traces, or an unrelated user's response.
- Existing read-only tokens can call the new tools/routes.

## Existing System and Consequences

- `backend/app/routers/mcp.py` exposes Streamable HTTP at `/mcp` using the installed official Python SDK. `backend/app/routers/agent.py` exposes `/agent/v1/*`. Both authenticate `AgentContext` and call shared operations in `backend/app/services/agent_tools.py`.
- `backend/app/agent_auth.py` rechecks the live grant on every request. Existing scopes are `chat`, `charts:read`, and `readings:read`; the frontend OAuth registry mirrors them.
- The Next.js `/api/kundli` route creates charts for a website/mobile session. It is not a partner contract and will not be exposed publicly.
- `backend/app/services/chart_service.py::generate_chart` is the real chart computation/caching path. It can geocode missing coordinates and derives historical civil-time timezone behavior at those coordinates.
- Some current chart-service geocoding logs include place text and coordinates. These paths must be redacted as part of the partner ingestion work, not documented as a known leak and left untouched.
- Existing Prisma migrations own shared PostgreSQL schema; SQLAlchemy models mirror the fields used by FastAPI. New relational constraints must be real PostgreSQL constraints, not application-only checks.

## Approaches

### A. Generic dual MCP + REST over one backend ingestion service — selected

Add partner write operations to FastAPI and register thin adapters in both existing surfaces. Reuse the existing OAuth/grant/token path after adding integration-only login and scopes.

**Benefits:** one ownership/idempotency/privacy implementation; both requested client types work; existing live-grant revocation applies directly; no duplicate public security boundary.<br>
**Costs:** TASK-077 identity work is a prerequisite; shared relational migrations and concurrency tests are required; both adapters must be kept contract-compatible.

### B. MCP only

Add only an MCP write tool and defer REST.

**Benefits:** smaller first client matrix.<br>
**Why not selected:** it does not meet the requested generic REST access and makes a later REST implementation more likely to drift.

### C. Expose the existing Next.js chart route or create a separate integration-key service

Put partner logic in `/api/kundli`, or build a standalone long-lived-key API outside the agent OAuth flow.

**Why rejected:** the existing route assumes website/mobile sessions, while a parallel key service would bypass the approved grant/scope/revocation model and create another ownership boundary.

## End-to-End Flow

```text
Admin                         Integration operator/client                 CoffeeWithAstro
  | provision integration + one-time password |                                  |
  |------------------------------------------>|                                  |
  |                                           | integration sign-in + OAuth PKCE |
  |                                           |--------------------------------->| grant with explicit write scopes
  |                                           | rotating OAuth tokens            |
  |                                           |<---------------------------------|
  |                                           | birth details + consent + key    |
  |                                           | via MCP or REST                  |
  |                                           |--------------------------------->| authenticate + live grant/scope
  |                                           |                                  | validate + reserve idempotency
  |                                           |                                  | persist owner + real chart
  |                                           | stable chart_ref/question_refs   |
  |                                           |<---------------------------------|
  |                                           | retry with same key/payload      |
  |                                           |--------------------------------->| same result, no duplicate work
```

REST uses the backend's public agent base URL directly. It does not use browser cookies, CSRF-exempt website routes, or a Next.js proxy. MCP clients use the existing OAuth discovery and `/mcp` transport. Generic REST daemon clients use the existing authorization-code + PKCE onboarding and safely store rotating refresh tokens. Browser-only third-party JavaScript clients are not a launch target.

## Phase A — TASK-077 Integration Identity Foundation

### Account model

Extend the existing Prisma `User` rather than introducing a global integration principal:

- `accountKind`: `PERSONAL | INTEGRATION`, database default `PERSONAL` so existing users are untouched.
- Nullable, unique `integrationLogin` for standalone integration username sign-in.
- Nullable `passwordHash`; only integration accounts can use this login path.
- `disabledAt` and `credentialsVersion` for disable/session invalidation behavior.
- Existing `role` remains `USER`; integration status does not grant admin privileges.

`User.email` remains compatible with Auth.js by storing a generated unique reserved `.invalid` address for provisioned integrations. It is an internal identifier, not a deliverable email address or a Google account link.

Only the existing authenticated admin surface can provision an integration. Provisioning atomically creates the integration `User` and a `Subscription` with `tier=PREMIUM`. No `Payment` or simulated revenue record is created. Existing server-side entitlement checks remain authoritative. Existing per-grant AI/credit caps still apply; ingestion itself consumes no AI credits.

A cryptographically random temporary password is returned once in the provisioning/reset response. Only its bcrypt hash is stored. Admin list/detail screens expose safe IDs, login name, status, scopes, grant/client IDs, and timestamps—not password hashes, access tokens, refresh tokens, authorization codes, or recoverable secrets.

### Website login and OAuth agent credentials

- Add an integration-only username/password path to the existing sign-in/consent journey. Ordinary Google sign-in remains unchanged; it cannot auto-link to an integration account.
- Apply shared database-backed failed-login throttling and generic failure responses. Disabled accounts fail closed.
- Integration sign-in may reach only integration-owned dashboard/OAuth flows, never admin authorization or another user's charts.
- Website passwords and agent OAuth credentials are separate secret classes. Password reset increments `credentialsVersion` and invalidates website sessions; it does not rewrite resource ownership.
- Extend both frontend and backend scope registries with:
  - `charts:write` — create integration-owned charts and read their ingestion result;
  - `questions:write` — add questions to those charts;
  - `charts:delete` — deliberately hard-delete integration-owned charts/questions.
- Only integration accounts can be granted these scopes, and each requires explicit OAuth consent. Existing personal accounts cannot request them. Existing scopes and default grants remain unchanged.
- Agent access/refresh tokens remain separate from website passwords. Refresh-token hashes and existing rotation/replay defenses remain in force. No raw long-lived agent secret is recoverable in admin UI.

### Revoke, disable, and audit

- Admin can revoke a particular grant. Rotating/replacing agent access means revoking that grant and completing OAuth again; charts/questions remain owned by the same integration `User`.
- The backend's existing per-request grant recheck makes revoked grants ineffective immediately for REST and MCP.
- Disable atomically sets `disabledAt`, revokes every grant, and invalidates website sessions. Re-enable does not resurrect revoked grants.
- Admin can view/revoke safe grant metadata and reset a password. No admin action impersonates an integration silently.
- Audit only actor ID, action, integration ID, optional grant/client/resource reference, UTC timestamp, and outcome. Never audit request bodies, secrets, birth data, or question text.

## Phase B — TASK-078 Shared Partner Ingestion

### Ownership and persistence

Keep the existing `Kundli` row as the genuine chart record, with `Kundli.userId = integrationUser.id`. Add relational partner records rather than overloading credentials:

- `PartnerChart`: internal ID, globally unique random `chartRef`, unique `kundliId`, owning `integrationUserId`, consent policy/version/attested-at/purposes, retention class, ingestion status, safe failure code, and timestamps.
- `PartnerQuestion`: internal ID, globally unique random `questionRef`, `chartId`, `questionText`, status (`RECEIVED` initially), and timestamps.
- `PartnerSubmission`: owner, operation, bounded client key, keyed request fingerprint, processing state, attempt/fencing version, lease expiry, minimal safe response/reference data, and timestamps.

`chartRef` uses a `cwr_` prefix plus at least 128 bits of CSPRNG randomness in base64url; `questionRef` uses `qwr_` similarly. Neither is derived from names, birth data, credentials, or sequential IDs. Unique constraints are enforced in PostgreSQL. Resource ownership is a relation to `User.id`, not to a grant, token, client, or password.

Add a unique constraint on `(integrationUserId, operation, clientSubmissionKey)`. A partner payload cannot set `integrationUserId`; it comes only from authenticated `AgentContext.user_id` after the grant is verified to belong to an enabled integration.

### Canonical request contract

`POST /agent/v1/charts`, with MCP `create_partner_chart` using the same typed inputs:

```json
{
  "client_submission_key": "partner-generated-non-PII-uuid",
  "birth_details": {
    "name": "Example Subject",
    "date_of_birth": "1990-05-12",
    "time_of_birth": "14:35",
    "place_of_birth": "Pune, Maharashtra, India",
    "latitude": 18.5204,
    "longitude": 73.8567
  },
  "questions": ["What should I focus on this month?"],
  "consent": {
    "subject_consent_attested": true,
    "purposes": [
      "chart_generation",
      "gemini_question_interpretation",
      "explicitly_approved_export"
    ],
    "policy_version": "2026-12-29"
  }
}
```

Contract rules:

- JSON object only; unknown fields rejected. REST request body is bounded to 64 KiB. MCP values use the same length/count constraints.
- `client_submission_key` is required, 16–128 characters from a conservative printable ASCII allow-list, and must not contain personal/birth/question data. It is both the bounded partner record reference and the idempotency key; no second identifier is necessary in v1.
- Name: trimmed 1–120 characters. Place: trimmed 2–300 characters and always required for display/audit-free chart identity. Date: strict real `YYYY-MM-DD`, not an implementation-lenient JavaScript date. Time: strict 24-hour `HH:MM`. The allowed historical/future range is the validated range supported by the existing chart engine; no silent rollover or normalization of invalid local timestamps.
- Latitude/longitude must be supplied together as finite JSON numbers, latitude `[-90, 90]`, longitude `[-180, 180]`. If omitted, server-side geocoding resolves the place. Clients cannot supply provider URLs/options, arbitrary timezone names, or a separate chart computation mode.
- Birth timestamps are civil time at the selected coordinates. The existing chart service resolves historical timezone rules. A DST-nonexistent or ambiguous civil timestamp must be rejected with a field-level safe error rather than silently shifted or guessed.
- `questions` is optional at chart creation, maximum 20 per request, each trimmed to 1–4,000 characters. Questions can also be added later. Duplicate text alone is not an idempotency key.
- Consent must be literal `true` and contain exactly all three required purposes and the current policy version. This is partner attestation, not a claim that CoffeeWithAstro independently verified consent. Export still requires a separate permitted action under TASK-080/081.
- Retention is `until_deleted`: no automatic timer is invented. Server records the policy version, attestation timestamp, authenticated integration/grant actor, and required purposes. Arbitrary consent metadata is not accepted.

A successful chart response is minimal:

```json
{
  "chart_ref": "cwr_...",
  "status": "READY",
  "created_at": "2026-12-29T00:00:00.000Z",
  "question_refs": ["qwr_..."],
  "idempotent_replay": false
}
```

It does not echo birth details/questions, return credentials, or generate an answer. Existing `GET /agent/v1/charts/{id}` and MCP `get_chart` remain backward compatible; additionally, a `cwr_...` value can resolve an owned **READY** partner chart to the same genuine chart output. Non-ready partner charts stay quarantined as described below. Existing list responses keep all current fields and may add nullable `chart_ref` for partner-created records. An integration cannot use a ref to reach another owner's chart.

`POST /agent/v1/charts/{chart_ref}/questions`, with MCP `add_partner_question`, accepts one question plus its own `client_submission_key` and requires `questions:write`. It returns `{chart_ref, question_ref, status: "RECEIVED", created_at, idempotent_replay}`. No AI call, answer state, credit debit, or confirmation is created.

### Idempotency, failure, and concurrency

Both adapters call the same operation, which uses the following semantics:

1. Strictly validate/canonicalize before any provider or AI work. Compute a keyed fingerprint of canonical input using a server-held secret; raw payloads are not stored in the submission table. Invalid requests rejected before reservation do not burn the key; a client may correct and resubmit that invalid request with the same key.
2. Atomically reserve `(integration, operation, client_submission_key)`. A unique conflict resolves the existing submission under the same database transaction/locking rules.
3. Same key + same canonical fingerprint never creates another resource. `READY`/`RECEIVED` and deterministic final failures replay their recorded safe outcome without recomputation. Retryable failures instead reacquire a lease and resume the **same** partner chart/question reference, as detailed below.
4. Same key + different fingerprint after reservation returns `409 idempotency_conflict`; it never overwrites the original resource.
5. A currently processing identical submission with an unexpired lease returns `409 submission_in_progress` with bounded retry guidance. The lease holder commits no transaction while calling external providers or performing expensive computation.
6. Initial chart persistence is one transaction that creates the `Kundli`, `PartnerChart` with its final `chart_ref`, and `PartnerSubmission` in `PROCESSING`. Thus a crash cannot leave an untracked `Kundli` between those inserts. Non-ready partner charts are quarantined from ordinary list/get/chart APIs: they cannot appear as ready or be used for questions/readings. The create/retry operation can return their safe reference/status.
7. After commit, chart creation is synchronous in v1. It resolves coordinates through guarded geocoding and invokes `generate_chart`, then finalizes `PartnerChart` and `PartnerSubmission` together in a short transaction. Only genuine successful computation plus that finalization marks the chart `READY`. Provider/computation exceptions map to stable safe codes without raw place, coordinates, SQL, provider body, or stack trace.
8. Failure classes and same-key behavior are explicit:
   - **Deterministic** (for example, no geocoding match or a validated unsupported birth instant): record `FAILED_PERMANENT`; same key/payload replays the same safe 4xx outcome without another provider/computation call. Use a new key for a genuinely new submission; changed input under the old key remains an idempotency conflict.
   - **Retryable** (provider timeout/rate availability, temporary database interruption, or unexpected computation infrastructure failure): record `FAILED_RETRYABLE`; the first attempt returns a safe `503 ingestion_retryable`. Repeating the same key/payload acquires a fresh lease and resumes the original `PartnerChart`/`Kundli`/`chart_ref`. It must not insert another chart. A deterministic validation error re-encountered before external work can still become permanent.
   - **Expired lease/crash:** a `PROCESSING` lease older than 10 minutes is eligible for same-key retry. The retry increments a persisted attempt/fencing version and continues the original resource. There is no autonomous background retry; recovery occurs when the client retries. Until then, status reconciliation reports the submission as `503 ingestion_interrupted`, retryable with the same key.
9. Every completion/failure update is conditional on the current attempt/fencing version. A late worker from an expired lease may leave an equivalent deterministic cache value, but cannot mark a newer attempt ready, overwrite its outcome, create another resource, or return a stale success. If a retry finds existing genuine current-version cache data, normal `generate_chart` cache behavior may avoid recomputation. Partial cache/coordinate commits from the existing engine therefore remain attached to the tracked original reference and are either finalized by a fenced successful retry or removed by owner deletion—never adopted by a new-key attempt.
10. Questions use the same atomic reservation/fingerprint behavior but no external provider call or lease-based computation. A chart must be owned and `READY`; adding to non-ready/failed/deleted/cross-owned charts fails without revealing another owner's data.

The plan must prove these rules against real PostgreSQL, including competing insert/commit order, unique-violation recovery, retry after each failure class, stale-lease fencing, and crash points immediately before/after the existing chart engine's commits. ORM check-then-insert alone is insufficient.

### Geocoding and chart computation

- Reuse the real `generate_chart` path and its caches; do not return a simplified partner chart.
- Partner geocoding must use the existing shared PostgreSQL-backed outbound Nominatim reservation/cache controls introduced for TASK-076, or refactor those controls into a shared bounded geocoder used by both features. Do not add an unbudgeted direct provider loop.
- A provider failure or unavailable shared gate returns a temporary safe failure, never a fake coordinate or ready chart.
- Redact place/coordinate/provider logging in touched chart/geocoding paths. Safe logging may use operation status and random internal event IDs only, never partner query text.

### Limits and errors

- Preserve existing per-grant request limiting and add database-backed per-integration write limits shared across instances. Initial configurable defaults: 30 partner writes/minute, 100 new charts/UTC day, and 500 new questions/UTC day. Idempotent successful replays do not consume another creation unit; malformed/abusive requests remain rate limited.
- Premium removes the free-tier chart-count restriction but does not bypass these partner limits, existing AI budgets/caps, feature flags, or revocation.
- REST uses JSON problem bodies with stable `error` codes and field paths without echoing sensitive values. Appropriate statuses include `401` invalid/revoked credential, `403` missing scope/disabled/cross-owned access, `404` absent own resource, `409` idempotency/processing conflict, `422` invalid input/geocoding, `429` limits, and `503` temporary provider/interruption failure.
- MCP returns the existing structured tool-error shape with the same stable codes. MCP input/output schemas are generated from typed models by the installed SDK; no SDK migration is required. HTTP-layer auth failures remain HTTP auth failures rather than fake tool results.

### Deletion and retention

`DELETE /agent/v1/charts/{chart_ref}` and MCP `delete_partner_chart`, both requiring `charts:delete`, deliberately hard-delete the owned `Kundli` and related partner chart/questions/submissions through database cascades in a transaction. Existing chart caches, precomputed results, and chart-scoped access rows also cascade. A repeated delete returns `404`; it does not restore any data.

Deleting a chart removes its idempotency history, so a later request reusing an old key is a new submission. This consequence is documented in the client contract. Integrations that need replay-safe retention must not delete until their own reconciliation window has closed.

Credential revocation/disable blocks new work but does not silently delete resource history. Admin deletion of an integration hard-deletes its owned resources via user cascades. Exported or externally delivered copies are outside this task and cannot be recalled by this deletion path.

### Backward compatibility

- Existing REST routes, tool names, personal-user OAuth grants, scopes, and read behavior remain supported.
- New tools may appear in discovery, but invoking one without its scope returns `forbidden`; no scope is inferred from tool visibility.
- Existing internal CUID chart IDs still work. `cwr_` references are additive and ownership checked.
- The new `PartnerChart` relation is nullable/absent for all pre-existing charts; no personal birth data is backfilled into partner submission or consent tables.

## Privacy and Security Verification

Tests must prove, not assume:

- Real PostgreSQL migrations upgrade a pre-partner schema and enforce reference/key uniqueness and cascades.
- Two integrations cannot collide on client keys or access each other's charts/questions by internal ID, public ref, question ref, REST, MCP, or a direct service call with a different `AgentContext`.
- Password reset, grant revocation, token refresh replay, disable/re-enable, and scope reduction have the documented effect without relinking resources.
- New integration accounts are Premium with no payment row; ordinary new users remain unchanged. Partner write limits still bind Premium accounts.
- Existing personal-user read-only OAuth/MCP regression suites pass without new permissions.
- A real installed-SDK MCP client uses OAuth-shaped bearer auth and Streamable HTTP to create a chart/add a question; equivalent REST calls produce the same owned result. Test provider calls are controlled, not claimed as live commercial-partner verification.
- A genuine computed chart matches the existing engine for equivalent internally created birth input, including a historical timezone/DST fixture.
- Same-key sequential and concurrent retries, mismatched payloads, processing leases, provider failures, failed chart deletion, and two-key distinct submissions have explicit outcomes and no duplicate resources.
- Delete removes chart/questions/submissions/cache rows; revoked and cross-owned deletion cannot succeed.
- Captured application logs, MCP errors, REST errors, and test analytics contain no submitted name, birth date/time/place, coordinates, question text, raw token/password, or arbitrary partner data.
- Request body/question/idempotency-key limits, Unicode handling, invalid dates/times, mismatched coordinates, malicious metadata, and arbitrary provider options fail closed.

No production migration, real commercial partner submission, or external delivery is authorized by this design. Those require separate operational verification and, for production Railway commands, explicit confirmation.

## Explicit Product/Design Calls Made Here

These are proposals included for Prateek's approval, not claims of prior decisions:

- Build the TASK-077 identity prerequisite and TASK-078 together as ordered phases.
- Use existing OAuth grants/rotating tokens rather than adding long-lived API keys.
- Add three scopes: `charts:write`, `questions:write`, and `charts:delete`.
- Use one required `client_submission_key` per mutation rather than separate partner and idempotency IDs.
- Keep partner processing synchronous in v1, with explicit permanent/retryable outcomes rather than a background queue.
- Retry temporary failures and expired leases with the same key and original `chart_ref`; fence stale workers rather than creating replacements or adopting duplicate charts.
- Quarantine every non-ready partner chart from ordinary chart/read/question APIs while retaining its relation for same-key recovery or deletion.
- Use `until_deleted` retention and hard deletion; revocation alone preserves data.
- Initial write limits are 30/minute, 100 charts/day, and 500 questions/day, configurable after operational review.
- Creation responses return references/status rather than birth data or full chart JSON; existing owned chart-read APIs can resolve `cwr_` refs.

## Builder Decisions

Unless they change the behavior above, the implementer may choose repository-conventional file/module names, Pydantic model composition, SQLAlchemy/Prisma relation syntax, safe generated internal IDs, exact safe validation wording, test fixtures, and small refactors needed to share the current provider guardrails. The plan should avoid new dependencies and use the installed MCP SDK and existing password/token hashing libraries.
