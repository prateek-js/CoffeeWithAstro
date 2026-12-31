import { metric } from "@vercel/functions";
import { prisma } from "@/lib/prisma";
import { mintAgentTokenForGrant } from "@/lib/agent-token";
import { scopesAllowedForAccount } from "@/lib/integration-oauth";
import {
  deriveCodeChallenge,
  generateToken,
  hashToken,
  isValidCodeVerifier,
  parseScopes,
  stringsEqual,
} from "@/lib/oauth";

/**
 * Token issuance for the OAuth 2.1 server (TASK-053, Phase 2): the logic
 * behind POST /oauth/token, split out of the route handler so it is
 * unit-testable against a mocked prisma (`@/lib/prisma` is mockable; the
 * route adds only request parsing and the RFC 6749 error mapping).
 *
 * Grants: the AgentGrant row (Phase 1) is the single authorization record
 * the FastAPI backend re-checks on every agent request. A successful code
 * exchange upserts it — one row per (userId, clientId) — and both the
 * access token (an agent token minted with AGENT_TOKEN_SECRET, claim-for-
 * claim identical to backend mint_agent_token's shape) and every refresh
 * token carry its id in their claims/rows.
 *
 * Single-use codes: exchange marks the code row consumed in the same
 * transaction that mints tokens. Presenting an already-consumed code is
 * the RFC 6749 §4.1.2 replay signal — the grant it produced is revoked
 * (all live access tokens die at the backend's next request, refresh
 * tokens are revoked) and the exchange fails.
 *
 * Refresh rotation: each refresh token is single-use. Rotation consumes
 * the presented row (updateMany gated on revokedAt: null, so concurrent
 * replays have exactly one winner — the same pattern mobile-refresh's
 * BUG-005 fix uses) and inserts its replacement in one transaction.
 * Presenting a rotated (revoked) token means the token store leaked, so
 * the whole grant is revoked (RFC 6749 §10.4 / OAuth 2.1).
 */

const ACCESS_TOKEN_TTL_SECONDS = 3600; // ~1h, matching backend agent tokens
const AUTH_CODE_TTL_SECONDS = 60;
const REFRESH_TOKEN_TTL_DAYS = 30;

export interface TokenIssuance {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  refresh_token: string;
  scope: string;
}

export type TokenErrorCode =
  | "invalid_request"
  | "invalid_grant"
  | "invalid_client"
  | "unauthorized_client"
  | "unsupported_grant_type"
  | "server_error";

export interface TokenError {
  code: TokenErrorCode;
  description: string;
  status: number;
}

function tokenError(code: TokenErrorCode, description: string): TokenError {
  return {
    code,
    description,
    status: code === "invalid_client" ? 401 : code === "server_error" ? 500 : 400,
  };
}

function scopeString(scopes: string[]): string {
  return Array.from(new Set(scopes)).sort().join(" ");
}

type RevocationReason = "code_replay" | "code_race" | "refresh_replay";
type RevocationOutcome = "completed" | "error";

/** Commit both revocation writes through Prisma's interactive transaction client. */
export async function commitOAuthTokenRevocation(
  grantId: string | null,
  revokedAt: Date,
  reason: RevocationReason,
): Promise<void> {
  const id = grantId ?? "__none__";
  const startedAt = performance.now();
  let outcome: RevocationOutcome = "completed";

  try {
    await prisma.$transaction(async (tx) => {
      await tx.agentGrant.updateMany({
        where: { id },
        data: { revokedAt },
      });
      await tx.oauthRefreshToken.updateMany({
        where: { grantId: id },
        data: { revokedAt },
      });
    });
  } catch (error) {
    outcome = "error";
    throw error;
  } finally {
    try {
      metric("oauth.token.revocation", 1, { reason, outcome });
      metric(
        "oauth.token.revocation.duration_ms",
        Math.max(0, performance.now() - startedAt),
        { reason, outcome },
      );
    } catch {
      // Observability never determines token validity or authorization.
    }
  }
}

/**
 * POST /oauth/token body for the authorization_code grant, already parsed
 * from either a JSON or a form-encoded request by the route.
 */
export interface AuthorizationCodeGrantInput {
  grantType: string;
  code: unknown;
  redirectUri: unknown;
  clientId: unknown;
  codeVerifier: unknown;
}

