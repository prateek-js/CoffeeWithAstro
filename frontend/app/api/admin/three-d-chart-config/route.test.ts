/**
 * Unit tests for the admin 3D chart pricing config proxy route (TASK-015).
 * Mirrors `app/api/admin/credit-packs/route.test.ts`'s GET conventions and
 * `app/api/admin/credit-packs/[id]/route.test.ts`'s PATCH conventions.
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

import { GET, PATCH } from "./route";

const mockedAuth = auth as unknown as jest.Mock;
const mockedGetBackendToken = getBackendToken as jest.Mock;

function fakeSession(userId: string, role: "USER" | "ADMIN") {
  return {
    user: { id: userId, role },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as never;
}

const CONFIG_BODY = {
  id: "singleton",
  price_in_rupees: 499,
  duration_days: 180,
  updated_at: "2026-01-01T00:00:00Z",
};

function patchRequest(body: unknown) {
  return new NextRequest("http://localhost/api/admin/three-d-chart-config", {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

describe("/api/admin/three-d-chart-config", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    (getAdminUiSessionCookie as jest.Mock).mockResolvedValue("admin-ui-token");
    (isAdminUiSessionValid as jest.Mock).mockResolvedValue(true);
    mockedFetch = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => CONFIG_BODY,
    });
    global.fetch = mockedFetch as unknown as typeof fetch;

    mockedAuth.mockResolvedValue(fakeSession("admin-1", "ADMIN"));
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
  });

  describe("GET", () => {
    it("returns 401 and never mints a token or calls FastAPI when there is no session", async () => {
      mockedAuth.mockResolvedValue(null);

      const response = await GET();

      expect(response.status).toBe(401);
      expect(mockedGetBackendToken).not.toHaveBeenCalled();
      expect(mockedFetch).not.toHaveBeenCalled();
    });

    it("returns 403 and never calls FastAPI for a non-admin session", async () => {
      mockedAuth.mockResolvedValue(fakeSession("user-1", "USER"));

      const response = await GET();

      expect(response.status).toBe(403);
      expect(mockedFetch).not.toHaveBeenCalled();
    });

    it("mints a backend token and forwards it as the outbound Authorization header", async () => {
      const response = await GET();
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(mockedFetch).toHaveBeenCalledWith(
        expect.stringContaining("/admin/three-d-chart-config"),
        expect.objectContaining({ headers: { Authorization: "Bearer minted-backend-token" } }),
      );
      expect(body).toEqual(expect.objectContaining({ price_in_rupees: 499, duration_days: 180 }));
    });

    it("returns 502 when FastAPI is unreachable", async () => {
      mockedFetch.mockRejectedValue(new Error("network error"));

      const response = await GET();

      expect(response.status).toBe(502);
    });
  });

  describe("PATCH", () => {
    it("returns 401 and never calls FastAPI when there is no session", async () => {
      mockedAuth.mockResolvedValue(null);

      const response = await PATCH(patchRequest({ price_in_rupees: 599 }));

      expect(response.status).toBe(401);
      expect(mockedFetch).not.toHaveBeenCalled();
    });

    it("returns 403 and never calls FastAPI for a non-admin session", async () => {
      mockedAuth.mockResolvedValue(fakeSession("user-1", "USER"));

      const response = await PATCH(patchRequest({ price_in_rupees: 599 }));

      expect(response.status).toBe(403);
      expect(mockedFetch).not.toHaveBeenCalled();
    });

    it("mints a backend token and forwards the body to FastAPI's admin endpoint", async () => {
      await PATCH(patchRequest({ price_in_rupees: 599 }));

      expect(mockedFetch).toHaveBeenCalledWith(
        expect.stringContaining("/admin/three-d-chart-config"),
        expect.objectContaining({
          method: "PATCH",
          headers: {
            Authorization: "Bearer minted-backend-token",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ price_in_rupees: 599 }),
        }),
      );
    });

    it("passes through the upstream response body and status", async () => {
      mockedFetch.mockResolvedValue({
        status: 200,
        json: async () => ({ ...CONFIG_BODY, price_in_rupees: 599 }),
      });

      const response = await PATCH(patchRequest({ price_in_rupees: 599 }));
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body).toEqual(expect.objectContaining({ price_in_rupees: 599 }));
    });

    it("returns 502 when FastAPI is unreachable", async () => {
      mockedFetch.mockRejectedValue(new Error("network error"));

      const response = await PATCH(patchRequest({ price_in_rupees: 599 }));

      expect(response.status).toBe(502);
    });

    it("returns 400 for invalid JSON in the request body", async () => {
      const badRequest = new NextRequest("http://localhost/api/admin/three-d-chart-config", {
        method: "PATCH",
        body: "not json",
        headers: { "Content-Type": "application/json" },
      });

      const response = await PATCH(badRequest);

      expect(response.status).toBe(400);
      expect(mockedFetch).not.toHaveBeenCalled();
    });

    it("passes through an upstream validation error verbatim", async () => {
      mockedFetch.mockResolvedValue({
        status: 422,
        json: async () => ({ detail: [{ msg: "price_in_rupees must be >= 0" }] }),
      });

      const response = await PATCH(patchRequest({ price_in_rupees: -1 }));
      const body = await response.json();

      expect(response.status).toBe(422);
      expect(body.detail).toBeDefined();
    });
  });
});
