import { createHash, randomBytes, timingSafeEqual } from "crypto";

import { INTEGRATION_WRITE_SCOPES } from "./integration-oauth";

/**
 * Shared state and validation for the OAuth 2.1 authorization server
 * (TASK-053, Phase 2): the scope registry the consent page renders in
 * plain words, redirect-URI rules, PKCE checks, and the hashing helpers
 * that keep raw codes/refresh tokens out of the database.
 *
 * Routes own the HTTP shape (RFC 6749 `error`/`error_description` JSON);
 * this module owns the rules. Everything here is dependency-free (node
 * crypto only, no Prisma, no Auth.js) so route tests can import it without
 * dragging the Auth.js stack into their module graph — the same trick
 * `lib/same-origin.ts` uses.
 */

/** The scopes backend/app/agent_auth.py accepts (Phase 1). Keep in sync. */
export const OAUTH_SCOPES = [
  "chat",
  "charts:read",
  "readings:read",
  ...INTEGRATION_WRITE_SCOPES,
] as const;
export type OAuthScope = (typeof OAUTH_SCOPES)[number];

/** Plain-words descriptions shown on the consent page. */
export const SCOPE_DESCRIPTIONS: Record<OAuthScope, string> = {
  chat: "Ask the AI astrologer questions on your behalf",
  "charts:read": "See the birth charts you have saved",
  "readings:read": "See your saved readings",
  "charts:write": "Create birth charts on your behalf",
  "questions:write": "Submit questions about your birth charts",
  "charts:delete": "Permanently delete your birth charts",
};

export function isKnownScope(scope: string): scope is OAuthScope {
  return (OAUTH_SCOPES as readonly string[]).includes(scope);
}

/**
 * Parses a space-separated scope string, rejecting the request if any
 * token is unknown or duplicated (over-broad or malformed scopes must fail
 * at the authorize endpoint, never silently narrow). Returns the scopes in
 * sorted order — the same normalization both token minters apply.
 */
export function parseScopes(
  scopeParam: string | null | undefined,
): OAuthScope[] | null {
  if (!scopeParam) return null;
  const tokens = scopeParam.split(" ").filter((token) => token.length > 0);
  if (tokens.length === 0) return null;
  const unique = new Set(tokens);
  if (unique.size !== tokens.length) return null;
  for (const token of unique) {
    if (!isKnownScope(token)) return null;
  }
  return Array.from(unique).sort() as OAuthScope[];
}

/**
 * RFC 8252 §7.3 loopback check: an http:// redirect URI is allowed only on
 * the IPv4/IPv6 loopback hosts, with any port. Everything else must be
 * https (custom schemes are out: MCP clients here are web or native apps
 * that can use loopback, and a custom-scheme allowlist is an open-redirect
 * liability this server does not need).
 */
export function isAllowedRedirectUri(rawUri: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUri);
  } catch {
    return false;
  }
  if (parsed.username || parsed.password) return false;
  if (parsed.search || parsed.hash) return false;
  if (parsed.protocol === "https:") return true;
  if (parsed.protocol === "http:") {
    const hostname = parsed.hostname.toLowerCase();
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
  }
  return false;
}

/** Validates a dynamically registered client (RFC 7591 §2) server-side. */
export function validateRegistrationBody(body: {
  redirect_uris?: unknown;
  client_name?: unknown;
}): { ok: true; name: string; redirectUris: string[] } | { ok: false; error: string } {
  const rawUris = body.redirect_uris;
  if (!Array.isArray(rawUris) || rawUris.length === 0) {
    return { ok: false, error: "redirect_uris must be a non-empty array of exact redirect URIs" };
  }
  if (rawUris.length > 10) {
    return { ok: false, error: "redirect_uris accepts at most 10 entries" };
  }
  const redirectUris: string[] = [];
  for (const raw of rawUris) {
    if (typeof raw !== "string" || raw.length === 0 || raw.length > 512) {
      return { ok: false, error: "each redirect_uri must be a string of at most 512 characters" };
    }
    if (!isAllowedRedirectUri(raw)) {
      return {
        ok: false,
        error:
          "each redirect_uri must be https://, or http:// on localhost/127.0.0.1/[::1] (loopback apps only)",
      };
    }
    if (redirectUris.includes(raw)) {
      return { ok: false, error: "redirect_uris must not contain duplicates" };
    }
    redirectUris.push(raw);
  }

  const rawName = body.client_name;
  if (typeof rawName !== "string") {
    return { ok: false, error: "client_name is required" };
  }
  const name = rawName.trim();
  if (name.length === 0 || name.length > 100) {
    return { ok: false, error: "client_name must be 1-100 characters" };
  }

  return { ok: true, name, redirectUris };
}

/**
 * PKCE S256 verifier check (RFC 7636 §4.1): 43-128 chars from the
 * unreserved set. `plain` is deliberately not accepted anywhere — OAuth
 * 2.1 requires S256.
 */
export function isValidCodeVerifier(verifier: string): boolean {
  return /^[\w\-._~]{43,128}$/.test(verifier);
}

export function isValidCodeChallenge(challenge: string): boolean {
  // base64url of a SHA-256 digest is always exactly 43 unreserved chars.
  return /^[\w\-._~]{43,128}$/.test(challenge) && challenge.length >= 43;
}

/** S256 transform: BASE64URL-ENCODE(SHA256(ASCII(code_verifier))). */
export function deriveCodeChallenge(verifier: string): string {
  return createHash("sha256").update(verifier, "ascii").digest("base64url");
}

/** Constant-time string comparison (length-independent early exit avoided). */
export function stringsEqual(a: string, b: string): boolean {
  const bufferA = Buffer.from(a, "utf8");
  const bufferB = Buffer.from(b, "utf8");
  if (bufferA.length !== bufferB.length) {
    // Still burn a comparison so timing does not leak the length difference.
    timingSafeEqual(bufferA, bufferA);
    return false;
  }
  return timingSafeEqual(bufferA, bufferB);
}

/** 32 random bytes, base64url — the entropy for codes and tokens. */
export function generateToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** Only ever the SHA-256 of a code/refresh token is persisted or logged. */
export function hashToken(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("base64");
}

/**
 * Fixed window rate limiter for unauthenticated endpoints (dynamic
 * registration is anonymous by RFC 7591, so it needs a cheap abuse bound).
 * Keyed by caller and window; state is per-process, which is enough to
 * make scripted abuse expensive without claiming global limits.
 */
const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { ok: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const bucket = rateLimitBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    rateLimitBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, retryAfterSeconds: 0 };
  }
  bucket.count += 1;
  if (bucket.count > limit) {
    return {
      ok: false,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }
  return { ok: true, retryAfterSeconds: 0 };
}

/** RFC 6749 §5.2 error response shape shared by all OAuth endpoints. */
export function oauthErrorResponse(
  status: number,
  error: string,
  errorDescription: string,
): Response {
  return Response.json(
    { error, error_description: errorDescription },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}
