import { isAllowedRedirectUri, isValidCodeChallenge, OAuthScope, parseScopes } from "@/lib/oauth";

/**
 * Validation for the authorization endpoint (TASK-053, Phase 2), split out
 * of the /oauth/authorize page so the rules are unit-testable without
 * rendering React (the page owns only the HTTP/HTML shell).
 *
 * Two failure classes per RFC 6749 §4.1.2.1:
 *  - `fatal` errors (unknown client, bad/missing redirect_uri) MUST NOT
 *    redirect — the browser would be bounced to an unvalidated URI. The
 *    page renders a 400 error instead.
 *  - `client` errors (bad scope, missing PKCE, wrong response_type) are
 *    safe to send back to the (now-validated) redirect_uri with
 *    error=...&state=..., which is what the client's own error UI expects.
 */

export interface AuthorizeQuery {
  clientId: string;
  redirectUri: string;
  scope: string | null;
  state: string | null;
  codeChallenge: string | null;
  codeChallengeMethod: string | null;
  responseType: string | null;
}

export interface RegisteredClient {
  id: string;
  name: string;
  redirectUris: unknown;
}

export type AuthorizeValidation =
  | { kind: "ok"; redirectUri: string; scopes: OAuthScope[] }
  | { kind: "fatal"; error: string; errorDescription: string }
  | { kind: "client"; redirectUri: string; error: string; errorDescription: string };

export function parseAuthorizeQuery(searchParams: URLSearchParams): AuthorizeQuery {
  return {
    clientId: searchParams.get("client_id") ?? "",
    redirectUri: searchParams.get("redirect_uri") ?? "",
    scope: searchParams.get("scope"),
    state: searchParams.get("state"),
    codeChallenge: searchParams.get("code_challenge"),
    codeChallengeMethod: searchParams.get("code_challenge_method"),
    responseType: searchParams.get("response_type"),
  };
}

export function registeredRedirectUris(client: RegisteredClient | null): string[] {
  if (!client || !Array.isArray(client.redirectUris)) return [];
  return (client.redirectUris as unknown[]).filter(
    (uri): uri is string => typeof uri === "string",
  );
}

export function validateAuthorizeQuery(
  query: AuthorizeQuery,
  client: RegisteredClient | null,
): AuthorizeValidation {
  if (!query.clientId) {
    return fatal("invalid_request", "client_id is required.");
  }
  if (!client) {
    return fatal("invalid_request", `Unknown client_id: ${query.clientId}`);
  }
  const uris = registeredRedirectUris(client);
  if (uris.length === 0) {
    return fatal("invalid_request", "Client has no registered redirect URIs.");
  }
  if (!query.redirectUri) {
    return fatal("invalid_request", "redirect_uri is required.");
  }
  // Exact match against the registered list (RFC 6749 §3.1.2.3): no
  // normalization, no prefix or suffix matching.
  if (!uris.includes(query.redirectUri)) {
    return fatal(
      "invalid_request",
      "redirect_uri does not exactly match any registered redirect URI.",
    );
  }
  if (!isAllowedRedirectUri(query.redirectUri)) {
    return fatal("invalid_request", "redirect_uri scheme is not allowed.");
  }

  if (query.responseType !== "code") {
    // Covers the implicit flow's response_type=token and malformed values.
    return clientError(
      query.redirectUri,
      "unsupported_response_type",
      "Only response_type=code is supported.",
    );
  }

  if (query.codeChallengeMethod && query.codeChallengeMethod !== "S256") {
    // OAuth 2.1: PKCE with S256 only; "plain" is rejected outright.
    return clientError(
      query.redirectUri,
      "invalid_request",
      "code_challenge_method must be S256; plain is not accepted.",
    );
  }
  if (!query.codeChallenge) {
    return clientError(
      query.redirectUri,
      "invalid_request",
      "PKCE is required: pass code_challenge (S256).",
    );
  }
  if (!isValidCodeChallenge(query.codeChallenge)) {
    return clientError(query.redirectUri, "invalid_request", "code_challenge is malformed.");
  }

  const scopes = parseScopes(query.scope);
  if (!scopes) {
    return clientError(
      query.redirectUri,
      "invalid_scope",
      "scope must be a space-separated list of known scopes (chat, charts:read, readings:read) without duplicates.",
    );
  }

  return { kind: "ok", redirectUri: query.redirectUri, scopes };
}

function fatal(error: string, errorDescription: string): AuthorizeValidation {
  return { kind: "fatal", error, errorDescription };
}

function clientError(
  redirectUri: string,
  error: string,
  errorDescription: string,
): AuthorizeValidation {
  return { kind: "client", redirectUri, error, errorDescription };
}
