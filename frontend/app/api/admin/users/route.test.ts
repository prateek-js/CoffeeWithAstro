/**
 * Unit tests for the admin user-list route. Mirrors
 * `app/api/admin/rules/route.test.ts`'s conventions for the auth/role guard
 * and mocking `@/lib/prisma`.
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
    user: {
      findMany: jest.fn(),
    },
  },
}));

import { auth } from "@/auth";
import { getBackendToken } from "@/lib/backend-token";
import {
  getAdminUiSessionCookie,
  isAdminUiSessionValid,
} from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";

import { GET } from "./route";

const mockedAuth = auth as unknown as jest.Mock;
const mockedGetBackendToken = getBackendToken as jest.Mock;
const mockedFindMany = prisma.user.findMany as jest.Mock;

function fakeSession(userId: string, role: "USER" | "ADMIN") {
  return {
    user: { id: userId, role },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as never;
}

describe("GET /api/admin/users", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getAdminUiSessionCookie as jest.Mock).mockResolvedValue("admin-ui-token");
    (isAdminUiSessionValid as jest.Mock).mockResolvedValue(true);
    mockedAuth.mockResolvedValue(fakeSession("admin-1", "ADMIN"));
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
    mockedFindMany.mockResolvedValue([
      { id: "user-1", email: "a@example.com", role: "USER", subscription: { tier: "PREMIUM" } },
      { id: "user-2", email: "b@example.com", role: "USER", subscription: null },
    ]);
  });

  it("returns 401 and never queries Prisma when there is no session", async () => {
    mockedAuth.mockResolvedValue(null);

    const response = await GET();

    expect(response.status).toBe(401);
    expect(mockedFindMany).not.toHaveBeenCalled();
  });

  it("returns 403 and never queries Prisma for a non-admin session", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1", "USER"));

    const response = await GET();

    expect(response.status).toBe(403);
    expect(mockedFindMany).not.toHaveBeenCalled();
  });

  it("returns each user's tier, defaulting to FREE when no subscription row exists", async () => {
    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual([
      { id: "user-1", email: "a@example.com", role: "USER", tier: "PREMIUM" },
      { id: "user-2", email: "b@example.com", role: "USER", tier: "FREE" },
    ]);
  });

  it("defaults ADMIN users to PREMIUM tier even without a subscription row", async () => {
    mockedFindMany.mockResolvedValue([
      { id: "admin-user", email: "admin@example.com", role: "ADMIN", subscription: null },
    ]);

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual([
      { id: "admin-user", email: "admin@example.com", role: "ADMIN", tier: "PREMIUM" },
    ]);
  });

  it("queries Prisma with the subscription tier and experience profile included", async () => {
    await GET();

    expect(mockedFindMany).toHaveBeenCalledWith({
      select: {
        id: true,
        email: true,
        role: true,
        profileType: true,
        subscription: { select: { tier: true } },
      },
      orderBy: { email: "asc" },
    });
  });
});
