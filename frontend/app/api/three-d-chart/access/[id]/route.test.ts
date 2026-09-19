/**
 * Unit tests for the 3D chart access-check proxy route (TASK-014). Mirrors
 * `app/api/payments/initiate/route.test.ts`'s auth-mocking conventions
 * (`@/auth` + `@/lib/backend-token` mocked, `@/lib/resolve-session` left
 * unmocked so the bearer-token test exercises the real JWT verification
 * path) plus `app/api/kundli/[id]/route.test.ts`'s ownership-check
 * conventions (`@/lib/prisma` mocked).
 */
import { SignJWT } from "jose";
import { NextRequest } from "next/server";

jest.mock("@/auth", () => ({
  auth: jest.fn(),
}));

jest.mock("@/lib/backend-token", () => ({
  getBackendToken: jest.fn(),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    kundli: {
      findUnique: jest.fn(),
    },
  },
}));

import { auth } from "@/auth";
import { getBackendToken } from "@/lib/backend-token";
import { prisma } from "@/lib/prisma";

import { GET } from "./route";

const mockedAuth = auth as unknown as jest.Mock;
const mockedGetBackendToken = getBackendToken as jest.Mock;
const mockedFindUnique = prisma.kundli.findUnique as jest.Mock;

function fakeSession(userId: string) {
  return {
    user: { id: userId, role: "USER" },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as never;
}

function routeParams(id: string) {
  return { params: Promise.resolve({ id }) };
}

function getRequest(id: string, headers: Record<string, string> = {}) {
  return new NextRequest(`http://localhost/api/three-d-chart/access/${id}`, {
    headers,
  });
}

const OWNED_KUNDLI = { id: "k-1", userId: "user-1" };
const ACCESS_RESPONSE_BODY = {
  hasAccess: false,
  expiresAt: null,
  priceInRupees: 499,
  durationDays: 180,
  isPremium: false,
};

describe("GET /api/three-d-chart/access/[id]", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => ACCESS_RESPONSE_BODY,
    });
    global.fetch = mockedFetch as unknown as typeof fetch;

    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
    mockedFindUnique.mockResolvedValue(OWNED_KUNDLI);
  });

  it("returns 401 and never calls Prisma or FastAPI when there is no session", async () => {
    mockedAuth.mockResolvedValue(null);
    mockedGetBackendToken.mockResolvedValue(null);

    const response = await GET(getRequest("k-1"), routeParams("k-1"));

    expect(response.status).toBe(401);
    expect(mockedFindUnique).not.toHaveBeenCalled();
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("returns 404 when the kundli does not exist", async () => {
    mockedFindUnique.mockResolvedValue(null);

    const response = await GET(getRequest("nope"), routeParams("nope"));

    expect(response.status).toBe(404);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("returns 403 when the kundli belongs to a different user", async () => {
    mockedFindUnique.mockResolvedValue({ id: "k-1", userId: "someone-else" });

    const response = await GET(getRequest("k-1"), routeParams("k-1"));

    expect(response.status).toBe(403);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("proxies to FastAPI with the minted backend token and passes the response through", async () => {
    const response = await GET(getRequest("k-1"), routeParams("k-1"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/three-d-chart/access/k-1"),
      expect.objectContaining({
        headers: { Authorization: "Bearer minted-backend-token" },
      }),
    );
    expect(body).toEqual(ACCESS_RESPONSE_BODY);
  });

  it("returns 502 when FastAPI is unreachable for non-admin", async () => {
    mockedFetch.mockRejectedValue(new Error("network error"));

    const response = await GET(getRequest("k-1"), routeParams("k-1"));
    expect(response.status).toBe(502);
  });

  it("allows an ADMIN user to access any kundli with default premium access", async () => {
    mockedAuth.mockResolvedValue({
      user: { id: "admin-1", role: "ADMIN" },
      expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });
    mockedFindUnique.mockResolvedValue({ id: "k-1", userId: "other-user" });

    const response = await GET(getRequest("k-1"), routeParams("k-1"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.hasAccess).toBe(true);
    expect(body.isPremium).toBe(true);
  });
});

// -- Bearer token auth (mobile, `resolveSession` fallback) -----------------
describe("GET /api/three-d-chart/access/[id] — bearer token auth (mobile)", () => {
  const BEARER_TEST_SECRET = "test-auth-secret-for-three-d-chart-access-bearer-tests";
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
    mockedGetBackendToken.mockImplementation(async (session: unknown) =>
      session ? "minted-backend-token" : null,
    );
    mockedFindUnique.mockResolvedValue({ id: "k-1", userId: "user-mobile-1" });
    mockedFetch = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => ACCESS_RESPONSE_BODY,
    });
    global.fetch = mockedFetch as unknown as typeof fetch;
  });

  afterAll(() => {
    process.env.AUTH_SECRET = originalSecret;
  });

  it("authenticates via a valid bearer token and calls FastAPI", async () => {
    const token = await signBearerToken("user-mobile-1");

    const response = await GET(
      getRequest("k-1", { Authorization: `Bearer ${token}` }),
      routeParams("k-1"),
    );

    expect(response.status).toBe(200);
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/three-d-chart/access/k-1"),
      expect.anything(),
    );
  });

  it("rejects an invalid bearer token with 401", async () => {
    const response = await GET(
      getRequest("k-1", { Authorization: "Bearer not-a-jwt" }),
      routeParams("k-1"),
    );

    expect(response.status).toBe(401);
    expect(mockedFetch).not.toHaveBeenCalled();
  });
});
