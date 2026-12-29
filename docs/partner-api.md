# Partner MCP and REST ingestion contract

This contract lets an **admin-provisioned integration account** submit birth details and questions through the existing FastAPI MCP or versioned REST agent surface. Both surfaces create the same integration-owned chart and apply the same validation, idempotency, consent, and privacy rules.

The examples use `FE` for the Next.js origin and `BE` for the FastAPI origin. Replace every credential and dynamically returned reference with your own local test value. Do not use these examples as production activation instructions.

## Scope and non-goals

In the current ingestion implementation:

- The server uses the existing geocoding, historical civil-time handling, Swiss Ephemeris chart engine, and caches to persist a genuine chart.
- Ingestion performs no Gemini call and debits no personal AI credits. This is not a promise that separate or future processing will always be free.
- A question result with status `RECEIVED` is only a durable receipt. It is not an answer, interpretation, draft, or review confirmation.
- There is no answer-generation, PDF-generation, export, webhook, callback, outbound-delivery, or commercial-provider activation behavior in this contract. The consent purpose named `explicitly_approved_export` is an attestation field only; it performs no export.
- Integration provisioning is an administrator action, not self-service sign-up or a Premium upgrade route.

## Accounts, credentials, and scopes

An administrator provisions the integration in **Admin → Integrations**. Provisioning creates a standalone integration user with `PREMIUM` entitlement and no `Payment` row. The one-time website password is shown only at provisioning/reset; only its hash is retained.

The operator signs in through the integration username/password sign-in path, then approves OAuth access for a public client using authorization code + PKCE. Website passwords and agent tokens are separate credentials. Password reset invalidates website sessions without relinking resource ownership.

Only enabled integration accounts can receive or use these three additional scopes, and each requires explicit consent. Authorization-server discovery advertises the shared registry, including these capabilities; advertising them does not make personal accounts eligible for them:

| Scope | Allows |
|---|---|
| `charts:write` | Create/replay integration-owned charts and their minimal ingestion receipts. |
| `questions:write` | Add/replay questions on an owned `READY` chart. |
| `charts:delete` | Hard-delete owned charts and their related ingestion data. |

The existing scopes remain separate. In particular, `charts:read` is needed for the existing `GET /agent/v1/charts` and `GET /agent/v1/charts/{id}` routes and MCP `list_charts`/`get_chart` tools. Personal accounts cannot request the three integration write/delete scopes.

Grant revocation or account disable blocks further work without deleting charts. A revoked grant fails with HTTP `401`; a disabled integration fails with HTTP `403 integration_disabled`. Re-enabling does not restore revoked grants. Complete OAuth again after revocation.

## OAuth + PKCE onboarding with curl

The authorization server uses OAuth 2.1 authorization code flow, mandatory S256 PKCE, dynamic public-client registration, single-use authorization codes, and rotating single-use refresh tokens. Use an HTTPS redirect URI, or HTTP only on a loopback host. No client secret or password grant is used.

1. An administrator has already provisioned the integration. Sign in as that integration when the browser requests authentication.
2. Discover the resource and authorization server:

   ```bash
   FE="http://localhost:3000"
   BE="http://localhost:8000"
```

   ```bash
   curl -sS "$FE/.well-known/oauth-protected-resource"
```

   ```bash
   curl -sS "$FE/.well-known/oauth-authorization-server"
   ```

3. Register a public client and retain its returned `client_id`:

   ```bash
   curl -sS -X POST "$FE/oauth/register" \
     -H 'Content-Type: application/json' \
     --data '{"client_name":"Local partner test client","redirect_uris":["http://127.0.0.1:8765/callback"]}'
   ```

   ```bash
   CLIENT_ID="returned-client-id"
   ```

4. Generate a verifier/challenge pair and open the printed authorization URL in a browser:

   ```bash
   VERIFIER=$(openssl rand -base64 48 | tr -d '=+/\n' | cut -c1-64)
   CHALLENGE=$(printf '%s' "$VERIFIER" | openssl dgst -sha256 -binary | openssl base64 -A | tr '+/' '-_' | tr -d '=')
   STATE="replace-with-random-state"
   printf '%s\n' "$FE/oauth/authorize?response_type=code&client_id=$CLIENT_ID&redirect_uri=http%3A%2F%2F127.0.0.1%3A8765%2Fcallback&scope=charts%3Awrite%20questions%3Awrite%20charts%3Adelete%20charts%3Aread&state=$STATE&code_challenge=$CHALLENGE&code_challenge_method=S256"
   ```

   Approve the consent screen. The redirect contains a single-use `code` valid for 60 seconds and the original `state`. Verify `state` before exchanging the code. The loopback callback page need not load if you copy the code from its address bar during a local manual test.

