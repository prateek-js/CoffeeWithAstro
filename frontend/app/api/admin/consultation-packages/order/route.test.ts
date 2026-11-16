/**
 * Unit tests for the admin consultation-packages reorder proxy route.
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
import {
  getAdminUiSessionCookie,
  isAdminUiSessionValid,
} from "@/lib/admin-auth";
import { getBackendToken } from "@/lib/backend-token";

const mockedAuth = auth as unknown as jest.Mock;
const mockedGetBackendToken = getBackendToken as jest.Mock;

function fakeSession(userId: string, role: "USER" | "ADMIN") {
  return {
    user: { id: userId, role },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as never;
}

function setupAuthAndFetch(upstream: { status: number; json: () => Promise<unknown> }) {
  jest.clearAllMocks();
  (getAdminUiSessionCookie as jest.Mock).mockResolvedValue("admin-ui-token");
  (isAdminUiSessionValid as jest.Mock).mockResolvedValue(true);
  const mockedFetch = jest.fn().mockResolvedValue(upstream);
  global.fetch = mockedFetch as unknown as typeof fetch;
  mockedAuth.mockResolvedValue(fakeSession("admin-1", "ADMIN"));
  mockedGetBackendToken.mockResolvedValue("minted-backend-token");
  return mockedFetch;
}

import { PUT } from "./route";

describe("/api/admin/consultation-packages/order", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    mockedFetch = setupAuthAndFetch({
      status: 200,
      json: async () => [{ id: "b" }, { id: "a" }],
    });
  });

  function putRequest(body: unknown) {
    return new NextRequest("http://localhost/api/admin/consultation-packages/order", {
      method: "PUT",
      body: JSON.stringify(body),
    });
  }

  it("returns 403 for a non-admin session and never calls FastAPI", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1", "USER"));
    const response = await PUT(putRequest({ ids: ["b", "a"] }));
    expect(response.status).toBe(403);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("forwards the ids and token to FastAPI's order endpoint", async () => {
    const response = await PUT(putRequest({ ids: ["b", "a"] }));
    expect(response.status).toBe(200);
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/admin/consultation-packages/order"),
      expect.objectContaining({
        method: "PUT",
        headers: expect.objectContaining({ Authorization: "Bearer minted-backend-token" }),
        body: JSON.stringify({ ids: ["b", "a"] }),
      }),
    );
  });

  it("passes a 400 invalid_order through", async () => {
    mockedFetch.mockResolvedValue({
      status: 400,
      json: async () => ({ detail: { error: "invalid_order" } }),
    });
    expect((await PUT(putRequest({ ids: ["a"] }))).status).toBe(400);
  });

  it("returns 502 when FastAPI is unreachable", async () => {
    mockedFetch.mockRejectedValue(new Error("network error"));
    expect((await PUT(putRequest({ ids: ["a"] }))).status).toBe(502);
  });
});
