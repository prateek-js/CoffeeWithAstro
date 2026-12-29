/**
 * Unit tests for the authorization endpoint's validation rules
 * (lib/oauth-authorize.ts, TASK-053 Phase 2): PKCE required and S256 only,
 * exact-match redirect URIs, no implicit flow, unknown/over-broad scopes
 * rejected, and the fatal-vs-client error split that decides whether the
 * browser may be redirected.
 */
import {
  parseAuthorizeQuery,
  registeredRedirectUris,
  validateAuthorizeQuery,
  type AuthorizeQuery,
  type RegisteredClient,
} from "./oauth-authorize";

const CLIENT: RegisteredClient = {
  id: "client-1",
  name: "Claude Desktop",
  redirectUris: ["https://claude.ai/callback", "http://localhost:54321/cb"],
};

const VERIFIER = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
const CHALLENGE = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";

function query(overrides: Partial<Record<string, string>> = {}): AuthorizeQuery {
  return parseAuthorizeQuery(
    new URLSearchParams({
      client_id: "client-1",
      redirect_uri: "https://claude.ai/callback",
      response_type: "code",
      scope: "chat",
      state: "state-123",
      code_challenge: CHALLENGE,
      code_challenge_method: "S256",
      ...overrides,
    }),
  );
}

function withMissing(overrides: Record<string, string>, missing: string): AuthorizeQuery {
  const parsed = parseAuthorizeQuery(new URLSearchParams(overrides));
  const clone = { ...parsed } as Record<string, unknown>;
  clone[missing] = missing === "scope" || missing === "state" ||
    missing === "codeChallenge" || missing === "codeChallengeMethod"
    ? null
    : "";
  return clone as unknown as AuthorizeQuery;
}

