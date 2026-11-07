/**
 * Route-level tests for POST /oauth/token (TASK-053, Phase 2).
 *
 * lib/oauth-token.ts (the grant logic) has its own suite; these cover the
 * handler's own concerns: content-type negotiation (form-encoded vs JSON),
 * RFC 6749 §5.2 error mapping/status codes, and Cache-Control: no-store on
 * every response. The grant logic is mocked so these tests never depend on
 * prisma.
 */
import { NextRequest } from "next/server";

jest.mock("@/lib/oauth-token", () => ({
  exchangeAuthorizationCode: jest.fn(),
  rotateRefreshToken: jest.fn(),
  ACCESS_TOKEN_TTL_SECONDS: 3600,
}));

import { exchangeAuthorizationCode, rotateRefreshToken } from "@/lib/oauth-token";

import { POST } from "./route";

const mockedExchange = exchangeAuthorizationCode as jest.Mock;
const mockedRotate = rotateRefreshToken as jest.Mock;

const OK_ISSUANCE = {
  ok: true,
  issuance: {
    access_token: "agent-jwt",
    token_type: "Bearer",
    expires_in: 3600,
    refresh_token: "raw-refresh",
    scope: "chat",
  },
};

function formRequest(body: Record<string, string>): NextRequest {
  return new NextRequest("http://localhost/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body).toString(),
  });
}

function jsonRequest(body: unknown): NextRequest {
  return new NextRequest("http://localhost/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /oauth/token", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedExchange.mockResolvedValue(OK_ISSUANCE);
    mockedRotate.mockResolvedValue(OK_ISSUANCE);
  });

  it("handles a form-encoded authorization_code request and maps fields to the lib input", async () => {
    const response = await POST(
      formRequest({
        grant_type: "authorization_code",
        code: "the-code",
        redirect_uri: "https://claude.ai/callback",
        client_id: "client-1",
        code_verifier: "v".repeat(43),
      }),
    );
    expect(response.status).toBe(200);
    expect(mockedExchange).toHaveBeenCalledWith({
      grantType: "authorization_code",
      code: "the-code",
      redirectUri: "https://claude.ai/callback",
      clientId: "client-1",
      codeVerifier: "v".repeat(43),
    });
    expect(mockedRotate).not.toHaveBeenCalled();
    const body = await response.json();
    expect(body.access_token).toBe("agent-jwt");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("handles a JSON authorization_code request (MCP client SDK shape)", async () => {
    const response = await POST(
      jsonRequest({
        grant_type: "authorization_code",
        code: "the-code",
        redirect_uri: "https://claude.ai/callback",
        client_id: "client-1",
        code_verifier: "v".repeat(43),
      }),
    );
    expect(response.status).toBe(200);
    expect(mockedExchange).toHaveBeenCalled();
  });

  it("routes refresh_token grants to the rotation logic", async () => {
    const response = await POST(
      formRequest({
        grant_type: "refresh_token",
        refresh_token: "raw-refresh",
        client_id: "client-1",
      }),
    );
    expect(response.status).toBe(200);
    expect(mockedRotate).toHaveBeenCalledWith({
      grantType: "refresh_token",
      refreshToken: "raw-refresh",
      clientId: "client-1",
    });
    expect(mockedExchange).not.toHaveBeenCalled();
  });

  it("returns 400 unsupported_grant_type for anything else (password, client_credentials, implicit)", async () => {
    for (const grantType of ["password", "client_credentials", "implicit", ""]) {
      const response = await POST(formRequest({ grant_type: grantType }));
      expect(response.status).toBe(400);
      const body = await response.json();
      expect(body.error).toBe("unsupported_grant_type");
      expect(typeof body.error_description).toBe("string");
      expect(response.headers.get("cache-control")).toBe("no-store");
    }
    expect(mockedExchange).not.toHaveBeenCalled();
    expect(mockedRotate).not.toHaveBeenCalled();
  });

  it("maps lib errors to RFC 6749 JSON with their status", async () => {
    mockedExchange.mockResolvedValue({
      ok: false,
      error: { code: "invalid_grant", description: "Invalid authorization code.", status: 400 },
    });
    const response = await POST(
      formRequest({ grant_type: "authorization_code", code: "x", redirect_uri: "y", client_id: "z", code_verifier: "v".repeat(43) }),
    );
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toBe("invalid_grant");
    expect(body.error_description).toBe("Invalid authorization code.");
  });

  it("maps invalid_client to 401", async () => {
    mockedRotate.mockResolvedValue({
      ok: false,
      error: { code: "invalid_client", description: "nope", status: 401 },
    });
    const response = await POST(
      formRequest({ grant_type: "refresh_token", refresh_token: "x", client_id: "y" }),
    );
    expect(response.status).toBe(401);
  });

  it("returns 400 for a malformed body (neither form nor JSON)", async () => {
    const response = new NextRequest("http://localhost/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "not-json{",
    });
    const result = await POST(response);
    expect(result.status).toBe(400);
    const body = await result.json();
    expect(body.error).toBe("invalid_request");
  });

  it("ignores non-string JSON values instead of crashing", async () => {
    const response = await POST(
      jsonRequest({ grant_type: "authorization_code", code: { nested: true }, redirect_uri: 5 }),
    );
    expect(response.status).toBe(200);
    expect(mockedExchange).toHaveBeenCalledWith({
      grantType: "authorization_code",
      code: undefined,
      redirectUri: undefined,
      clientId: undefined,
      codeVerifier: undefined,
    });
  });
});
