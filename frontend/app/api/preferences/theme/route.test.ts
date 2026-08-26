/**
 * Unit tests for the theme preference route (plan.md Task 25). Follows
 * `app/api/kundli/route.test.ts`'s mocking conventions (`@/auth` and
 * `@/lib/prisma` both mocked) since this route touches Prisma directly
 * rather than proxying to FastAPI.
 */
jest.mock("@/auth", () => ({
  auth: jest.fn(),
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
import { prisma } from "@/lib/prisma";

import { PATCH } from "./route";

const mockedAuth = auth as unknown as jest.Mock;
const mockedUpdate = prisma.user.update as jest.Mock;

function fakeSession(userId: string) {
  return {
    user: { id: userId, role: "USER" },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as never;
}

function makeRequest(body: unknown) {
  return new NextRequest("http://localhost/api/preferences/theme", {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

describe("PATCH /api/preferences/theme", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUpdate.mockResolvedValue({ id: "user-1", themePreference: "roasted-mocha" });
  });

  it("returns 401 and never touches Prisma when there is no session", async () => {
    mockedAuth.mockResolvedValue(null);

    const response = await PATCH(makeRequest({ theme: "roasted-mocha" }));

    expect(response.status).toBe(401);
    expect(mockedUpdate).not.toHaveBeenCalled();
  });

  it("persists a valid theme for the authenticated user and returns it", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1"));

    const response = await PATCH(makeRequest({ theme: "roasted-mocha" }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ theme: "roasted-mocha" });
    expect(mockedUpdate).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { themePreference: "roasted-mocha" },
    });
  });

  it("returns 400 and never touches Prisma for an unrecognized theme value", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1"));

    const response = await PATCH(makeRequest({ theme: "not-a-real-theme" }));

    expect(response.status).toBe(400);
    expect(mockedUpdate).not.toHaveBeenCalled();
  });

  it("returns 400 for a missing theme field", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1"));

    const response = await PATCH(makeRequest({}));

    expect(response.status).toBe(400);
    expect(mockedUpdate).not.toHaveBeenCalled();
  });

  it("returns 400 for invalid JSON in the request body", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1"));
    const badRequest = new NextRequest("http://localhost/api/preferences/theme", {
      method: "PATCH",
      body: "not json",
      headers: { "Content-Type": "application/json" },
    });

    const response = await PATCH(badRequest);

    expect(response.status).toBe(400);
    expect(mockedUpdate).not.toHaveBeenCalled();
  });
});
