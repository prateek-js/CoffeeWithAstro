/**
 * Unit tests for the admin subscription-plan item proxy route. Mirrors
 * `app/api/admin/users/[id]/subscription/route.test.ts`'s PATCH conventions.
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
  return new NextRequest("http://localhost/api/admin/subscription-plans/plan-1", {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

describe("PATCH /api/admin/subscription-plans/[id]", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    (getAdminUiSessionCookie as jest.Mock).mockResolvedValue("admin-ui-token");
    (isAdminUiSessionValid as jest.Mock).mockResolvedValue(true);
    mockedFetch = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => ({
        id: "plan-1",
        slug: "monthly",
        name: "Monthly",
        cadence: "MONTHLY",
        duration_days: 30,
        price_in_rupees: 499,
        active: false,
      }),
    });
    global.fetch = mockedFetch as unknown as typeof fetch;

    mockedAuth.mockResolvedValue(fakeSession("admin-1", "ADMIN"));
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
  });

  const params = Promise.resolve({ id: "plan-1" });

  it("returns 401 and never calls FastAPI when there is no session", async () => {
    mockedAuth.mockResolvedValue(null);

    const response = await PATCH(makeRequest({ active: false }), { params });

    expect(response.status).toBe(401);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("returns 403 and never calls FastAPI for a non-admin session", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1", "USER"));

    const response = await PATCH(makeRequest({ active: false }), { params });

    expect(response.status).toBe(403);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("mints a backend token and forwards the body to FastAPI's admin endpoint", async () => {
    await PATCH(makeRequest({ active: false }), { params });

    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/admin/subscription-plans/plan-1"),
      expect.objectContaining({
        method: "PATCH",
        headers: {
          Authorization: "Bearer minted-backend-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ active: false }),
      }),
    );
  });

  it("passes through the upstream response body and status", async () => {
    const response = await PATCH(makeRequest({ active: false }), { params });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual(expect.objectContaining({ id: "plan-1", active: false }));
  });

  it("returns 502 when FastAPI is unreachable", async () => {
    mockedFetch.mockRejectedValue(new Error("network error"));

    const response = await PATCH(makeRequest({ active: false }), { params });

    expect(response.status).toBe(502);
  });

  it("returns 400 for invalid JSON in the request body", async () => {
    const badRequest = new NextRequest("http://localhost/api/admin/subscription-plans/plan-1", {
      method: "PATCH",
      body: "not json",
      headers: { "Content-Type": "application/json" },
    });

    const response = await PATCH(badRequest, { params });

    expect(response.status).toBe(400);
    expect(mockedFetch).not.toHaveBeenCalled();
  });
});
