/**
 * Unit tests for the OAuth server's shared validation helpers
 * (lib/oauth.ts, TASK-053 Phase 2). The module is dependency-free, so
 * these run against the real implementation with no mocks.
 */
import {
  deriveCodeChallenge,
  generateToken,
  hashToken,
  isAllowedRedirectUri,
  isKnownScope,
  isValidCodeChallenge,
  isValidCodeVerifier,
  parseScopes,
  rateLimit,
  validateRegistrationBody,
} from "./oauth";

describe("parseScopes", () => {
  it("accepts known scopes and returns them sorted (codepoint order, matching the backend's sorted())", () => {
    expect(parseScopes("readings:read chat charts:read")).toEqual([
      "charts:read",
      "chat",
      "readings:read",
    ]);
    expect(parseScopes("chat")).toEqual(["chat"]);
  });

  it("rejects unknown scopes", () => {
    expect(parseScopes("chat admin")).toBeNull();
    expect(parseScopes("chats")).toBeNull();
  });

  it("rejects duplicates (over-broad scope smuggling)", () => {
    expect(parseScopes("chat chat")).toBeNull();
  });

  it("rejects empty and missing scope params", () => {
    expect(parseScopes(null)).toBeNull();
    expect(parseScopes("")).toBeNull();
    expect(parseScopes("   ")).toBeNull();
  });

  it("isKnownScope matches exactly (no prefix games)", () => {
    expect(isKnownScope("chat")).toBe(true);
    expect(isKnownScope("chat:extra")).toBe(false);
    expect(isKnownScope("CHAT")).toBe(false);
  });
});

describe("isAllowedRedirectUri", () => {
  it("accepts https URIs", () => {
    expect(isAllowedRedirectUri("https://claude.ai/api/oauth/claude/callback")).toBe(true);
    expect(isAllowedRedirectUri("https://chatgpt.com/connector_redirect")).toBe(true);
  });

  it("accepts http loopback URIs (any port)", () => {
    expect(isAllowedRedirectUri("http://localhost:8765/callback")).toBe(true);
    expect(isAllowedRedirectUri("http://127.0.0.1/callback")).toBe(true);
    expect(isAllowedRedirectUri("http://[::1]:9933/cb")).toBe(true);
  });

  it("rejects plain http on non-loopback hosts (even localhost lookalikes)", () => {
    expect(isAllowedRedirectUri("http://example.com/cb")).toBe(false);
    expect(isAllowedRedirectUri("http://localhost.evil.com/cb")).toBe(false);
    expect(isAllowedRedirectUri("http://127.0.0.1.evil.com/cb")).toBe(false);
  });

  it("rejects custom schemes and other schemes", () => {
    expect(isAllowedRedirectUri("myapp://callback")).toBe(false);
    expect(isAllowedRedirectUri("ftp://localhost/cb")).toBe(false);
    expect(isAllowedRedirectUri("javascript://alert(1)")).toBe(false);
  });

  it("rejects garbage and URIs with credentials or query/hash", () => {
    expect(isAllowedRedirectUri("not a url")).toBe(false);
    expect(isAllowedRedirectUri("")).toBe(false);
    expect(isAllowedRedirectUri("https://user:pass@example.com/cb")).toBe(false);
    expect(isAllowedRedirectUri("https://example.com/cb?x=1")).toBe(false);
    expect(isAllowedRedirectUri("https://example.com/cb#frag")).toBe(false);
  });
});

