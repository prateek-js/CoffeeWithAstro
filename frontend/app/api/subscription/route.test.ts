/**
 * Unit tests for the subscription proxy route. Mirrors
 * `app/api/categories/route.test.ts`'s conventions (GET-only proxy).
 *
 * `@/lib/resolve-session` itself is intentionally left unmocked here — only
 * the `auth()` it wraps is mocked below — so the "bearer token auth (mobile)"
 * tests near the bottom of this file exercise the real bearer-JWT
 * verification path end to end through the route, not just a mocked
 * stand-in for it. See `app/api/kundli/route.test.ts` for the same
 * convention.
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

import { GET } from "./route";

const mockedAuth = auth as unknown as jest.Mock;
const mockedGetBackendToken = getBackendToken as jest.Mock;

function fakeSession(userId: string) {
  return {
    user: { id: userId, role: "USER" },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as never;
}

describe("GET /api/subscription", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => ({ tier: "FREE", tokenBalance: 0, freeQuestionsUsed: 0 }),
    });
    global.fetch = mockedFetch as unknown as typeof fetch;

    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
  });

  it("returns 401 and never mints a token or calls FastAPI when there is no session", async () => {
    mockedAuth.mockResolvedValue(null);
    mockedGetBackendToken.mockResolvedValue(null);

    const response = await GET(new NextRequest("http://localhost/api/subscription"));

    expect(response.status).toBe(401);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("mints a backend token and forwards it as the outbound Authorization header", async () => {
    const response = await GET(new NextRequest("http://localhost/api/subscription"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockedGetBackendToken).toHaveBeenCalledWith(
      expect.objectContaining({ user: expect.objectContaining({ id: "user-1" }) }),
    );
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/subscription/me"),
      expect.objectContaining({ headers: { Authorization: "Bearer minted-backend-token" } }),
    );
    expect(body).toEqual({ tier: "FREE", tokenBalance: 0, freeQuestionsUsed: 0 });
  });

  it("returns 502 when FastAPI is unreachable for non-admin", async () => {
    mockedFetch.mockRejectedValue(new Error("network error"));

    const response = await GET(new NextRequest("http://localhost/api/subscription"));

    expect(response.status).toBe(502);
  });

  it("returns default PREMIUM tier and unlimited tokens for an ADMIN user", async () => {
    mockedAuth.mockResolvedValue({
      user: { id: "admin-1", role: "ADMIN" },
      expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });

    const response = await GET(new NextRequest("http://localhost/api/subscription"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.tier).toBe("PREMIUM");
    expect(body.tokenBalance).toBeGreaterThanOrEqual(999999);
  });
});

// -- Bearer token auth (mobile, `resolveSession` fallback) -----------------
//
// `resolveSession` (unmocked here — only `auth()` is mocked) tries the
// cookie session first and only falls back to verifying an `Authorization:
// Bearer <token>` header when that's absent. These tests mock `auth()` to
// return `null` (the Expo mobile app has no cookie jar) and prove this route
// actually authenticates — end to end, through real JWT verification — via
// a bearer token instead, which is the production surface the Expo app's AI
// Assistant screen relies on for its subscription/token display
// (`mobile/app/(tabs)/kundlis/[id]/ai-chat.tsx`).
describe("GET /api/subscription — bearer token auth (mobile)", () => {
  const BEARER_TEST_SECRET = "test-auth-secret-for-subscription-route-bearer-tests";
  const originalSecret = process.env.AUTH_SECRET;

  async function signBearerToken(
    userId: string,
    role: string,
    expiresInSeconds = 5 * 60,
  ): Promise<string> {
    const nowSeconds = Math.floor(Date.now() / 1000);
    return await new SignJWT({ role })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(userId)
      .setIssuedAt(nowSeconds)
      .setExpirationTime(nowSeconds + expiresInSeconds)
      .sign(new TextEncoder().encode(BEARER_TEST_SECRET));
  }

  function bearerGetRequest(token: string) {
    return new NextRequest("http://localhost/api/subscription", {
      headers: { Authorization: `Bearer ${token}` },
    });
  }

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.AUTH_SECRET = BEARER_TEST_SECRET;
    mockedAuth.mockResolvedValue(null);
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
    global.fetch = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => ({ tier: "FREE", tokenBalance: 3, freeQuestionsUsed: 2 }),
    }) as unknown as typeof fetch;
  });

  afterAll(() => {
    process.env.AUTH_SECRET = originalSecret;
  });

  it("authenticates via a valid bearer token and calls FastAPI", async () => {
    const token = await signBearerToken("user-mobile-1", "USER");

    const response = await GET(bearerGetRequest(token));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockedGetBackendToken).toHaveBeenCalledWith(
      expect.objectContaining({
        user: expect.objectContaining({ id: "user-mobile-1" }),
      }),
    );
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(body).toEqual({ tier: "FREE", tokenBalance: 3, freeQuestionsUsed: 2 });
  });

  it("returns 401 when the bearer token is expired", async () => {
    const token = await signBearerToken("user-mobile-1", "USER", -60);
    mockedGetBackendToken.mockResolvedValue(null);

    const response = await GET(bearerGetRequest(token));

    expect(response.status).toBe(401);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("returns 401 when there is neither a cookie session nor an Authorization header", async () => {
    mockedGetBackendToken.mockResolvedValue(null);

    const response = await GET(new NextRequest("http://localhost/api/subscription"));

    expect(response.status).toBe(401);
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
