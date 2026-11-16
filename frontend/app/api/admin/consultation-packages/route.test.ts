/**
 * Unit tests for the admin consultation-packages collection proxy route.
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

import { GET, POST } from "./route";

const BODY = {
  title: "Quick Chat",
  price_inr: 275,
  duration: "10 min",
  scope: "One question",
  summary: "A short call.",
  includes: ["Call"],
};

describe("/api/admin/consultation-packages", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    mockedFetch = setupAuthAndFetch({
      status: 200,
      json: async () => [{ id: "general-phone", price_inr: 250 }],
    });
  });

  function postRequest(body: unknown) {
    return new NextRequest("http://localhost/api/admin/consultation-packages", {
      method: "POST",
      body: JSON.stringify(body),
    });
  }

  it("GET returns 401 without a session and never calls FastAPI", async () => {
    mockedAuth.mockResolvedValue(null);
    const response = await GET();
    expect(response.status).toBe(401);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("GET returns 403 for a non-admin session and never calls FastAPI", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1", "USER"));
    const response = await GET();
    expect(response.status).toBe(403);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("GET forwards the minted token to FastAPI and returns the list", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/admin/consultation-packages"),
      expect.objectContaining({ headers: { Authorization: "Bearer minted-backend-token" } }),
    );
    expect(await response.json()).toEqual([{ id: "general-phone", price_inr: 250 }]);
  });

  it("GET returns 502 when FastAPI is unreachable", async () => {
    mockedFetch.mockRejectedValue(new Error("network error"));
    expect((await GET()).status).toBe(502);
  });

  it("POST returns 403 for a non-admin session and never calls FastAPI", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1", "USER"));
    const response = await POST(postRequest(BODY));
    expect(response.status).toBe(403);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("POST forwards body and Authorization header and passes the status through", async () => {
    mockedFetch.mockResolvedValue({ status: 201, json: async () => ({ id: "pkg-1234abcd", ...BODY }) });
    const response = await POST(postRequest(BODY));
    expect(response.status).toBe(201);
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/admin/consultation-packages"),
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ Authorization: "Bearer minted-backend-token" }),
        body: JSON.stringify(BODY),
      }),
    );
    expect((await response.json()).id).toBe("pkg-1234abcd");
  });

  it("POST returns 400 for an invalid JSON body", async () => {
    const response = await POST(
      new NextRequest("http://localhost/api/admin/consultation-packages", {
        method: "POST",
        body: "not json",
      }),
    );
    expect(response.status).toBe(400);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("POST passes a FastAPI 422 through", async () => {
    mockedFetch.mockResolvedValue({ status: 422, json: async () => ({ detail: "bad" }) });
    expect((await POST(postRequest(BODY))).status).toBe(422);
  });
});
