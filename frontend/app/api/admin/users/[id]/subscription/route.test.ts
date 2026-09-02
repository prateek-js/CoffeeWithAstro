/**
 * Unit tests for the admin subscription-tier proxy route. Mirrors
 * `app/api/rules/[id]/route.test.ts`'s PATCH conventions plus
 * `app/api/admin/rules/route.test.ts`'s guard conventions.
 */
jest.mock("@/auth", () => ({
  auth: jest.fn(),
}));

jest.mock("@/lib/admin-auth", () => ({
  getAdminUiSessionCookie: jest.fn(),
  isAdminUiSessionValid: jest.fn(),
}));

jest.mock("@/lib/backend-token", () => ({
  getBackendToken: jest.fn(),
}));

import { NextRequest } from "next/server";

import { auth } from "@/auth";
import { getBackendToken } from "@/lib/backend-token";
import {
  getAdminUiSessionCookie,
  isAdminUiSessionValid,
} from "@/lib/admin-auth";

import { PATCH } from "./route";

const mockedAuth = auth as unknown as jest.Mock;
const mockedGetBackendToken = getBackendToken as jest.Mock;

function fakeSession(userId: string, role: "USER" | "ADMIN") {
  return {
    user: { id: userId, role },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as never;
}

function makeRequest(body: unknown) {
  return new NextRequest("http://localhost/api/admin/users/user-1/subscription", {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

describe("PATCH /api/admin/users/[id]/subscription", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    (getAdminUiSessionCookie as jest.Mock).mockResolvedValue("admin-ui-token");
    (isAdminUiSessionValid as jest.Mock).mockResolvedValue(true);
    mockedFetch = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => ({ tier: "PREMIUM", token_balance: 0, free_questions_used: 0 }),
    });
    global.fetch = mockedFetch as unknown as typeof fetch;

    mockedAuth.mockResolvedValue(fakeSession("admin-1", "ADMIN"));
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
  });

  const params = Promise.resolve({ id: "user-1" });

  it("returns 401 and never calls FastAPI when there is no session", async () => {
    mockedAuth.mockResolvedValue(null);

    const response = await PATCH(makeRequest({ tier: "PREMIUM" }), { params });

    expect(response.status).toBe(401);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("returns 403 and never calls FastAPI for a non-admin session", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1", "USER"));

    const response = await PATCH(makeRequest({ tier: "PREMIUM" }), { params });

    expect(response.status).toBe(403);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("mints a backend token and forwards the tier to FastAPI's admin endpoint", async () => {
    await PATCH(makeRequest({ tier: "PREMIUM" }), { params });

    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/admin/users/user-1/subscription"),
      expect.objectContaining({
        method: "PATCH",
        headers: {
          Authorization: "Bearer minted-backend-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ tier: "PREMIUM" }),
      }),
    );
  });

  it("passes through the upstream response body and status", async () => {
    const response = await PATCH(makeRequest({ tier: "PREMIUM" }), { params });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ tier: "PREMIUM", token_balance: 0, free_questions_used: 0 });
  });

  it("passes through a non-OK upstream response (e.g. 422 for an invalid tier)", async () => {
    mockedFetch.mockResolvedValue({
      status: 422,
      json: async () => ({ detail: "invalid tier" }),
    });

    const response = await PATCH(makeRequest({ tier: "GOLD" }), { params });

    expect(response.status).toBe(422);
  });

  it("returns 502 when FastAPI is unreachable", async () => {
    mockedFetch.mockRejectedValue(new Error("network error"));

    const response = await PATCH(makeRequest({ tier: "PREMIUM" }), { params });

    expect(response.status).toBe(502);
  });

  it("returns 400 for invalid JSON in the request body", async () => {
    const badRequest = new NextRequest("http://localhost/api/admin/users/user-1/subscription", {
      method: "PATCH",
      body: "not json",
      headers: { "Content-Type": "application/json" },
    });

    const response = await PATCH(badRequest, { params });

    expect(response.status).toBe(400);
    expect(mockedFetch).not.toHaveBeenCalled();
  });
});