5. Exchange the code within 60 seconds:

   ```bash
   curl -sS -X POST "$FE/oauth/token" \
     --data-urlencode 'grant_type=authorization_code' \
     --data-urlencode 'code=returned-authorization-code' \
     --data-urlencode "client_id=$CLIENT_ID" \
     --data-urlencode 'redirect_uri=http://127.0.0.1:8765/callback' \
     --data-urlencode "code_verifier=$VERIFIER"
   ```

   Store the returned `access_token` and `refresh_token` securely. The access token lasts one hour; the refresh token lasts 30 days.

   ```bash
   ACCESS_TOKEN="returned-access-token"
   ```

6. Refresh before expiry. Save **both** new tokens because refresh tokens rotate:

   ```bash
   curl -sS -X POST "$FE/oauth/token" \
     --data-urlencode 'grant_type=refresh_token' \
     --data-urlencode 'refresh_token=current-refresh-token' \
     --data-urlencode "client_id=$CLIENT_ID"
   ```

   Replaying an authorization code or a used refresh token revokes the associated grant.

## REST contract

Every operation requires `Authorization: Bearer <agent-access-token>`. Chart-creation and question-add mutations require a canonical JSON object; unknown fields are rejected. DELETE is bodiless, as documented below. Do not send owner IDs, integration IDs, timezone names, provider URLs/options, arbitrary metadata, or calculation-mode overrides; ownership comes only from the authenticated agent context.

### Create or resume a chart

`POST $BE/agent/v1/charts` requires `charts:write`.

Save this synthetic request as `partner-chart.json`:

```json
{
  "client_submission_key": "local-submission-000001",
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

Submit it:

```bash
curl -sS -X POST "$BE/agent/v1/charts" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data-binary @partner-chart.json
```

A new success returns HTTP `201`; an exact successful replay returns HTTP `200` with `idempotent_replay: true`:

```json
{
  "chart_ref": "cwr_...",
  "status": "READY",
  "created_at": "2026-12-29T12:00:00Z",
  "question_refs": ["qwr_..."],
  "idempotent_replay": false
}
```

`cwr_` and `qwr_` references contain cryptographically random base64url data; they are not database IDs or derivatives of birth data. The response deliberately does not echo birth details or questions. The existing owned `GET /agent/v1/charts/{chart_ref}` route, with `charts:read`, can resolve a partner reference only after it is `READY`; non-ready partner charts are quarantined from legacy list/get/reading/question operations.

### Add a question

`POST $BE/agent/v1/charts/{chart_ref}/questions` requires `questions:write`. The target must be an owned `READY` partner chart. Each question mutation has its own key.

```bash
curl -sS -X POST "$BE/agent/v1/charts/cwr_.../questions" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"client_submission_key":"local-question-000001","question":"What should I focus on this month?"}'
```

A new receipt returns HTTP `201`; an exact successful replay returns HTTP `200`:

```json
{
  "chart_ref": "cwr_...",
  "question_ref": "qwr_...",
  "status": "RECEIVED",
  "created_at": "2026-12-29T12:00:00Z",
  "idempotent_replay": false
}
```

`RECEIVED` does not mean processing, interpretation, or an answer has occurred.

### Hard-delete a chart

`DELETE $BE/agent/v1/charts/{chart_ref}` requires `charts:delete`. It takes no JSON body, no `client_submission_key`, and no idempotency reservation.

```bash
curl -sS -i -X DELETE "$BE/agent/v1/charts/cwr_..." \
  -H "Authorization: Bearer $ACCESS_TOKEN"