describe("validateRegistrationBody", () => {
  it("accepts a valid registration", () => {
    const result = validateRegistrationBody({
      client_name: "Claude Desktop",
      redirect_uris: ["https://claude.ai/callback", "http://localhost:54321/cb"],
    });
    expect(result).toEqual({
      ok: true,
      name: "Claude Desktop",
      redirectUris: ["https://claude.ai/callback", "http://localhost:54321/cb"],
    });
  });

  it("trims client_name and rejects empty or oversized names", () => {
    expect(validateRegistrationBody({ client_name: "  X  ", redirect_uris: ["https://a.co/cb"] })).toEqual({
      ok: true,
      name: "X",
      redirectUris: ["https://a.co/cb"],
    });
    expect(validateRegistrationBody({ client_name: "", redirect_uris: ["https://a.co/cb"] }).ok).toBe(false);
    expect(
      validateRegistrationBody({ client_name: "a".repeat(101), redirect_uris: ["https://a.co/cb"] }).ok,
    ).toBe(false);
    expect(validateRegistrationBody({ redirect_uris: ["https://a.co/cb"] }).ok).toBe(false);
    expect(validateRegistrationBody({ client_name: 42, redirect_uris: ["https://a.co/cb"] }).ok).toBe(false);
  });

  it("rejects missing/empty/non-array redirect_uris", () => {
    expect(validateRegistrationBody({ client_name: "X" }).ok).toBe(false);
    expect(validateRegistrationBody({ client_name: "X", redirect_uris: [] }).ok).toBe(false);
    expect(validateRegistrationBody({ client_name: "X", redirect_uris: "https://a.co" }).ok).toBe(false);
  });

  it("rejects disallowed redirect URIs inside the array", () => {
    const result = validateRegistrationBody({
      client_name: "X",
      redirect_uris: ["https://good.co/cb", "http://evil.com/cb"],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/loopback/);
  });

  it("rejects duplicates and oversized arrays/URIs", () => {
    expect(
      validateRegistrationBody({
        client_name: "X",
        redirect_uris: ["https://a.co/cb", "https://a.co/cb"],
      }).ok,
    ).toBe(false);
    expect(
      validateRegistrationBody({ client_name: "X", redirect_uris: Array(11).fill("https://a.co/cb") }).ok,
    ).toBe(false);
    expect(
      validateRegistrationBody({ client_name: "X", redirect_uris: [`https://a.co/${"x".repeat(512)}`] }).ok,
    ).toBe(false);
  });
});

describe("PKCE helpers", () => {
  it("accepts valid S256 verifiers (43-128 unreserved chars)", () => {
    expect(isValidCodeVerifier("a".repeat(43))).toBe(true);
    expect(isValidCodeVerifier("a".repeat(128))).toBe(true);
    expect(isValidCodeVerifier("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe(true);
  });

  it("rejects plain/short/long verifiers and illegal characters", () => {
    expect(isValidCodeVerifier("a".repeat(42))).toBe(false);
    expect(isValidCodeVerifier("a".repeat(129))).toBe(false);
    expect(isValidCodeVerifier("short")).toBe(false);
    expect(isValidCodeVerifier(`${"a".repeat(42)}+`)).toBe(false);
    expect(isValidCodeVerifier(`${"a".repeat(40)}<script>`)).toBe(false);
  });

  it("rejects plain-method challenges by shape when they are not S256-shaped", () => {
    // A "plain" challenge is the raw verifier; if it's a legal verifier this
    // helper can't tell — the endpoint enforces method=S256 separately.
    expect(isValidCodeChallenge("a".repeat(43))).toBe(true);
    expect(isValidCodeChallenge("short")).toBe(false);
  });

  it("derives the RFC 7636 appendix-B test vector", () => {
    // The spec's own example: verifier -> challenge.
    const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    expect(deriveCodeChallenge(verifier)).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });
});

describe("token hashing and generation", () => {
  it("hashes deterministically and never returns the input", () => {
    const hash = hashToken("some-secret-code");
    expect(hash).not.toContain("some-secret-code");
    expect(hashToken("some-secret-code")).toBe(hash);
    expect(hashToken("other")).not.toBe(hash);
  });

  it("generates base64url tokens with adequate entropy", () => {
    const token = generateToken();
    expect(token).toMatch(/^[\w-]+$/);
    expect(token.length).toBeGreaterThanOrEqual(40);
    expect(generateToken()).not.toBe(token);
  });
});

describe("rateLimit", () => {
  it("allows up to the limit then rejects with retry-after", () => {
    const key = `test-${Math.random()}`;
    for (let i = 0; i < 3; i += 1) {
      expect(rateLimit(key, 3, 60_000).ok).toBe(true);
    }
    const rejected = rateLimit(key, 3, 60_000);
    expect(rejected.ok).toBe(false);
    expect(rejected.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("keys are independent", () => {
    const a = `a-${Math.random()}`;
    const b = `b-${Math.random()}`;
    expect(rateLimit(a, 1, 60_000).ok).toBe(true);
    expect(rateLimit(a, 1, 60_000).ok).toBe(false);
    expect(rateLimit(b, 1, 60_000).ok).toBe(true);
  });
});