export async function exchangeAuthorizationCode(
  input: AuthorizationCodeGrantInput,
): Promise<{ ok: true; issuance: TokenIssuance } | { ok: false; error: TokenError }> {
  if (input.grantType !== "authorization_code") {
    return {
      ok: false,
      error: tokenError(
        "unsupported_grant_type",
        "Only authorization_code and refresh_token grants are supported.",
      ),
    };
  }
  if (typeof input.code !== "string" || input.code.length === 0) {
    return { ok: false, error: tokenError("invalid_request", "code is required.") };
  }
  if (typeof input.redirectUri !== "string" || input.redirectUri.length === 0) {
    return { ok: false, error: tokenError("invalid_request", "redirect_uri is required.") };
  }
  if (typeof input.clientId !== "string" || input.clientId.length === 0) {
    return { ok: false, error: tokenError("invalid_request", "client_id is required.") };
  }
  if (typeof input.codeVerifier !== "string" || !isValidCodeVerifier(input.codeVerifier)) {
    return {
      ok: false,
      error: tokenError("invalid_request", "code_verifier is required (43-128 characters)."),
    };
  }

  const codeHash = hashToken(input.code);
  const code = await prisma.oauthAuthCode.findUnique({
    where: { codeHash },
    include: { client: true },
  });

  // The code must exist, belong to the presenting client, carry the same
  // redirect_uri as the authorize request that created it (RFC 6749
  // §4.1.3), and still be live. Every mismatch is invalid_grant with an
  // identical message: distinguishing "expired" from "wrong client" in the
  // response only helps an attacker probing the endpoint.
  if (!code) {
    return { ok: false, error: tokenError("invalid_grant", "Invalid authorization code.") };
  }
  if (code.clientId !== input.clientId || code.client.id !== input.clientId) {
    return { ok: false, error: tokenError("invalid_grant", "Invalid authorization code.") };
  }
  if (!stringsEqual(code.redirectUri, input.redirectUri)) {
    return { ok: false, error: tokenError("invalid_grant", "Invalid authorization code.") };
  }
  if (code.expiresAt.getTime() < Date.now()) {
    return { ok: false, error: tokenError("invalid_grant", "Invalid authorization code.") };
  }

  // PKCE (RFC 7636 §4.6): derive S256 from the presented verifier and
  // compare against the challenge bound at authorize time.
  if (deriveCodeChallenge(input.codeVerifier) !== code.codeChallenge) {
    return { ok: false, error: tokenError("invalid_grant", "Invalid authorization code.") };
  }

  const now = new Date();

  if (code.consumedAt) {
    // Fast-path replay of a used code (RFC 6749 §4.1.2 SHOULD revoke): kill
    // the grant the code created, including its outstanding refresh tokens.
    // Access tokens die at the backend's next request via the grant check.
    // (The gated consume below is the authoritative check — this just avoids
    // the grant upsert on the obvious replay.)
    await commitOAuthTokenRevocation(code.grantId, now, "code_replay");
    return {
      ok: false,
      error: tokenError("invalid_grant", "Authorization code was already used."),
    };
  }

  const scopes = parseScopes(code.scope);
  if (!scopes) {
    return { ok: false, error: tokenError("invalid_grant", "Invalid authorization code.") };
  }
  const refreshToken = generateToken();
  const refreshExpiresAt = new Date(
    now.getTime() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  );

  // Disable locks the owner row before revoking grants. Take the same lock
  // here, then revalidate and perform every grant/code/refresh write before
  // releasing it. If disable wins, this read observes disabledAt and aborts;
  // if exchange wins, disable waits and revokes the newly upserted grant.
  let outcome:
    | { kind: "invalid" }
    | { kind: "lost"; grantId: string }
    | { kind: "won"; grantId: string; accessToken: string };
  try {
    outcome = await prisma.$transaction(async (tx) => {
      const owners = await tx.$queryRaw<Array<{
        accountKind: "PERSONAL" | "INTEGRATION" | "ADMIN_OPERATOR";
        disabledAt: Date | null;
      }>>`
        SELECT "accountKind", "disabledAt"
        FROM users
        WHERE id = ${code.userId}
        FOR UPDATE
      `;
      const owner = owners[0];
      if (
        !owner ||
        !scopesAllowedForAccount(scopes, owner.accountKind, owner.disabledAt)
      ) {
        return { kind: "invalid" as const };
      }

      // One row per (userId, clientId). The row lock above makes clearing a
      // previous revocation atomic with the paired lifecycle disable path.
      const grant = await tx.agentGrant.upsert({
        where: { userId_clientId: { userId: code.userId, clientId: code.clientId } },
        create: {
          userId: code.userId,
          clientId: code.clientId,
          scopes: scopeString(scopes),
          revokedAt: null,
        },
        update: {
          scopes: scopeString(scopes),
          revokedAt: null,
        },
      });
      const accessToken = await mintAgentTokenForGrant({
        userId: code.userId,
        clientId: code.clientId,
        grantId: grant.id,
        scopes,
        accountKind: owner.accountKind,
      });

      // The row-gated consume remains authoritative for concurrent code
      // presentations; only its winner may persist refresh material.
      const { count } = await tx.oauthAuthCode.updateMany({
        where: { id: code.id, consumedAt: null, expiresAt: { gt: now } },
        data: { consumedAt: now, grantId: grant.id },
      });
      if (count !== 1) {
        return { kind: "lost" as const, grantId: grant.id };
      }
      await tx.oauthRefreshToken.create({
        data: {
          tokenHash: hashToken(refreshToken),
          grantId: grant.id,
          scope: scopeString(scopes),
          expiresAt: refreshExpiresAt,
        },
      });
      return { kind: "won" as const, grantId: grant.id, accessToken };
    });
  } catch {
    // Any signing or database error rolls back the owner check, grant upsert,
    // code consume and refresh creation as one unit.
    return {
      ok: false,
      error: tokenError("server_error", "Could not complete the token exchange."),
    };
  }

  if (outcome.kind === "invalid") {
    return { ok: false, error: tokenError("invalid_grant", "Invalid authorization code.") };
  }
  const grantId = outcome.grantId;
  const wonConsume = outcome.kind === "won";
  const accessToken = outcome.kind === "won" ? outcome.accessToken : "";

  if (!wonConsume) {
    // Lost the race (or the code was consumed/expired between the read and
    // the consume): a second presentation of a used code is the RFC 6749
    // §4.1.2 replay signal — revoke the grant this exchange upserted and all
    // of its refresh tokens. A legitimate concurrent double-submit is
    // punished with a re-consent too; that is the conservative OAuth 2.1
    // stance (any second presentation is treated as possible theft).
    await commitOAuthTokenRevocation(grantId, now, "code_race");
    return {
      ok: false,
      error: tokenError("invalid_grant", "Authorization code was already used."),
    };
  }

  return {
    ok: true,
    issuance: {
      access_token: accessToken,
      token_type: "Bearer",
      expires_in: ACCESS_TOKEN_TTL_SECONDS,
      refresh_token: refreshToken,
      scope: scopeString(scopes),
    },
  };
}