```

Success is HTTP `204` with an empty body. Repeating deletion returns `404 chart_not_found`. Deletion hard-deletes the owned base chart, partner chart/questions, submissions, chart caches, precomputed results, and chart-scoped access records through transactional cascades.

**Deletion removes idempotency history.** Reusing an old key after deletion is a new request and creates a new reference. Keep the chart until your reconciliation window closes if you still need replay protection. Revocation/disable does not perform this deletion.

## Input limits

| Field | Contract |
|---|---|
| REST JSON body | At most **65,536 actual bytes**, including JSON whitespace. Larger bodies return `413 payload_too_large`; a misleading `Content-Length` does not bypass the streaming cap. |
| Unknown fields | Rejected at every modeled level. Invalid pre-reservation requests do not burn their key. |
| `client_submission_key` | Required for chart creation and each question-add mutation; **16–128** characters matching `[A-Za-z0-9._:-]+`. It must be non-PII and is both the bounded caller reference and idempotency key. Not used by bodiless DELETE. |
| `birth_details.name` | String trimmed to **1–120** characters. |
| `birth_details.date_of_birth` | Real strict `YYYY-MM-DD`, from **1800-01-01** through the current UTC date. Invalid and non-zero-padded dates are rejected. |
| `birth_details.time_of_birth` | Strict 24-hour `HH:MM`. This is civil time at the birth coordinates. Ambiguous or DST-nonexistent local times are rejected rather than shifted or guessed. |
| `birth_details.place_of_birth` | Required string trimmed to **2–300** characters. |
| `latitude`, `longitude` | Omit both for guarded server-side place geocoding, or supply both as finite JSON numbers in `[-90,90]` and `[-180,180]`. Nulls, strings, booleans, NaN/infinity, and unpaired values are rejected. |
| `questions` at chart creation | Optional; at most **20**, each a string trimmed to **1–4,000** characters. Duplicate text alone is not idempotency. |
| Standalone `question` | One string trimmed to **1–4,000** characters. |
| `subject_consent_attested` | Literal JSON `true`. This is partner attestation, not independent verification by CoffeeWithAstro. |
| `consent.purposes` | Exactly `chart_generation`, `gemini_question_interpretation`, and `explicitly_approved_export`; no additional or missing purposes. Order is canonicalized. |
| `consent.policy_version` | Exactly `2026-12-29`. |

MCP uses the same typed field/count/range/consent rules. The explicit 65,536-byte transport-body cap documented above applies to the REST mutation handlers.

## Idempotency, retries, and readiness

Canonical validation happens before reservation, so a client may correct an invalid request and reuse its key. After reservation:

- **Same key + same canonical payload + success:** replay the stored minimal response without recomputation or another chart/question unit.
- **Same key + same payload + deterministic permanent failure:** replay the stored safe error without another provider or chart computation call. Examples include `birth_place_not_found` and `birth_time_invalid`. Use a new key for a genuinely new submission; changing the payload under the old key is not recovery.
- **Same key + different payload:** `409 idempotency_conflict`; the original resource is untouched.
- **Identical request with an active unexpired lease:** `409 submission_in_progress`. REST includes bounded `retry_after_seconds` and a `Retry-After` header when available.
- **Retryable failure:** the attempt returns `503 ingestion_retryable`. Manually retry the same key and canonical payload. The server acquires a new lease and resumes the **same original resource/reference**; it does not create a replacement chart.
- **Crash/interrupted recovery:** processing leases last **10 minutes**. If current-attempt reconciliation finds an interrupted `PROCESSING` state, it returns `503 ingestion_interrupted` with guidance to retry the same `client_submission_key`. While a different attempt is actively processing, the response remains `409 submission_in_progress`. After lease expiry, the same-key retry increments the persisted attempt/fencing version and resumes the original resource. A late worker from an older attempt cannot finalize or overwrite the newer attempt. There is no autonomous background retry. A new key never adopts an abandoned partial chart. Recorded provider/computation failures remain `503 ingestion_retryable`; they are not relabeled as interrupted.
- **Finalization:** chart readiness and submission success commit together. Only `READY` charts enter ordinary reads or accept questions. Non-ready/failed records remain quarantined.

## Limits and retention

The initial PostgreSQL-backed limits are shared across backend instances:

- 30 partner writes per integration per minute;
- 100 **new** partner charts per integration per UTC day;
- 500 **new** partner questions per integration per UTC day.

The existing per-grant request limit also applies. Successful replay adds no new chart/question creation unit; requests remain subject to rate limiting. Premium does not bypass partner limits, grant restrictions, ownership, revocation, or any separate AI cap.

Retention is `until_deleted`; this contract creates no automatic deletion timer. Partner submission rows retain only the bounded key, keyed HMAC fingerprint, references/state/attempt/lease, and safe replay response/error—not the raw birth/question payload. The chart and question records themselves necessarily retain their domain data for computation and owner access.

## Errors

REST returns an HTTP problem in `detail` with stable `error` and `message` fields. Depending on the error it may also contain an allow-listed `field`, `errors`, `retry_after_seconds`, `limit`, or `resets_at_utc`; raw rejected values are not echoed.

MCP tool failures use `isError: true` and text JSON with the same stable codes. MCP tool payloads do not carry HTTP status codes. Transport authentication failures remain HTTP `401`, not tool successes.

| HTTP / category | Representative codes and meaning |
|---|---|
| `400` | `invalid_request` for malformed request metadata such as invalid `Content-Length`. |
| `401` | Invalid, expired, or revoked agent credential. MCP also supplies its bearer resource-metadata challenge. |
| `403` | Missing scope or `integration_disabled`. Another owner's partner reference is hidden as not found. |
| `404` | `chart_not_found`, including an absent, inaccessible, deleted, or non-ready partner resource. |
| `409` | `idempotency_conflict` or `submission_in_progress`. |
| `413` | `payload_too_large` above 65,536 REST body bytes. |
| `422` | `invalid_request`, `birth_place_not_found`, or `birth_time_invalid`. Permanent recorded failures replay. |
| `429` | `rate_limited` or `cap_reached`; use bounded retry metadata. |
| `503` | `ingestion_retryable` for recorded temporary provider/computation failures, or `ingestion_interrupted` for interrupted processing reconciliation. Retry the same key/payload; active different-attempt processing remains `409`. |

Operational errors, tool errors, Python/SDK logs (including Uvicorn access/error records), and replay metadata must not contain submitted names, DOB/time/place, coordinates, question text, credentials, provider response bodies, SQL, or stack traces. The partner route/service path currently registers no analytics, tracing, or external telemetry exporter; any future observability integration must preserve these same exclusions.

## MCP Streamable HTTP example

Use `$BE/mcp` with the same agent access token. Discover tools with `tools/list`; the partner tools are `create_partner_chart`, `add_partner_question`, and `delete_partner_chart`, respectively requiring `charts:write`, `questions:write`, and `charts:delete`.

```bash
curl -sS -X POST "$BE/mcp" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json' \
  --data @- <<'JSON'
{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"create_partner_chart","arguments":{"client_submission_key":"local-mcp-submission-001","birth_details":{"name":"Example Subject","date_of_birth":"1990-05-12","time_of_birth":"14:35","place_of_birth":"Pune, Maharashtra, India","latitude":18.5204,"longitude":73.8567},"questions":["What should I focus on this month?"],"consent":{"subject_consent_attested":true,"purposes":["chart_generation","gemini_question_interpretation","explicitly_approved_export"],"policy_version":"2026-12-29"}}}}
JSON
```

The successful tool text contains the same minimal `chart_ref`/`status`/`question_refs` receipt as REST. Call `add_partner_question` with `chart_ref`, `client_submission_key`, and `question`; call `delete_partner_chart` with `chart_ref`. The installed SDK exposes generated typed input/output schemas, and unknown fields fail before tool execution.

## Server configuration

`PARTNER_IDEMPOTENCY_HMAC_SECRET` keys canonical request fingerprints. It is **not** an OAuth/token-signing secret and must differ from `SECRET_KEY`, `AGENT_TOKEN_SECRET`, and `CHART_PAYLOAD_KEY`. Never reuse a signing or encryption key and never commit the value.

Generate a deployment-specific value with:

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(48))"
```

Set it only in the backend's protected deployment environment. With `DATABASE_URL` configured, startup rejects a missing/placeholder value or reuse of the other secret classes. See `backend/.env.example` for the placeholder and the optional `PARTNER_WRITE_LIMIT_PER_MINUTE`, `PARTNER_CHART_LIMIT_PER_DAY`, and `PARTNER_QUESTION_LIMIT_PER_DAY` settings.
