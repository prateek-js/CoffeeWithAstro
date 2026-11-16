/**
 * Unit tests for the admin consultation-packages item proxy route.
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

import { DELETE, PATCH } from "./route";

const params = (id: string) => ({ params: Promise.resolve({ id }) });

describe("/api/admin/consultation-packages/[id]", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    mockedFetch = setupAuthAndFetch({
      status: 200,
      json: async () => ({ id: "general-phone", price_inr: 275 }),
    });
  });

  function patchRequest(body: unknown) {
    return new NextRequest("http://localhost/api/admin/consultation-packages/general-phone", {
      method: "PATCH",
      body: JSON.stringify(body),
    });
  }

  function deleteRequest() {
    return new NextRequest("http://localhost/api/admin/consultation-packages/general-phone", {
      method: "DELETE",
    });
  }

  it("PATCH returns 403 for a non-admin session and never calls FastAPI", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1", "USER"));
    const response = await PATCH(patchRequest({ price_inr: 275 }), params("general-phone"));
    expect(response.status).toBe(403);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("PATCH forwards method, body and token to the item URL", async () => {
    const response = await PATCH(patchRequest({ price_inr: 275 }), params("general-phone"));
    expect(response.status).toBe(200);
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/admin/consultation-packages/general-phone"),
      expect.objectContaining({
        method: "PATCH",
        headers: expect.objectContaining({ Authorization: "Bearer minted-backend-token" }),
        body: JSON.stringify({ price_inr: 275 }),
      }),
    );
  });

  it("PATCH returns 502 when FastAPI is unreachable", async () => {
    mockedFetch.mockRejectedValue(new Error("network error"));
    const response = await PATCH(patchRequest({ price_inr: 275 }), params("general-phone"));
    expect(response.status).toBe(502);
  });

  it("DELETE returns 403 for a non-admin session and never calls FastAPI", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1", "USER"));
    const response = await DELETE(deleteRequest(), params("general-phone"));
    expect(response.status).toBe(403);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("DELETE passes a 204 through with an empty body", async () => {
    mockedFetch.mockResolvedValue({ status: 204, json: async () => { throw new Error("no body"); } });
    const response = await DELETE(deleteRequest(), params("general-phone"));
    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/admin/consultation-packages/general-phone"),
      expect.objectContaining({
        method: "DELETE",
        headers: { Authorization: "Bearer minted-backend-token" },
      }),
    );
  });

  it("DELETE passes a 404 error body through", async () => {
    mockedFetch.mockResolvedValue({
      status: 404,
      json: async () => ({ detail: { error: "package_not_found" } }),
    });
    const response = await DELETE(deleteRequest(), params("nope"));
    expect(response.status).toBe(404);
    expect((await response.json()).detail.error).toBe("package_not_found");
  });

  it("DELETE returns 502 when FastAPI is unreachable", async () => {
    mockedFetch.mockRejectedValue(new Error("network error"));
    expect((await DELETE(deleteRequest(), params("general-phone"))).status).toBe(502);
  });
});
