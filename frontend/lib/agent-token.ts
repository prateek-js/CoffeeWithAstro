import { SignJWT } from "jose";

import { scopesAllowedForAccount } from "./integration-oauth";
import { OAUTH_SCOPES, type OAuthScope } from "./oauth";

/**
 * Mints the FastAPI backend's agent token (TASK-053) from the Next.js side.
 *
 * This is the OAuth server's access token: `/oauth/token` returns it as
 * `access_token`, and MCP clients send it as `Authorization: Bearer` to
 * `/agent/v1/*` and `/mcp`, where `backend/app/agent_auth.py`'s
 * `verify_agent_token`/`get_agent_user` verify it.
 *
 * The claim shape, algorithm, audience, and TTL deliberately mirror
 * `mint_agent_token` exactly (HS256, key AGENT_TOKEN_SECRET, aud
 * "cwa-agent", sub/scope/client_id/grant_id/iat/exp, ~1h) — there must be
 * exactly one agent-token wire format, and Phase 1 already taught the
 * backend to verify this one. Only the scope list is asserted here in
 * sorted order to match the backend's `sorted(set(scopes))` minting, so
 * identical grants mint byte-identical claims on either side.
 *
 * Mirrors `lib/backend-token.ts`'s pattern for the web/mobile token: a
 * purpose-built HS256 JWT signed with its own secret, failing closed when
 * the secret is not configured. Phase 1's backend config validator rejects
 * deployments where AGENT_TOKEN_SECRET is unset, the dev placeholder, or
 * equal to SECRET_KEY; this frontend helper does the same (unset, or equal
 * to AUTH_SECRET — the frontend's name for the same key as the backend's
 * SECRET_KEY — throws) for the same reason: one leaked/guessed key must
 * not forge both token types. Failing at mint time means a misconfigured
 * deployment surfaces on the first /oauth/token exchange instead of
 * silently issuing cross-compatible tokens.
 */

export const AGENT_AUDIENCE = "cwa-agent";
export const AGENT_TOKEN_TTL_SECONDS = 3600; // ~1h, matching the backend's mint_agent_token default

/** The scopes backend/app/agent_auth.py accepts (Phase 1). Keep in sync. */
const AGENT_SCOPES = OAUTH_SCOPES;
const JWT_ALGORITHM = "HS256";

function getAgentSecret(): string {
  const secret = process.env.AGENT_TOKEN_SECRET;
  if (!secret) {
    throw new Error(
      "AGENT_TOKEN_SECRET is not configured; cannot mint an agent token.",
    );
  }
  // Defense in depth mirroring backend/app/config.py's validator: a shared
  // key would let an agent token be replayed as a full web/mobile token
  // (or vice versa). Fail closed rather than mint cross-compatible tokens.
  const authSecret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (authSecret && secret === authSecret) {
    throw new Error(
      "AGENT_TOKEN_SECRET must differ from AUTH_SECRET: agent tokens need their own signing key.",
    );
  }
  return secret;
}

function toSecretKey(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

/**
 * Signs an agent token for an approved grant. Throws when a scope is
 * unknown or the list is empty — the same contract as the backend's
 * `mint_agent_token`, so a bug here fails loudly instead of minting a
 * token the backend would 401.
 */
export async function mintAgentTokenForGrant(params: {
  userId: string;
  clientId: string;
  grantId: string;
  scopes: string[];
  accountKind?: "PERSONAL" | "INTEGRATION" | "ADMIN_OPERATOR";
  expiresInSeconds?: number;
}): Promise<string> {
  const scopeList = Array.from(new Set(params.scopes)).sort();
  const unknown = scopeList.filter(
    (scope) => !(AGENT_SCOPES as readonly string[]).includes(scope),
  );
  if (unknown.length > 0) {
    throw new Error(`Unknown agent scope(s): ${unknown.join(", ")}`);
  }
  if (scopeList.length === 0) {
    throw new Error("An agent token needs at least one scope");
  }
  const accountKind = params.accountKind ?? "PERSONAL";
  if (!scopesAllowedForAccount(scopeList as OAuthScope[], accountKind, null)) {
    throw new Error(
      "Partner write scopes are restricted to only enabled integration accounts.",
    );
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const expiresInSeconds = params.expiresInSeconds ?? AGENT_TOKEN_TTL_SECONDS;

  return await new SignJWT({
    aud: AGENT_AUDIENCE,
    scope: scopeList.join(" "),
    client_id: params.clientId,
    grant_id: params.grantId,
    ...(accountKind === "INTEGRATION" ? { account_kind: "INTEGRATION" } : {}),
  })
    .setProtectedHeader({ alg: JWT_ALGORITHM })
    .setSubject(params.userId)
    .setIssuedAt(nowSeconds)
    .setExpirationTime(nowSeconds + expiresInSeconds)
    .sign(toSecretKey(getAgentSecret()));
}
