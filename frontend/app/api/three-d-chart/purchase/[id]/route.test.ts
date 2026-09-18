/**
 * Unit tests for the 3D chart purchase proxy route (TASK-014). Mirrors
 * `app/api/payments/initiate/route.test.ts`'s auth-mocking conventions plus
 * `app/api/kundli/[id]/route.test.ts`'s ownership-check conventions. The
 * key assertion this file adds beyond those templates: the route always
 * forwards a fixed `kind: "three_d_chart"` and the URL's `id` as
 * `reference_id`, never whatever the client's request body contains.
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

function routeParams(id: string) {
  return { params: Promise.resolve({ id }) };
}

function postRequest(
  id: string,
  body: unknown,
  headers: Record<string, string> = {},
) {
  return new NextRequest(`http://localhost/api/three-d-chart/purchase/${id}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

const OWNED_KUNDLI = { id: "k-1", userId: "user-1" };
const INITIATE_RESPONSE_BODY = {
  payment_id: "pay-1",
  status: "PENDING",
  kind: "three_d_chart",
  reference_id: "k-1",
  amount_in_rupees: 499,
  redirect_url: "/checkout/pay-1",
};

describe("POST /api/three-d-chart/purchase/[id]", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedFetch = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => INITIATE_RESPONSE_BODY,
    });
    global.fetch = mockedFetch as unknown as typeof fetch;

    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
    mockedFindUnique.mockResolvedValue(OWNED_KUNDLI);
  });

  it("returns 401 and never calls Prisma or FastAPI when there is no session", async () => {
    mockedAuth.mockResolvedValue(null);
    mockedGetBackendToken.mockResolvedValue(null);

    const response = await POST(postRequest("k-1", {}), routeParams("k-1"));

    expect(response.status).toBe(401);
    expect(mockedFindUnique).not.toHaveBeenCalled();
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("returns 404 when the kundli does not exist", async () => {
    mockedFindUnique.mockResolvedValue(null);

    const response = await POST(postRequest("nope", {}), routeParams("nope"));

    expect(response.status).toBe(404);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("returns 403 when the kundli belongs to a different user", async () => {
    mockedFindUnique.mockResolvedValue({ id: "k-1", userId: "someone-else" });

    const response = await POST(postRequest("k-1", {}), routeParams("k-1"));

    expect(response.status).toBe(403);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("forwards the fixed kind and the URL's id as reference_id, defaulting simulate_outcome to succeed", async () => {
    const response = await POST(postRequest("k-1", {}), routeParams("k-1"));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/payments/initiate"),
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer minted-backend-token",
        }),
        body: JSON.stringify({
          kind: "three_d_chart",
          reference_id: "k-1",
          simulate_outcome: "succeed",
        }),
      }),
    );
    expect(body.redirect_url).toBe("/checkout/pay-1");
  });

  it("ignores a client-supplied kind/reference_id and still forwards the URL-derived values", async () => {
    await POST(
      postRequest("k-1", { kind: "credit_pack", reference_id: "some-other-id" }),
      routeParams("k-1"),
    );

    const [, options] = mockedFetch.mock.calls[0];
    expect(JSON.parse(options.body)).toEqual({
      kind: "three_d_chart",
      reference_id: "k-1",
      simulate_outcome: "succeed",
    });
  });

  it("forwards simulate_outcome: fail verbatim when explicitly requested", async () => {
    await POST(postRequest("k-1", { simulate_outcome: "fail" }), routeParams("k-1"));

    const [, options] = mockedFetch.mock.calls[0];
    expect(JSON.parse(options.body)).toEqual({
      kind: "three_d_chart",
      reference_id: "k-1",
      simulate_outcome: "fail",
    });
  });

  it("returns 400 on invalid JSON body", async () => {
    const request = new NextRequest(
      "http://localhost/api/three-d-chart/purchase/k-1",
      { method: "POST", body: "not-json" },
    );

    const response = await POST(request, routeParams("k-1"));

    expect(response.status).toBe(400);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("passes through an upstream error response verbatim", async () => {
    mockedFetch.mockResolvedValue({
      status: 422,
      json: async () => ({
        detail: { error: "unknown_reference", message: "Unknown kundli." },
      }),
    });

    const response = await POST(postRequest("k-1", {}), routeParams("k-1"));
    const body = await response.json();

    expect(response.status).toBe(422);
    expect(body.detail.error).toBe("unknown_reference");
  });

  it("returns 502 when FastAPI is unreachable", async () => {
    mockedFetch.mockRejectedValue(new Error("network error"));

    const response = await POST(postRequest("k-1", {}), routeParams("k-1"));
    expect(response.status).toBe(502);
  });
});

// -- Bearer token auth (mobile, `resolveSession` fallback) -----------------
describe("POST /api/three-d-chart/purchase/[id] — bearer token auth (mobile)", () => {
  const BEARER_TEST_SECRET = "test-auth-secret-for-three-d-chart-purchase-bearer-tests";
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
      json: async () => INITIATE_RESPONSE_BODY,
    });
    global.fetch = mockedFetch as unknown as typeof fetch;
  });

  afterAll(() => {
    process.env.AUTH_SECRET = originalSecret;
  });

  it("authenticates via a valid bearer token and calls FastAPI", async () => {
    const token = await signBearerToken("user-mobile-1");

    const response = await POST(
      postRequest("k-1", {}, { Authorization: `Bearer ${token}` }),
      routeParams("k-1"),
    );

    expect(response.status).toBe(200);
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/payments/initiate"),
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("rejects an invalid bearer token with 401", async () => {
    const response = await POST(
      postRequest("k-1", {}, { Authorization: "Bearer not-a-jwt" }),
      routeParams("k-1"),
    );

    expect(response.status).toBe(401);
    expect(mockedFetch).not.toHaveBeenCalled();
  });
});
