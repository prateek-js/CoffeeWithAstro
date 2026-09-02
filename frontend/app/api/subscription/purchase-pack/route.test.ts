/**
 * Unit tests for the purchase-pack proxy route (plan.md Task 42). Mirrors
 * `app/api/subscription/route.test.ts`'s conventions: `@/auth` and
 * `@/lib/backend-token` mocked; `@/lib/resolve-session` left unmocked so the
 * bearer-token tests exercise the real JWT verification path.
 */
import { SignJWT } from "jose";
import { NextRequest } from "next/server";

jest.mock("@/auth", () => ({
  auth: jest.fn(),
}));

jest.mock("@/lib/backend-token", () => ({
  getBackendToken: jest.fn(),
}));

import { auth } from "@/auth";
import { getBackendToken } from "@/lib/backend-token";

import { POST } from "./route";

const mockedAuth = auth as unknown as jest.Mock;
const mockedGetBackendToken = getBackendToken as jest.Mock;

function fakeSession(userId: string) {
  return {
    user: { id: userId, role: "USER" },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as never;
}

function postRequest(body: unknown, headers: Record<string, string> = {}) {
  return new NextRequest("http://localhost/api/subscription/purchase-pack", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

describe("POST /api/subscription/purchase-pack", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => ({
        pack_id: "pack-1000",
        credits_added: 1100,
        new_token_balance: 1150,
        simulated: true,
      }),
    });
    global.fetch = mockedFetch as unknown as typeof fetch;

    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
  });

  it("returns 401 and never mints a token or calls FastAPI when there is no session", async () => {
    mockedAuth.mockResolvedValue(null);
    mockedGetBackendToken.mockResolvedValue(null);

    const response = await POST(postRequest({ pack_id: "pack-500" }));

    expect(response.status).toBe(401);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("forwards the pack_id to FastAPI with the minted backend token", async () => {
    const response = await POST(postRequest({ pack_id: "pack-1000" }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockedGetBackendToken).toHaveBeenCalledWith(
      expect.objectContaining({ user: expect.objectContaining({ id: "user-1" }) }),
    );
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/subscription/purchase-pack"),
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer minted-backend-token",
        }),
        body: JSON.stringify({ pack_id: "pack-1000" }),
      }),
    );
    expect(body).toEqual({
      pack_id: "pack-1000",
      credits_added: 1100,
      new_token_balance: 1150,
      simulated: true,
    });
  });

  it("returns 422 when pack_id is missing or not a string", async () => {
    const response = await POST(postRequest({}));
    expect(response.status).toBe(422);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("passes through the upstream 422 unknown_pack response verbatim", async () => {
    mockedFetch.mockResolvedValue({
      status: 422,
      json: async () => ({
        detail: { error: "unknown_pack", message: "Unknown credit pack." },
      }),
    });

    const response = await POST(postRequest({ pack_id: "pack-9999" }));
    const body = await response.json();

    expect(response.status).toBe(422);
    expect(body.detail.error).toBe("unknown_pack");
  });

  it("returns 502 when FastAPI is unreachable", async () => {
    mockedFetch.mockRejectedValue(new Error("network error"));

    const response = await POST(postRequest({ pack_id: "pack-500" }));
    expect(response.status).toBe(502);
  });
});

// -- Bearer token auth (mobile, `resolveSession` fallback) -----------------
//
// Packs are purchasable on BOTH platforms (Task 42): this proves the route
// also authenticates the Expo mobile app's bearer-token flow end to end.
describe("POST /api/subscription/purchase-pack — bearer token auth (mobile)", () => {
  const BEARER_TEST_SECRET = "test-auth-secret-for-purchase-pack-bearer-tests";
  const originalSecret = process.env.AUTH_SECRET;
  let mockedFetch: jest.Mock = jest.fn();

  async function signBearerToken(userId: string): Promise<string> {
    const nowSeconds = Math.floor(Date.now() / 1000);
    return await new SignJWT({ role: "USER" })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(userId)
      .setIssuedAt(nowSeconds)
      .setExpirationTime(nowSeconds + 5 * 60)
      .sign(new TextEncoder().encode(BEARER_TEST_SECRET));
  }

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.AUTH_SECRET = BEARER_TEST_SECRET;
    mockedAuth.mockResolvedValue(null);
    // Mirror the real helper: null session → no token minted.
    mockedGetBackendToken.mockImplementation(async (session: unknown) =>
      session ? "minted-backend-token" : null,
    );
    mockedFetch = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => ({
        pack_id: "pack-500",
        credits_added: 500,
        new_token_balance: 500,
        simulated: true,
      }),
    });
    global.fetch = mockedFetch as unknown as typeof fetch;
  });

  afterAll(() => {
    process.env.AUTH_SECRET = originalSecret;
  });

  it("authenticates via a valid bearer token and calls FastAPI", async () => {
    const token = await signBearerToken("user-mobile-1");

    const response = await POST(
      postRequest({ pack_id: "pack-500" }, { Authorization: `Bearer ${token}` }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/subscription/purchase-pack"),
      expect.objectContaining({ method: "POST" }),
    );
    expect(body.credits_added).toBe(500);
  });

  it("rejects an invalid bearer token with 401", async () => {
    const response = await POST(
      postRequest({ pack_id: "pack-500" }, { Authorization: "Bearer not-a-jwt" }),
    );
    expect(response.status).toBe(401);
    expect(mockedFetch).not.toHaveBeenCalled();
  });
});
