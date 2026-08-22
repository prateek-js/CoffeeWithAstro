/**
 * Unit tests for the evaluate proxy route. Mirrors
 * `app/api/chart/[id]/route.test.ts`'s conventions — including the
 * ownership 403/404 checks, since this route applies the same
 * Prisma-based ownership guard before ever calling FastAPI (see
 * route.ts's docstring for why that's in-scope for this new route).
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

import { POST } from "./route";

const mockedAuth = auth as unknown as jest.Mock;
const mockedGetBackendToken = getBackendToken as jest.Mock;
const mockedFindUnique = prisma.kundli.findUnique as jest.Mock;

function fakeSession(userId: string) {
  return {
    user: { id: userId, role: "USER" },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as never;
}

function postRequest(body: unknown) {
  return new NextRequest("http://localhost/api/evaluate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const OWN_KUNDLI = {
  id: "kundli-owned-by-user-1",
  userId: "user-1",
  name: "Self",
  dateOfBirth: new Date("1990-01-01"),
  timeOfBirth: "12:00",
  placeOfBirth: "Delhi",
  latitude: null,
  longitude: null,
};

describe("POST /api/evaluate", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => ({ Career: [] }),
    });
    global.fetch = mockedFetch as unknown as typeof fetch;

    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
    mockedFindUnique.mockResolvedValue(OWN_KUNDLI);
  });

  it("returns 401 and never mints a token or calls FastAPI when there is no session", async () => {
    mockedAuth.mockResolvedValue(null);
    mockedGetBackendToken.mockResolvedValue(null);

    const response = await POST(postRequest({ kundli_id: OWN_KUNDLI.id }));

    expect(response.status).toBe(401);
    expect(mockedFindUnique).not.toHaveBeenCalled();
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("returns 400 when kundli_id is missing from the body", async () => {
    const response = await POST(postRequest({}));

    expect(response.status).toBe(400);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("mints a backend token via getBackendToken and forwards it as the outbound Authorization header", async () => {
    const response = await POST(postRequest({ kundli_id: OWN_KUNDLI.id, divisional_chart: "D9" }));

    expect(response.status).toBe(200);
    expect(mockedGetBackendToken).toHaveBeenCalledWith(
      expect.objectContaining({ user: expect.objectContaining({ id: "user-1" }) }),
    );
    expect(mockedFetch).toHaveBeenCalledTimes(1);
    const [url, options] = mockedFetch.mock.calls[0];
    expect(url).toContain("/evaluate");
    expect(options.headers).toEqual({
      Authorization: "Bearer minted-backend-token",
      "Content-Type": "application/json",
    });
    expect(JSON.parse(options.body)).toEqual({
      kundli_id: OWN_KUNDLI.id,
      divisional_chart: "D9",
    });
  });

  it("returns 404 when the kundli does not exist", async () => {
    mockedFindUnique.mockResolvedValue(null);

    const response = await POST(postRequest({ kundli_id: "does-not-exist" }));

    expect(response.status).toBe(404);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("returns 403 for a kundli owned by a different user and never calls FastAPI", async () => {
    mockedFindUnique.mockResolvedValue({ ...OWN_KUNDLI, userId: "user-2" });

    const response = await POST(postRequest({ kundli_id: OWN_KUNDLI.id }));

    expect(response.status).toBe(403);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("returns 502 when FastAPI is unreachable", async () => {
    mockedFetch.mockRejectedValue(new Error("network error"));

    const response = await POST(postRequest({ kundli_id: OWN_KUNDLI.id }));

    expect(response.status).toBe(502);
  });
});

// -- Bearer token auth (mobile, `resolveSession` fallback) -----------------
//
// `resolveSession` (unmocked here — only `auth()` is mocked) tries the
// cookie session first and only falls back to verifying an `Authorization:
// Bearer <token>` header when that's absent. These tests mock `auth()` to
// return `null` (the Expo mobile app has no cookie jar) and prove this route
// actually authenticates — end to end, through real JWT verification — via
// a bearer token instead, which is the production surface the Expo app's
// Run Rules screen relies on (`mobile/app/(tabs)/kundlis/[id]/run-rules.tsx`).
describe("POST /api/evaluate — bearer token auth (mobile)", () => {
  const BEARER_TEST_SECRET = "test-auth-secret-for-evaluate-route-bearer-tests";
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

  function bearerPostRequest(body: unknown, token: string) {
    return new NextRequest("http://localhost/api/evaluate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });
  }

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.AUTH_SECRET = BEARER_TEST_SECRET;
    mockedAuth.mockResolvedValue(null);
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
    mockedFindUnique.mockResolvedValue(OWN_KUNDLI);
    global.fetch = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => ({ Career: [] }),
    }) as unknown as typeof fetch;
  });

  afterAll(() => {
    process.env.AUTH_SECRET = originalSecret;
  });

  it("authenticates via a valid bearer token and calls FastAPI for a kundli owned by that user", async () => {
    const token = await signBearerToken(OWN_KUNDLI.userId, "USER");

    const response = await POST(
      bearerPostRequest({ kundli_id: OWN_KUNDLI.id }, token),
    );

    expect(response.status).toBe(200);
    expect(mockedGetBackendToken).toHaveBeenCalledWith(
      expect.objectContaining({
        user: expect.objectContaining({ id: OWN_KUNDLI.userId }),
      }),
    );
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("returns 403 for a bearer-authenticated user who does not own the kundli", async () => {
    const token = await signBearerToken("user-2", "USER");

    const response = await POST(
      bearerPostRequest({ kundli_id: OWN_KUNDLI.id }, token),
    );

    expect(response.status).toBe(403);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("returns 401 when there is neither a cookie session nor an Authorization header", async () => {
    mockedGetBackendToken.mockResolvedValue(null);

    const response = await POST(
      new NextRequest("http://localhost/api/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kundli_id: OWN_KUNDLI.id }),
      }),
    );

    expect(response.status).toBe(401);
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
