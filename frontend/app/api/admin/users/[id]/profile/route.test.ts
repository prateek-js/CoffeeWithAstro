/**
 * Unit tests for the admin profile-switcher route (TASK-055). Mirrors
 * `app/api/admin/users/[id]/subscription/route.test.ts`'s conventions:
 * real `NextRequest` objects, the layered admin guard (401 no-session →
 * 401 no-admin-UI-session → 403 non-admin, 401 before 403) and a mocked
 * `@/lib/prisma` for the direct update.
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
    user: {
      update: jest.fn(),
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
import { assertSameOrigin } from "@/lib/same-origin";
import { prisma } from "@/lib/prisma";

import { PATCH } from "./route";

const mockedAuth = auth as unknown as jest.Mock;
const mockedGetBackendToken = getBackendToken as jest.Mock;
const mockedGetAdminUiCookie = getAdminUiSessionCookie as jest.Mock;
const mockedIsAdminUiSessionValid = isAdminUiSessionValid as jest.Mock;
const mockedAssertSameOrigin = assertSameOrigin as jest.Mock;
const mockedUpdate = prisma.user.update as jest.Mock;

function fakeSession(userId: string, role: "USER" | "ADMIN") {
  return {
    user: { id: userId, role },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as never;
}

function makeRequest(body: unknown) {
  return new NextRequest("http://localhost/api/admin/users/user-9/profile", {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

describe("PATCH /api/admin/users/[id]/profile", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedAssertSameOrigin.mockReturnValue(null);
    mockedGetAdminUiCookie.mockResolvedValue("admin-ui-token");
    mockedIsAdminUiSessionValid.mockResolvedValue(true);
    mockedAuth.mockResolvedValue(fakeSession("admin-1", "ADMIN"));
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
    mockedUpdate.mockResolvedValue({
      id: "user-9",
      email: "u9@example.com",
      profileType: "GENERAL",
    });
  });

  it("returns 401 before any role check when there is no session", async () => {
    mockedAuth.mockResolvedValue(null);

    const response = await PATCH(makeRequest({ profile: "GENERAL" }), PARAMS);

    expect(response.status).toBe(401);
    expect(mockedUpdate).not.toHaveBeenCalled();
  });

  it("returns 401 when the admin-UI password session is missing", async () => {
    mockedIsAdminUiSessionValid.mockResolvedValue(false);

    const response = await PATCH(makeRequest({ profile: "GENERAL" }), PARAMS);

    expect(response.status).toBe(401);
    expect(mockedUpdate).not.toHaveBeenCalled();
  });

  it("returns 403 for a non-admin session and never touches Prisma", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1", "USER"));

    const response = await PATCH(makeRequest({ profile: "GENERAL" }), PARAMS);

    expect(response.status).toBe(403);
    expect(mockedUpdate).not.toHaveBeenCalled();
  });

  it("returns 400 for invalid JSON in the request body", async () => {
    const badRequest = new NextRequest("http://localhost/api/admin/users/user-9/profile", {
      method: "PATCH",
      body: "not json",
      headers: { "Content-Type": "application/json" },
    });

    const response = await PATCH(badRequest, PARAMS);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "invalid_json" });
    expect(mockedUpdate).not.toHaveBeenCalled();
  });

  it("returns 400 for an unknown profile value and never touches Prisma", async () => {
    const response = await PATCH(makeRequest({ profile: "WIZARD" }), PARAMS);

    expect(response.status).toBe(400);
    const body = (await response.json()) as { error: string; allowed: string[] };
    expect(body.error).toBe("invalid_profile");
    expect(body.allowed).toEqual(["ASTROLOGER", "GENERAL"]);
    expect(mockedUpdate).not.toHaveBeenCalled();
  });

  it("updates the row directly via Prisma and returns the updated user", async () => {
    const response = await PATCH(makeRequest({ profile: "GENERAL" }), PARAMS);

    expect(response.status).toBe(200);
    expect(mockedUpdate).toHaveBeenCalledWith({
      where: { id: "user-9" },
      data: { profileType: "GENERAL" },
      select: { id: true, email: true, profileType: true },
    });
    await expect(response.json()).resolves.toEqual({
      id: "user-9",
      email: "u9@example.com",
      profileType: "GENERAL",
    });
  });

  it("accepts ASTROLOGER as well as GENERAL", async () => {
    mockedUpdate.mockResolvedValue({
      id: "user-9",
      email: "u9@example.com",
      profileType: "ASTROLOGER",
    });

    const response = await PATCH(makeRequest({ profile: "ASTROLOGER" }), PARAMS);

    expect(response.status).toBe(200);
    expect(mockedUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ data: { profileType: "ASTROLOGER" } }),
    );
  });

  it("maps a Prisma failure (unknown user) to 400 update_failed", async () => {
    mockedUpdate.mockRejectedValue(new Error("P2025"));

    const response = await PATCH(makeRequest({ profile: "GENERAL" }), PARAMS);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "update_failed" });
  });
});

const PARAMS = { params: Promise.resolve({ id: "user-9" }) };
