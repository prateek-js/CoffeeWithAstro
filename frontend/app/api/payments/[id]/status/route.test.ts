/**
 * Unit tests for the payment-status proxy route (Task C). Mirrors
 * `app/api/chart/[id]/route.test.ts`'s dynamic-`[id]` conventions, minus any
 * Prisma ownership mocking — the backend alone enforces ownership (404 for
 * both "not found" and "belongs to someone else"), so this route just
 * passes that status through.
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

function routeParams(id: string) {
  return { params: Promise.resolve({ id }) };
}

describe("GET /api/payments/[id]/status", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => ({
        payment_id: "pay-1",
        status: "PENDING",
        kind: "credit_pack",
        reference_id: "pack-500",
        amount_in_rupees: 1000,
      }),
    });
    global.fetch = mockedFetch as unknown as typeof fetch;

    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
  });

  it("returns 401 and never mints a token or calls FastAPI when there is no session", async () => {
    mockedAuth.mockResolvedValue(null);
    mockedGetBackendToken.mockResolvedValue(null);

    const response = await GET(
      new NextRequest("http://localhost/api/payments/pay-1/status"),
      routeParams("pay-1"),
    );

    expect(response.status).toBe(401);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("mints a backend token via getBackendToken and forwards it as the outbound Authorization header", async () => {
    const response = await GET(
      new NextRequest("http://localhost/api/payments/pay-1/status"),
      routeParams("pay-1"),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockedGetBackendToken).toHaveBeenCalledWith(
      expect.objectContaining({ user: expect.objectContaining({ id: "user-1" }) }),
    );
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/payments/pay-1/status"),
      expect.objectContaining({
        headers: { Authorization: "Bearer minted-backend-token" },
      }),
    );
    expect(body.status).toBe("PENDING");
  });

  it("passes through the upstream 404 verbatim for a missing or not-owned payment", async () => {
    mockedFetch.mockResolvedValue({
      status: 404,
      json: async () => ({ detail: { error: "not_found" } }),
    });

    const response = await GET(
      new NextRequest("http://localhost/api/payments/not-mine/status"),
      routeParams("not-mine"),
    );

    expect(response.status).toBe(404);
  });

  it("returns the resolved SUCCEEDED status once the backend has resolved the payment", async () => {
    mockedFetch.mockResolvedValue({
      status: 200,
      json: async () => ({
        payment_id: "pay-1",
        status: "SUCCEEDED",
        kind: "credit_pack",
        reference_id: "pack-500",
        amount_in_rupees: 1000,
      }),
    });

    const response = await GET(
      new NextRequest("http://localhost/api/payments/pay-1/status"),
      routeParams("pay-1"),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.status).toBe("SUCCEEDED");
  });

  it("returns 502 when FastAPI is unreachable", async () => {
    mockedFetch.mockRejectedValue(new Error("network error"));

    const response = await GET(
      new NextRequest("http://localhost/api/payments/pay-1/status"),
      routeParams("pay-1"),
    );
    expect(response.status).toBe(502);
  });
});

// -- Bearer token auth (mobile, `resolveSession` fallback) -----------------
describe("GET /api/payments/[id]/status — bearer token auth (mobile)", () => {
  const BEARER_TEST_SECRET = "test-auth-secret-for-payments-status-bearer-tests";
  const originalSecret = process.env.AUTH_SECRET;

  async function signBearerToken(userId: string): Promise<string> {
    const nowSeconds = Math.floor(Date.now() / 1000);
    return await new SignJWT({ role: "USER" })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(userId)
      .setIssuedAt(nowSeconds)
      .setExpirationTime(nowSeconds + 5 * 60)
      .sign(new TextEncoder().encode(BEARER_TEST_SECRET));
  }

  function bearerGetRequest(id: string, token: string) {
    return new NextRequest(`http://localhost/api/payments/${id}/status`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  }

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.AUTH_SECRET = BEARER_TEST_SECRET;
    mockedAuth.mockResolvedValue(null);
    mockedGetBackendToken.mockImplementation(async (session: unknown) =>
      session ? "minted-backend-token" : null,
    );
    global.fetch = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => ({
        payment_id: "pay-mobile-1",
        status: "PENDING",
        kind: "credit_pack",
        reference_id: "pack-500",
        amount_in_rupees: 1000,
      }),
    }) as unknown as typeof fetch;
  });

  afterAll(() => {
    process.env.AUTH_SECRET = originalSecret;
  });

  it("authenticates via a valid bearer token and calls FastAPI", async () => {
    const token = await signBearerToken("user-mobile-1");

    const response = await GET(
      bearerGetRequest("pay-mobile-1", token),
      routeParams("pay-mobile-1"),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.payment_id).toBe("pay-mobile-1");
  });

  it("returns 401 when there is neither a cookie session nor an Authorization header", async () => {
    const response = await GET(
      new NextRequest("http://localhost/api/payments/pay-1/status"),
      routeParams("pay-1"),
    );

    expect(response.status).toBe(401);
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