export interface RefreshGrantInput {
  grantType: string;
  refreshToken: unknown;
  clientId: unknown;
}

export async function rotateRefreshToken(
  input: RefreshGrantInput,
): Promise<{ ok: true; issuance: TokenIssuance } | { ok: false; error: TokenError }> {
  if (input.grantType !== "refresh_token") {
    return {
      ok: false,
      error: tokenError(
        "unsupported_grant_type",
        "Only authorization_code and refresh_token grants are supported.",
      ),
    };
  }
  if (typeof input.refreshToken !== "string" || input.refreshToken.length === 0) {
    return { ok: false, error: tokenError("invalid_request", "refresh_token is required.") };
  }
  if (typeof input.clientId !== "string" || input.clientId.length === 0) {
    return { ok: false, error: tokenError("invalid_request", "client_id is required.") };
  }

  const tokenHash = hashToken(input.refreshToken);
  const stored = await prisma.oauthRefreshToken.findUnique({
    where: { tokenHash },
    include: { grant: true },
  });
  if (!stored || stored.grant.clientId !== input.clientId) {
    return { ok: false, error: tokenError("invalid_grant", "Invalid refresh token.") };
  }

  if (stored.grant.revokedAt) {
    return { ok: false, error: tokenError("invalid_grant", "Grant has been revoked.") };
  }
  if (stored.expiresAt.getTime() < Date.now()) {
    return { ok: false, error: tokenError("invalid_grant", "Invalid refresh token.") };
  }

  const scopes = parseScopes(stored.scope);
  const owner = await prisma.user.findUnique({
    where: { id: stored.grant.userId },
    select: { accountKind: true, disabledAt: true },
  });
  if (
    !scopes ||
    !owner ||
    !scopesAllowedForAccount(scopes, owner.accountKind, owner.disabledAt)
  ) {
    return { ok: false, error: tokenError("invalid_grant", "Invalid refresh token.") };
  }

  // Single-use rotation: consume the presented row first, gated on
  // revokedAt: null. Row-level atomicity means concurrent replays have
  // exactly one winner; a count of 0 means the token was already rotated
  // (replayed) or never existed — either way, RFC 6749 §10.4 says treat it
  // as a possible theft and revoke the whole grant.
  const now = new Date();
  const { count } = await prisma.oauthRefreshToken.updateMany({
    where: { id: stored.id, revokedAt: null },
    data: { revokedAt: now },
  });
  if (count === 0) {
    await commitOAuthTokenRevocation(stored.grantId, now, "refresh_replay");
    return {
      ok: false,
      error: tokenError(
        "invalid_grant",
        "Refresh token has already been used; the grant has been revoked.",
      ),
    };
  }

  let accessToken: string;
  try {
    accessToken = await mintAgentTokenForGrant({
      userId: stored.grant.userId,
      clientId: stored.grant.clientId,
      grantId: stored.grant.id,
      scopes,
      accountKind: owner.accountKind,
    });
  } catch {
    // The presented token is already consumed (rotation is single-use);
    // surface the deployment misconfiguration without minting anything.
    return {
      ok: false,
      error: tokenError(
        "server_error",
        "Token signing is not configured; contact the operator.",
      ),
    };
  }
  const refreshToken = generateToken();

  await prisma.oauthRefreshToken.create({
    data: {
      tokenHash: hashToken(refreshToken),
      grantId: stored.grantId,
      scope: scopeString(scopes),
      expiresAt: new Date(now.getTime() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000),
    },
  });

  return {
    ok: true,
    issuance: {
      access_token: accessToken,
      token_type: "Bearer",
      expires_in: ACCESS_TOKEN_TTL_SECONDS,
      refresh_token: refreshToken,
      scope: scopeString(scopes),
    },
  };
}

export { AUTH_CODE_TTL_SECONDS, REFRESH_TOKEN_TTL_DAYS, ACCESS_TOKEN_TTL_SECONDS };
