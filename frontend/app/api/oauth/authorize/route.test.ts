/**
 * Route-level tests for POST /api/oauth/authorize — the consent page's
 * decision handler (TASK-053, Phase 2).
 *
 * `@/auth` and `@/lib/prisma` are mocked. Coverage: the posted authorize
 * context is re-validated (a tampered form cannot mint a code for a
 * redirect_uri or scope the consent page never showed), codes are stored
 * hashed with a short TTL, approve redirects with code + state, deny
 * redirects with access_denied, and the same-origin gate runs before any
 * database work.
 */
import { NextRequest } from "next/server";

jest.mock("@/auth", () => ({
  auth: jest.fn(),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    oauthClient: {
      findUnique: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
    },
    oauthAuthCode: {
      create: jest.fn(),
    },
  },
}));

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

import { POST } from "./route";

const mockedAuth = auth as unknown as jest.Mock;
const mockedFindClient = prisma.oauthClient.findUnique as jest.Mock;
const mockedCreateCode = prisma.oauthAuthCode.create as jest.Mock;
const mockedFindUser = prisma.user.findUnique as jest.Mock;

const CLIENT_ID = "client-1";
const REDIRECT_URI = "https://claude.ai/callback";
const CHALLENGE = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";

function client() {
  return {
    id: CLIENT_ID,
    name: "Claude Desktop",
    redirectUris: [REDIRECT_URI],
  };
}