describe("validateAuthorizeQuery", () => {
  it("accepts a fully-formed request", () => {
    const result = validateAuthorizeQuery(query(), CLIENT);
    expect(result).toEqual({
      kind: "ok",
      redirectUri: "https://claude.ai/callback",
      scopes: ["chat"],
    });
  });

  it("fatal: missing client_id", () => {
    const result = validateAuthorizeQuery(
      query({ client_id: "" }),
      CLIENT,
    );
    expect(result).toMatchObject({ kind: "fatal", error: "invalid_request" });
  });

  it("fatal: unknown client", () => {
    const result = validateAuthorizeQuery(query(), null);
    expect(result).toMatchObject({ kind: "fatal", error: "invalid_request" });
  });

  it("fatal: client with no registered redirect URIs", () => {
    const result = validateAuthorizeQuery(query(), {
      id: "client-1",
      name: "X",
      redirectUris: [],
    });
    expect(result).toMatchObject({ kind: "fatal" });
  });

  it("fatal: redirect_uri not an exact registered match (prefix, suffix, case, added path)", () => {
    for (const evil of [
      "https://claude.ai/callback/extra",
      "https://claude.ai/callback?",
      "https://evil.com/callback",
      "https://claude.ai/CALLBACK",
      "https://claude.ai/call",
    ]) {
      const result = validateAuthorizeQuery(query({ redirect_uri: evil }), CLIENT);
      expect(result).toMatchObject({
        kind: "fatal",
        error: "invalid_request",
      });
      if (result.kind === "fatal") {
        expect(result.errorDescription).toMatch(/exact|match|registered/i);
      }
    }
  });

  it("fatal: missing redirect_uri", () => {
    const result = validateAuthorizeQuery(
      withMissing(
        {
          client_id: "client-1",
          response_type: "code",
          scope: "chat",
          code_challenge: CHALLENGE,
          code_challenge_method: "S256",
        },
        "redirectUri",
      ),
      CLIENT,
    );
    expect(result).toMatchObject({ kind: "fatal" });
  });

  it("fatal: registered but scheme-disallowed redirect URI (e.g. non-loopback http)", () => {
    const dodgyClient: RegisteredClient = {
      id: "client-2",
      name: "X",
      redirectUris: ["http://example.com/cb"],
    };
    const result = validateAuthorizeQuery(query({ redirect_uri: "http://example.com/cb" }), dodgyClient);
    expect(result).toMatchObject({ kind: "fatal" });
  });

  it("client error: response_type=token (implicit flow) rejected", () => {
    const result = validateAuthorizeQuery(query({ response_type: "token" }), CLIENT);
    expect(result).toEqual({
      kind: "client",
      redirectUri: "https://claude.ai/callback",
      error: "unsupported_response_type",
      errorDescription: "Only response_type=code is supported.",
    });
  });

  it("client error: missing response_type rejected", () => {
    const result = validateAuthorizeQuery(query({ response_type: "" }), CLIENT);
    expect(result).toMatchObject({ kind: "client", error: "unsupported_response_type" });
  });

  it("client error: PKCE required (no code_challenge)", () => {
    const result = validateAuthorizeQuery(query({ code_challenge: "" }), CLIENT);
    expect(result).toMatchObject({ kind: "client", error: "invalid_request" });
    if (result.kind === "client") {
      expect(result.errorDescription).toMatch(/PKCE is required/);
    }
  });

  it("client error: plain method rejected (S256 only)", () => {
    const result = validateAuthorizeQuery(
      query({ code_challenge_method: "plain", code_challenge: VERIFIER }),
      CLIENT,
    );
    expect(result).toMatchObject({ kind: "client", error: "invalid_request" });
    if (result.kind === "client") {
      expect(result.errorDescription).toMatch(/S256/);
    }
  });

  it("client error: malformed code_challenge", () => {
    const result = validateAuthorizeQuery(query({ code_challenge: "tooshort" }), CLIENT);
    expect(result).toMatchObject({ kind: "client", error: "invalid_request" });
  });

  it("client error: unknown scope", () => {
    const result = validateAuthorizeQuery(query({ scope: "chat admin" }), CLIENT);
    expect(result).toMatchObject({ kind: "client", error: "invalid_scope" });
  });

  it("recognizes the three integration write scopes during query validation", () => {
    const result = validateAuthorizeQuery(
      query({ scope: "charts:write questions:write charts:delete" }),
      CLIENT,
    );

    expect(result).toEqual({
      kind: "ok",
      redirectUri: "https://claude.ai/callback",
      scopes: ["charts:delete", "charts:write", "questions:write"],
    });
  });

  it("client error: over-broad/duplicated scope", () => {
    const result = validateAuthorizeQuery(query({ scope: "chat chat" }), CLIENT);
    expect(result).toMatchObject({ kind: "client", error: "invalid_scope" });
  });

  it("client error: empty scope", () => {
    const result = validateAuthorizeQuery(query({ scope: "" }), CLIENT);
    expect(result).toMatchObject({ kind: "client", error: "invalid_scope" });
  });

  it("client errors carry the redirect_uri so the page can redirect back", () => {
    const result = validateAuthorizeQuery(query({ scope: "nope" }), CLIENT);
    expect(result.kind === "client" && result.redirectUri === "https://claude.ai/callback").toBe(true);
  });

  it("accepts loopback http redirect URIs registered by the client", () => {
    const loopbackClient: RegisteredClient = {
      id: "client-3",
      name: "CLI tool",
      redirectUris: ["http://localhost:54321/cb"],
    };
    const result = validateAuthorizeQuery(query({ redirect_uri: "http://localhost:54321/cb" }), loopbackClient);
    expect(result).toMatchObject({ kind: "ok", scopes: ["chat"] });
  });
});

describe("parseAuthorizeQuery and registeredRedirectUris", () => {
  it("parses the standard query names", () => {
    const parsed = parseAuthorizeQuery(
      new URLSearchParams({ client_id: "c1", redirect_uri: "https://x.co/cb", scope: "chat" }),
    );
    expect(parsed.clientId).toBe("c1");
    expect(parsed.redirectUri).toBe("https://x.co/cb");
    expect(parsed.scope).toBe("chat");
    expect(parsed.state).toBeNull();
    expect(parsed.responseType).toBeNull();
  });

  it("filters non-string redirect URI entries from stored JSON", () => {
    expect(registeredRedirectUris(null)).toEqual([]);
    expect(registeredRedirectUris({ id: "x", name: "x", redirectUris: "not-an-array" })).toEqual([]);
    expect(
      registeredRedirectUris({ id: "x", name: "x", redirectUris: ["https://a.co/cb", 42, null] }),
    ).toEqual(["https://a.co/cb"]);
  });
});
