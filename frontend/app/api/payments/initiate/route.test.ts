/**
 * Unit tests for the payment-initiation proxy route (Task C). Mirrors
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
  return new NextRequest("http://localhost/api/payments/initiate", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

describe("POST /api/payments/initiate", () => {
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
        redirect_url: "/checkout/pay-1",
      }),
    });
    global.fetch = mockedFetch as unknown as typeof fetch;

    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
  });

  it("returns 401 and never mints a token or calls FastAPI when there is no session", async () => {
    mockedAuth.mockResolvedValue(null);
    mockedGetBackendToken.mockResolvedValue(null);

    const response = await POST(
      postRequest({ kind: "credit_pack", reference_id: "pack-500" }),
    );

    expect(response.status).toBe(401);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("forwards kind/reference_id to FastAPI with the minted backend token and defaults simulate_outcome to succeed", async () => {
    const response = await POST(
      postRequest({ kind: "credit_pack", reference_id: "pack-500" }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockedGetBackendToken).toHaveBeenCalledWith(
      expect.objectContaining({ user: expect.objectContaining({ id: "user-1" }) }),
    );
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/payments/initiate"),
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer minted-backend-token",
        }),
        body: JSON.stringify({
          kind: "credit_pack",
          reference_id: "pack-500",
          simulate_outcome: "succeed",
        }),
      }),
    );
    expect(body.redirect_url).toBe("/checkout/pay-1");
  });

  it("forwards simulate_outcome: fail verbatim when explicitly requested", async () => {
    await POST(
      postRequest({
        kind: "credit_pack",
        reference_id: "pack-500",
        simulate_outcome: "fail",
      }),
    );

    const [, options] = mockedFetch.mock.calls[0];
    expect(JSON.parse(options.body)).toEqual({
      kind: "credit_pack",
      reference_id: "pack-500",
      simulate_outcome: "fail",
    });
  });

  it("forwards discount_code when present in the request body", async () => {
    await POST(
      postRequest({
        kind: "subscription_plan",
        reference_id: "monthly",
        discount_code: "WELCOME10",
      }),
    );

    const [, options] = mockedFetch.mock.calls[0];
    expect(JSON.parse(options.body)).toEqual({
      kind: "subscription_plan",
      reference_id: "monthly",
      simulate_outcome: "succeed",
      discount_code: "WELCOME10",
    });
  });

  it("omits discount_code from the forwarded body when absent", async () => {
    await POST(postRequest({ kind: "credit_pack", reference_id: "pack-500" }));

    const [, options] = mockedFetch.mock.calls[0];
    expect(JSON.parse(options.body)).not.toHaveProperty("discount_code");
  });

  it("passes through the upstream 422 invalid_discount_code response verbatim", async () => {
    mockedFetch.mockResolvedValue({
      status: 422,
      json: async () => ({
        detail: {
          error: "invalid_discount_code",
          reason: "expired",
          message: "This discount code has expired.",
        },
      }),
    });

    const response = await POST(
      postRequest({
        kind: "subscription_plan",
        reference_id: "monthly",
        discount_code: "EXPIRED10",
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(422);
    expect(body.detail.error).toBe("invalid_discount_code");
    expect(body.detail.reason).toBe("expired");
  });

  it("returns 422 when kind is missing or not a string", async () => {
    const response = await POST(postRequest({ reference_id: "pack-500" }));
    expect(response.status).toBe(422);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("returns 422 when reference_id is missing or not a string", async () => {
    const response = await POST(postRequest({ kind: "credit_pack" }));
    expect(response.status).toBe(422);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("passes through the upstream 422 unknown_kind response verbatim", async () => {
    mockedFetch.mockResolvedValue({
      status: 422,
      json: async () => ({
        detail: { error: "unknown_kind", message: "Unknown payment kind." },
      }),
    });

    const response = await POST(
      postRequest({ kind: "not-a-kind", reference_id: "whatever" }),
    );
    const body = await response.json();

    expect(response.status).toBe(422);
    expect(body.detail.error).toBe("unknown_kind");
  });

  it("returns 502 when FastAPI is unreachable", async () => {
    mockedFetch.mockRejectedValue(new Error("network error"));

    const response = await POST(
      postRequest({ kind: "credit_pack", reference_id: "pack-500" }),
    );
    expect(response.status).toBe(502);
  });
});

// -- Bearer token auth (mobile, `resolveSession` fallback) -----------------
//
// Payments are initiated from BOTH platforms: this proves the route also
// authenticates the Expo mobile app's bearer-token flow end to end.
describe("POST /api/payments/initiate — bearer token auth (mobile)", () => {
  const BEARER_TEST_SECRET = "test-auth-secret-for-payments-initiate-bearer-tests";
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
    mockedFetch = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => ({
        payment_id: "pay-mobile-1",
        status: "PENDING",
        kind: "credit_pack",
        reference_id: "pack-500",
        amount_in_rupees: 1000,
        redirect_url: "/checkout/pay-mobile-1",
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
      postRequest(
        { kind: "credit_pack", reference_id: "pack-500" },
        { Authorization: `Bearer ${token}` },
      ),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/payments/initiate"),
      expect.objectContaining({ method: "POST" }),
    );
    expect(body.payment_id).toBe("pay-mobile-1");
  });

  it("rejects an invalid bearer token with 401", async () => {
    const response = await POST(
      postRequest(
        { kind: "credit_pack", reference_id: "pack-500" },
        { Authorization: "Bearer not-a-jwt" },
      ),
    );
    expect(response.status).toBe(401);
    expect(mockedFetch).not.toHaveBeenCalled();
  });
});