function buildRequest(body: unknown, headers: Record<string, string> = {}) {
  return new NextRequest("http://localhost/api/oauth/authorize", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "http://localhost",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

const VALID_CONTEXT = {
  client_id: CLIENT_ID,
  redirect_uri: REDIRECT_URI,
  response_type: "code",
  scope: "chat charts:read",
  state: "state-abc",
  code_challenge: CHALLENGE,
  code_challenge_method: "S256",
};

describe("POST /api/oauth/authorize", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedAuth.mockResolvedValue({ user: { id: "user-1", name: "Test", email: "t@example.com" } });
    mockedFindClient.mockResolvedValue(client());
    mockedFindUser.mockResolvedValue({ accountKind: "PERSONAL", disabledAt: null });
    mockedCreateCode.mockResolvedValue({});
  });

  it("approve: creates a hashed code and returns the redirect with code + state", async () => {
    const response = await POST(buildRequest({ ...VALID_CONTEXT, decision: "approve" }));

    expect(response.status).toBe(200);
    expect(mockedCreateCode).toHaveBeenCalledTimes(1);
    const data = mockedCreateCode.mock.calls[0][0].data;
    expect(data.codeHash).toBeTruthy();
    expect(data.codeHash).not.toMatch(/^raw-/);
    expect(data.clientId).toBe(CLIENT_ID);
    expect(data.userId).toBe("user-1");
    expect(data.redirectUri).toBe(REDIRECT_URI);
    expect(data.scope).toBe("charts:read chat");
    expect(data.codeChallenge).toBe(CHALLENGE);
    // ~60s TTL.
    const ttlSeconds = (data.expiresAt.getTime() - Date.now()) / 1000;
    expect(ttlSeconds).toBeGreaterThan(55);
    expect(ttlSeconds).toBeLessThanOrEqual(61);

    const body = await response.json();
    const redirect = new URL(body.redirect_to);
    expect(redirect.origin + redirect.pathname).toBe(REDIRECT_URI);
    expect(redirect.searchParams.get("code")).toBeTruthy();
    expect(redirect.searchParams.get("state")).toBe("state-abc");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("approve: omits state from the redirect when the request had none", async () => {
    const response = await POST(
      buildRequest({ ...VALID_CONTEXT, state: undefined, decision: "approve" }),
    );
    const body = await response.json();
    expect(new URL(body.redirect_to).searchParams.get("state")).toBeNull();
  });

  it("deny: redirects with error=access_denied and writes nothing", async () => {
    const response = await POST(buildRequest({ ...VALID_CONTEXT, decision: "deny" }));

    expect(response.status).toBe(200);
    expect(mockedCreateCode).not.toHaveBeenCalled();
    const body = await response.json();
    const redirect = new URL(body.redirect_to);
    expect(redirect.searchParams.get("error")).toBe("access_denied");
    expect(redirect.searchParams.get("state")).toBe("state-abc");
  });

  it("requires a session", async () => {
    mockedAuth.mockResolvedValue(null);
    const response = await POST(buildRequest({ ...VALID_CONTEXT, decision: "approve" }));
    expect(response.status).toBe(401);
    expect(mockedCreateCode).not.toHaveBeenCalled();
  });

  it.each(["charts:write", "questions:write", "charts:delete"])(
    "requires an enabled integration to approve %s",
    async (scope) => {
      mockedFindUser.mockResolvedValue({ accountKind: "INTEGRATION", disabledAt: null });
      const response = await POST(
        buildRequest({ ...VALID_CONTEXT, scope, decision: "approve" }),
      );

      expect(response.status).toBe(200);
      expect(mockedCreateCode.mock.calls[0][0].data.scope).toBe(scope);
    },
  );

  it.each(["charts:write", "questions:write", "charts:delete"])(
    "rejects tampered personal-account consent for %s",
    async (scope) => {
      const response = await POST(
        buildRequest({ ...VALID_CONTEXT, scope, decision: "approve" }),
      );

      expect(response.status).toBe(400);
      expect(mockedCreateCode).not.toHaveBeenCalled();
    },
  );

  it("rejects consent from a disabled integration even for read-only scopes", async () => {
    mockedFindUser.mockResolvedValue({
      accountKind: "INTEGRATION",
      disabledAt: new Date("2026-12-29T00:00:00.000Z"),
    });

    const response = await POST(
      buildRequest({ ...VALID_CONTEXT, decision: "approve" }),
    );

    expect(response.status).toBe(400);
    expect(mockedCreateCode).not.toHaveBeenCalled();
  });

  it("rejects consent when the authenticated owner no longer exists", async () => {
    mockedFindUser.mockResolvedValue(null);

    const response = await POST(
      buildRequest({ ...VALID_CONTEXT, decision: "approve" }),
    );

    expect(response.status).toBe(400);
    expect(mockedCreateCode).not.toHaveBeenCalled();
  });

  it("rejects cross-site POSTs before any database work", async () => {
    const response = await POST(
      buildRequest(
        { ...VALID_CONTEXT, decision: "approve" },
        { Origin: "https://evil.example", Host: "localhost" },
      ),
    );
    expect(response.status).toBe(403);
    const body = await response.json();
    expect(body.error).toBe("cross_origin_rejected");
    expect(mockedFindClient).not.toHaveBeenCalled();
  });

  it("rejects a tampered redirect_uri (not registered) without redirecting anywhere", async () => {
    const response = await POST(
      buildRequest({
        ...VALID_CONTEXT,
        redirect_uri: "https://evil.com/callback",
        decision: "approve",
      }),
    );
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toBe("invalid_request");
    expect(mockedCreateCode).not.toHaveBeenCalled();
  });

  it("rejects a tampered scope (unknown scope never shown on consent)", async () => {
    const response = await POST(
      buildRequest({ ...VALID_CONTEXT, scope: "chat admin", decision: "approve" }),
    );
    expect(response.status).toBe(400);
    expect(mockedCreateCode).not.toHaveBeenCalled();
  });

  it("rejects a tampered/missing PKCE challenge", async () => {
    const response = await POST(
      buildRequest({ ...VALID_CONTEXT, code_challenge: "", decision: "approve" }),
    );
    expect(response.status).toBe(400);
    expect(mockedCreateCode).not.toHaveBeenCalled();
  });

  it("rejects invalid decision values", async () => {
    const response = await POST(buildRequest({ ...VALID_CONTEXT, decision: "maybe" }));
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toBe("invalid_request");
    expect(mockedCreateCode).not.toHaveBeenCalled();
  });

  it("rejects malformed JSON", async () => {
    const response = new NextRequest("http://localhost/api/oauth/authorize", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost" },
      body: "not-json{",
    });
    const result = await POST(response);
    expect(result.status).toBe(400);
  });
});
