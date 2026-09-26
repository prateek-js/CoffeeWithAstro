/**
 * Unit tests for the purchase-plan proxy route (TASK-029). Mirrors
 * `app/api/subscription/purchase-pack/route.test.ts`'s conventions: `@/auth`
 * and `@/lib/backend-token` mocked; `@/lib/resolve-session` left unmocked so
 * the bearer-token tests exercise the real JWT verification path.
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
  return new NextRequest("http://localhost/api/subscription/purchase-plan", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

describe("POST /api/subscription/purchase-plan", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => ({
        slug: "monthly",
        tier: "PREMIUM",
        credits_added: 100,
        new_token_balance: 150,
        expires_at: "2026-10-25T00:00:00Z",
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

    const response = await POST(postRequest({ slug: "monthly" }));

    expect(response.status).toBe(401);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("forwards the slug to FastAPI with the minted backend token", async () => {
    const response = await POST(postRequest({ slug: "monthly" }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockedGetBackendToken).toHaveBeenCalledWith(
      expect.objectContaining({ user: expect.objectContaining({ id: "user-1" }) }),
    );
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/subscription/purchase-plan"),
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer minted-backend-token",
        }),
        body: JSON.stringify({ slug: "monthly" }),
      }),
    );
    expect(body).toEqual({
      slug: "monthly",
      tier: "PREMIUM",
      credits_added: 100,
      new_token_balance: 150,
      expires_at: "2026-10-25T00:00:00Z",
      simulated: true,
    });
  });

  it("returns 422 when slug is missing or not a string", async () => {
    const response = await POST(postRequest({}));
    expect(response.status).toBe(422);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("passes through the upstream 422 unknown_plan response verbatim", async () => {
    mockedFetch.mockResolvedValue({
      status: 422,
      json: async () => ({
        detail: { error: "unknown_plan", message: "Unknown subscription plan." },
      }),
    });

    const response = await POST(postRequest({ slug: "nonexistent" }));
    const body = await response.json();

    expect(response.status).toBe(422);
    expect(body.detail.error).toBe("unknown_plan");
  });

  it("returns 502 when FastAPI is unreachable", async () => {
    mockedFetch.mockRejectedValue(new Error("network error"));

    const response = await POST(postRequest({ slug: "monthly" }));
    expect(response.status).toBe(502);
  });
});

// -- Bearer token auth (mobile, `resolveSession` fallback) -----------------
//
// Plans are purchasable on mobile via this instant-buy proxy (TASK-029):
// this proves the route also authenticates the Expo mobile app's
// bearer-token flow end to end.
describe("POST /api/subscription/purchase-plan — bearer token auth (mobile)", () => {
  const BEARER_TEST_SECRET = "test-auth-secret-for-purchase-plan-bearer-tests";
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
        slug: "monthly",
        tier: "PREMIUM",
        credits_added: 100,
        new_token_balance: 100,
        expires_at: "2026-10-25T00:00:00Z",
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
      postRequest({ slug: "monthly" }, { Authorization: `Bearer ${token}` }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/subscription/purchase-plan"),
      expect.objectContaining({ method: "POST" }),
    );
    expect(body.credits_added).toBe(100);
  });

  it("rejects an invalid bearer token with 401", async () => {
    const response = await POST(
      postRequest({ slug: "monthly" }, { Authorization: "Bearer not-a-jwt" }),
    );
    expect(response.status).toBe(401);
    expect(mockedFetch).not.toHaveBeenCalled();
  });
});
