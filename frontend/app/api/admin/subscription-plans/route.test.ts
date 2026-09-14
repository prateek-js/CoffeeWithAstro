/**
 * Unit tests for the admin subscription-plans proxy route. Mirrors
 * `app/api/admin/categories/route.test.ts`'s conventions.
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

import { GET, POST } from "./route";

const mockedAuth = auth as unknown as jest.Mock;
const mockedGetBackendToken = getBackendToken as jest.Mock;

function fakeSession(userId: string, role: "USER" | "ADMIN") {
  return {
    user: { id: userId, role },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as never;
}

describe("/api/admin/subscription-plans", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    (getAdminUiSessionCookie as jest.Mock).mockResolvedValue("admin-ui-token");
    (isAdminUiSessionValid as jest.Mock).mockResolvedValue(true);
    mockedFetch = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => [
        {
          id: "1",
          slug: "monthly",
          name: "Monthly",
          cadence: "MONTHLY",
          duration_days: 30,
          price_in_rupees: 499,
          active: true,
        },
      ],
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
        expect.stringContaining("/admin/subscription-plans"),
        expect.objectContaining({ headers: { Authorization: "Bearer minted-backend-token" } }),
      );
      expect(body).toEqual([
        expect.objectContaining({ slug: "monthly", cadence: "MONTHLY" }),
      ]);
    });

    it("returns 502 when FastAPI is unreachable", async () => {
      mockedFetch.mockRejectedValue(new Error("network error"));

      const response = await GET();

      expect(response.status).toBe(502);
    });
  });

  describe("POST", () => {
    function postRequest(body: unknown) {
      return new NextRequest("http://localhost/api/admin/subscription-plans", {
        method: "POST",
        body: JSON.stringify(body),
      });
    }

    it("returns 403 and never calls FastAPI for a non-admin session", async () => {
      mockedAuth.mockResolvedValue(fakeSession("user-1", "USER"));

      const response = await POST(
        postRequest({ slug: "monthly", name: "Monthly", cadence: "MONTHLY", price_in_rupees: 499 }),
      );

      expect(response.status).toBe(403);
      expect(mockedFetch).not.toHaveBeenCalled();
    });

    it("forwards the request body and Authorization header to FastAPI", async () => {
      mockedFetch.mockResolvedValue({
        status: 201,
        json: async () => ({
          id: "new-1",
          slug: "monthly",
          name: "Monthly",
          cadence: "MONTHLY",
          duration_days: 30,
          price_in_rupees: 499,
          active: true,
        }),
      });

      const response = await POST(
        postRequest({ slug: "monthly", name: "Monthly", cadence: "MONTHLY", price_in_rupees: 499 }),
      );
      const body = await response.json();

      expect(response.status).toBe(201);
      expect(mockedFetch).toHaveBeenCalledWith(
        expect.stringContaining("/admin/subscription-plans"),
        expect.objectContaining({
          method: "POST",
          headers: {
            Authorization: "Bearer minted-backend-token",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            slug: "monthly",
            name: "Monthly",
            cadence: "MONTHLY",
            price_in_rupees: 499,
          }),
        }),
      );
      expect(body).toEqual(
        expect.objectContaining({ id: "new-1", slug: "monthly" }),
      );
    });
  });
});
