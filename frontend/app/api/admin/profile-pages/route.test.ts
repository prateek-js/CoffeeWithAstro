/**
 * Unit tests for the admin page-audience override routes (TASK-055
 * follow-up). Mirrors the sibling admin routes' conventions: the layered
 * admin guard (401 no-session → 401 no-admin-UI-session → 403 non-admin,
 * 401 before 403), real `NextRequest` objects, and a mocked Prisma.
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

jest.mock("@/lib/same-origin", () => ({
  assertSameOrigin: jest.fn(),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    profilePageOverride: {
      findMany: jest.fn(),
      upsert: jest.fn(),
      deleteMany: jest.fn(),
    },
  },
}));

import { NextRequest } from "next/server";

import { auth } from "@/auth";
import {
  getAdminUiSessionCookie,
  isAdminUiSessionValid,
} from "@/lib/admin-auth";
import { getBackendToken } from "@/lib/backend-token";
import { assertSameOrigin } from "@/lib/same-origin";
import { prisma } from "@/lib/prisma";

import { DELETE, GET, PATCH } from "./route";

const mockedAuth = auth as unknown as jest.Mock;
const mockedGetAdminUiCookie = getAdminUiSessionCookie as jest.Mock;
const mockedIsAdminUiSessionValid = isAdminUiSessionValid as jest.Mock;
const mockedGetBackendToken = getBackendToken as jest.Mock;
const mockedFindMany = prisma.profilePageOverride.findMany as jest.Mock;
const mockedUpsert = prisma.profilePageOverride.upsert as jest.Mock;
const mockedDeleteMany = prisma.profilePageOverride.deleteMany as jest.Mock;

function fakeSession(role: "USER" | "ADMIN") {
  return {
    user: { id: "admin-1", role },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as never;
}

function makePatchRequest(body: unknown) {
  return new NextRequest("http://localhost/api/admin/profile-pages", {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

function makeDeleteRequest(key: string) {
  return new NextRequest(
    `http://localhost/api/admin/profile-pages?key=${encodeURIComponent(key)}`,
    { method: "DELETE" },
  );
}

describe("/api/admin/profile-pages", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (assertSameOrigin as jest.Mock).mockReturnValue(null);
    mockedGetAdminUiCookie.mockResolvedValue("admin-ui-token");
    mockedIsAdminUiSessionValid.mockResolvedValue(true);
    mockedAuth.mockResolvedValue(fakeSession("ADMIN"));
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
    mockedFindMany.mockResolvedValue([]);
    mockedUpsert.mockImplementation(({ where, create }) =>
      Promise.resolve({ key: where.key, audience: create.audience, updatedAt: new Date() }),
    );
    mockedDeleteMany.mockResolvedValue({ count: 1 });
  });

  describe("guard (all three methods)", () => {
    it.each([
      ["GET", () => GET()],
      ["PATCH", () => PATCH(makePatchRequest({ key: "/dashboard/chart", audience: "both" }))],
      ["DELETE", () => DELETE(makeDeleteRequest("/dashboard/chart"))],
    ])("%s returns 401 before any role check when there is no session", async (_method, call) => {
      mockedAuth.mockResolvedValue(null);

      const response = await call();
      expect(response.status).toBe(401);
    });

    it.each([
      ["GET", () => GET()],
      ["PATCH", () => PATCH(makePatchRequest({ key: "/dashboard/chart", audience: "both" }))],
      ["DELETE", () => DELETE(makeDeleteRequest("/dashboard/chart"))],
    ])("%s returns 401 when the admin-UI password session is missing", async (_method, call) => {
      mockedIsAdminUiSessionValid.mockResolvedValue(false);

      const response = await call();
      expect(response.status).toBe(401);
    });

    it.each([
      ["GET", () => GET()],
      ["PATCH", () => PATCH(makePatchRequest({ key: "/dashboard/chart", audience: "both" }))],
      ["DELETE", () => DELETE(makeDeleteRequest("/dashboard/chart"))],
    ])("%s returns 403 for a non-admin session", async (_method, call) => {
      mockedAuth.mockResolvedValue(fakeSession("USER"));

      const response = await call();
      expect(response.status).toBe(403);
      expect(mockedFindMany).not.toHaveBeenCalled();
      expect(mockedUpsert).not.toHaveBeenCalled();
      expect(mockedDeleteMany).not.toHaveBeenCalled();
    });
  });

  describe("GET", () => {
    it("returns every registered entry with its effective audience and override flag", async () => {
      mockedFindMany.mockResolvedValue([
        { key: "/dashboard/chart", audience: "both", updatedAt: new Date() },
      ]);

      const response = await GET();
      const body = (await response.json()) as {
        pages: Array<{ key: string; audience: string; defaultAudience: string; overridden: boolean }>;
      };

      expect(response.status).toBe(200);
      const keys = body.pages.map((page) => page.key);
      expect(keys).toContain("/dashboard/chart");
      expect(keys).toContain("synastry");

      const chart = body.pages.find((page) => page.key === "/dashboard/chart");
      expect(chart).toMatchObject({
        audience: "both",
        defaultAudience: "astrologer",
        overridden: true,
      });
      const dream = body.pages.find((page) => page.key === "/dashboard/dream");
      expect(dream).toMatchObject({ audience: "both", defaultAudience: "both", overridden: false });
    });

    it("drops stale override rows for keys the registry no longer knows", async () => {
      mockedFindMany.mockResolvedValue([
        { key: "/dashboard/removed-page", audience: "general", updatedAt: new Date() },
      ]);

      const response = await GET();
      const body = (await response.json()) as { pages: Array<{ overridden: boolean }> };
      expect(response.status).toBe(200);
      expect(body.pages.every((page) => !page.overridden)).toBe(true);
    });
  });

  describe("PATCH", () => {
    it("upserts a valid override directly via Prisma", async () => {
      const response = await PATCH(
        makePatchRequest({ key: "/dashboard/chart", audience: "both" }),
      );

      expect(response.status).toBe(200);
      expect(mockedUpsert).toHaveBeenCalledWith({
        where: { key: "/dashboard/chart" },
        create: { key: "/dashboard/chart", audience: "both" },
        update: { audience: "both" },
      });
      await expect(response.json()).resolves.toEqual(
        expect.objectContaining({ key: "/dashboard/chart", audience: "both" }),
      );
    });

    it("accepts per-kundli tool keys", async () => {
      const response = await PATCH(makePatchRequest({ key: "synastry", audience: "general" }));

      expect(response.status).toBe(200);
      expect(mockedUpsert).toHaveBeenCalledWith(
        expect.objectContaining({ where: { key: "synastry" } }),
      );
    });

    it("returns 400 invalid_key for an unregistered key and never touches Prisma", async () => {
      const response = await PATCH(
        makePatchRequest({ key: "/dashboard/nope", audience: "both" }),
      );

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toEqual({ error: "invalid_key" });
      expect(mockedUpsert).not.toHaveBeenCalled();
    });

    it("returns 400 invalid_profile for an unknown audience", async () => {
      const response = await PATCH(
        makePatchRequest({ key: "/dashboard/chart", audience: "ASTROLOGER" }),
      );

      expect(response.status).toBe(400);
      const body = (await response.json()) as { error: string; allowed: string[] };
      expect(body.error).toBe("invalid_profile");
      expect(body.allowed).toEqual(["astrologer", "general", "both"]);
      expect(mockedUpsert).not.toHaveBeenCalled();
    });

    it("returns 400 for invalid JSON", async () => {
      const badRequest = new NextRequest("http://localhost/api/admin/profile-pages", {
        method: "PATCH",
        body: "not json",
        headers: { "Content-Type": "application/json" },
      });

      const response = await PATCH(badRequest);

      expect(response.status).toBe(400);
      expect(mockedUpsert).not.toHaveBeenCalled();
    });
  });

  describe("DELETE", () => {
    it("removes the override row (reset to registry default)", async () => {
      const response = await DELETE(makeDeleteRequest("/dashboard/chart"));

      expect(response.status).toBe(200);
      expect(mockedDeleteMany).toHaveBeenCalledWith({ where: { key: "/dashboard/chart" } });
      await expect(response.json()).resolves.toEqual({
        key: "/dashboard/chart",
        reset: true,
      });
    });

    it("is idempotent for an override that no longer exists", async () => {
      mockedDeleteMany.mockResolvedValue({ count: 0 });

      const response = await DELETE(makeDeleteRequest("synastry"));

      expect(response.status).toBe(200);
    });

    it("returns 400 invalid_key for an unregistered key", async () => {
      const response = await DELETE(makeDeleteRequest("/dashboard/nope"));

      expect(response.status).toBe(400);
      expect(mockedDeleteMany).not.toHaveBeenCalled();
    });
  });
});
