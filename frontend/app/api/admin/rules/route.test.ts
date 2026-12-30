/**
 * Unit tests for the admin all-rules proxy route. Mirrors
 * `app/api/admin/condition-types/route.test.ts`'s conventions for the
 * auth/role guard, plus `app/api/chart/[id]/route.test.ts`'s convention for
 * mocking `@/lib/prisma`. Additionally asserts the email-enrichment
 * behaviour and that `condition_tree` is never present on the response.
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

const RAW_RULE = {
  id: "rule-1",
  user_id: "user-2",
  name: "Test rule",
  category_id: "cat-1",
  condition_tree: { type: "LEAF", conditionType: "planet_in_house", params: {} },
  sentiment: "positive",
  strength: 7,
  summary: "A test rule",
  is_admin_rule: false,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
};

describe("GET /api/admin/rules", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    (getAdminUiSessionCookie as jest.Mock).mockResolvedValue("admin-ui-token");
    (isAdminUiSessionValid as jest.Mock).mockResolvedValue(true);
    mockedFetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [RAW_RULE],
    });
    global.fetch = mockedFetch as unknown as typeof fetch;

    mockedAuth.mockResolvedValue(fakeSession("admin-1", "ADMIN"));
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
    mockedFindMany.mockResolvedValue([{ id: "user-2", email: "owner@example.com" }]);
  });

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
    await GET();

    expect(mockedGetBackendToken).toHaveBeenCalledWith(
      null,
      expect.objectContaining({
        id: "admin-1", role: "ADMIN", kind: "LEGACY_GOOGLE", credentialsVersion: null,
      }),
    );
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/rules"),
      expect.objectContaining({ headers: { Authorization: "Bearer minted-backend-token" } }),
    );
  });

  it("enriches each rule with the owner's email via a Prisma lookup and strips condition_tree", async () => {
    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mockedFindMany).toHaveBeenCalledWith({
      where: { id: { in: ["user-2"] } },
      select: { id: true, email: true },
    });
    expect(body).toEqual([
      {
        id: "rule-1",
        name: "Test rule",
        category_id: "cat-1",
        sentiment: "positive",
        strength: 7,
        is_admin_rule: false,
        user_id: "user-2",
        user_email: "owner@example.com",
      },
    ]);
    expect(body[0]).not.toHaveProperty("condition_tree");
  });

  it("falls back to null user_email when no matching user is found", async () => {
    mockedFindMany.mockResolvedValue([]);

    const response = await GET();
    const body = await response.json();

    expect(body[0].user_email).toBeNull();
  });

  it("returns 502 when FastAPI is unreachable", async () => {
    mockedFetch.mockRejectedValue(new Error("network error"));

    const response = await GET();

    expect(response.status).toBe(502);
  });

  it("passes through non-OK upstream responses without querying Prisma", async () => {
    mockedFetch.mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({ error: "internal" }),
    });

    const response = await GET();

    expect(response.status).toBe(500);
    expect(mockedFindMany).not.toHaveBeenCalled();
  });
});
