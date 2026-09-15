/**
 * Unit tests for the admin app-settings route (Task E). Mirrors
 * `app/api/admin/users/route.test.ts`'s conventions for the auth/role guard
 * and mocking `@/lib/prisma` — this route is Prisma-backed, not a FastAPI
 * proxy, so `@/lib/backend-token` is mocked only to keep the guard's module
 * graph light and to assert the guard still ran.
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

jest.mock("@/lib/prisma", () => ({
  prisma: {
    appSettings: {
      upsert: jest.fn(),
    },
  },
}));

import { NextRequest } from "next/server";

import { auth } from "@/auth";
import { getBackendToken } from "@/lib/backend-token";
import {
  getAdminUiSessionCookie,
  isAdminUiSessionValid,
} from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";

import { GET, PATCH } from "./route";

const mockedAuth = auth as unknown as jest.Mock;
const mockedGetBackendToken = getBackendToken as jest.Mock;
const mockedUpsert = prisma.appSettings.upsert as jest.Mock;

function fakeSession(userId: string, role: "USER" | "ADMIN") {
  return {
    user: { id: userId, role },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as never;
}

function patchRequest(body: unknown) {
  return new NextRequest("http://localhost/api/admin/settings", {
    method: "PATCH",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
}

describe("/api/admin/settings", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getAdminUiSessionCookie as jest.Mock).mockResolvedValue("admin-ui-token");
    (isAdminUiSessionValid as jest.Mock).mockResolvedValue(true);
    mockedAuth.mockResolvedValue(fakeSession("admin-1", "ADMIN"));
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
    mockedUpsert.mockResolvedValue({
      id: "singleton",
      maxFreeKundlis: 5,
      updatedAt: new Date("2026-09-15T00:00:00Z"),
    });
  });

  describe("GET", () => {
    it("returns 401 when there is no session", async () => {
      mockedAuth.mockResolvedValue(null);

      const response = await GET();

      expect(response.status).toBe(401);
      expect(mockedUpsert).not.toHaveBeenCalled();
    });

    it("returns 403 for a non-admin session before any admin-UI session check", async () => {
      mockedAuth.mockResolvedValue(fakeSession("user-1", "USER"));

      const response = await GET();

      expect(response.status).toBe(403);
      expect(mockedUpsert).not.toHaveBeenCalled();
    });

    it("returns 401 when the admin-UI password session is missing", async () => {
      (isAdminUiSessionValid as jest.Mock).mockResolvedValue(false);

      const response = await GET();

      expect(response.status).toBe(401);
      expect(mockedUpsert).not.toHaveBeenCalled();
    });

    it("returns the singleton row's maxFreeKundlis", async () => {
      const response = await GET();
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.maxFreeKundlis).toBe(5);
      expect(mockedUpsert).toHaveBeenCalledWith({
        where: { id: "singleton" },
        update: {},
        create: { id: "singleton" },
      });
    });
  });

  describe("PATCH", () => {
    it("returns 401 when there is no session", async () => {
      mockedAuth.mockResolvedValue(null);

      const response = await PATCH(patchRequest({ maxFreeKundlis: 3 }));

      expect(response.status).toBe(401);
      expect(mockedUpsert).not.toHaveBeenCalled();
    });

    it("returns 403 for a non-admin session", async () => {
      mockedAuth.mockResolvedValue(fakeSession("user-1", "USER"));

      const response = await PATCH(patchRequest({ maxFreeKundlis: 3 }));

      expect(response.status).toBe(403);
      expect(mockedUpsert).not.toHaveBeenCalled();
    });

    it("updates maxFreeKundlis and returns the new value", async () => {
      mockedUpsert.mockResolvedValue({
        id: "singleton",
        maxFreeKundlis: 10,
        updatedAt: new Date("2026-09-15T01:00:00Z"),
      });

      const response = await PATCH(patchRequest({ maxFreeKundlis: 10 }));
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.maxFreeKundlis).toBe(10);
      expect(mockedUpsert).toHaveBeenCalledWith({
        where: { id: "singleton" },
        update: { maxFreeKundlis: 10 },
        create: { id: "singleton", maxFreeKundlis: 10 },
      });
    });

    it.each([
      0,
      1001,
      2.5,
      "5",
      null,
    ])("returns 422 for an invalid maxFreeKundlis: %p", async (value) => {
      const response = await PATCH(patchRequest({ maxFreeKundlis: value }));
      const body = await response.json();

      expect(response.status).toBe(422);
      expect(body.error).toBe("validation_error");
      expect(mockedUpsert).not.toHaveBeenCalled();
    });

    it("returns 400 for an unparseable body", async () => {
      const response = await PATCH(
        new NextRequest("http://localhost/api/admin/settings", {
          method: "PATCH",
          body: "not json",
          headers: { "Content-Type": "application/json" },
        }),
      );

      expect(response.status).toBe(400);
      expect(mockedUpsert).not.toHaveBeenCalled();
    });
  });
});
