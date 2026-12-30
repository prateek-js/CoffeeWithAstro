/**
 * Unit tests for the admin rule-verification proxy route. Mirrors
 * `app/api/admin/rules/route.test.ts`'s conventions for the auth/role
 * guard and mocking of `@/lib/prisma`.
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
    kundli: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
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

import { GET, POST } from "./route";

const mockedAuth = auth as unknown as jest.Mock;
const mockedGetBackendToken = getBackendToken as jest.Mock;
const mockedFindUnique = prisma.kundli.findUnique as jest.Mock;

function fakeSession(userId: string, role: "USER" | "ADMIN") {
  return {
    user: { id: userId, role },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as never;
}

const MATCHED_RULE = {
  id: "rule-1",
  name: "Test rule",
  category_id: "cat-1",
  sentiment: "positive",
  strength: 7,
  is_admin_rule: false,
  user_id: "user-1",
  condition_tree: { type: "LEAF", conditionType: "planet_in_house", params: {} },
};

function makeRequest(body: unknown) {
  return new Request("http://localhost/api/admin/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }) as never;
}

beforeEach(() => {
  jest.clearAllMocks();
    (getAdminUiSessionCookie as jest.Mock).mockResolvedValue("admin-ui-token");
    (isAdminUiSessionValid as jest.Mock).mockResolvedValue(true);
  mockedAuth.mockResolvedValue(fakeSession("admin-1", "ADMIN"));
  mockedGetBackendToken.mockResolvedValue("minted-backend-token");
});

describe("GET /api/admin/verify", () => {
  it("returns 401 when there is no session", async () => {
    mockedAuth.mockResolvedValue(null);

    const response = await GET();

    expect(response.status).toBe(401);
    expect(mockedGetBackendToken).not.toHaveBeenCalled();
  });

  it("returns 403 for a non-admin session", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1", "USER"));

    const response = await GET();

    expect(response.status).toBe(403);
  });

  it("lists every kundli with owner email via Prisma", async () => {
    const mockedFindMany = prisma.kundli.findMany as jest.Mock;
    mockedFindMany.mockResolvedValue([
      {
        id: "k-1",
        name: "Primary",
        placeOfBirth: "Pune",
        user: { email: "owner@example.com" },
      },
    ]);

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual([
      {
        id: "k-1",
        name: "Primary",
        place_of_birth: "Pune",
        user_email: "owner@example.com",
      },
    ]);
  });
});

describe("POST /api/admin/verify", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    mockedFetch = jest.fn();
    global.fetch = mockedFetch as unknown as typeof fetch;
  });

  it("returns 403 and never calls FastAPI for a non-admin session", async () => {
    mockedAuth.mockResolvedValue(fakeSession("user-1", "USER"));

    const response = await POST(makeRequest({ kundli_id: "k-1", rule_id: "rule-1" }));

    expect(response.status).toBe(403);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("returns 400 when kundli_id is missing", async () => {
    const response = await POST(makeRequest({ rule_id: "rule-1" }));

    expect(response.status).toBe(400);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("returns 400 when rule_id is missing", async () => {
    const response = await POST(makeRequest({ kundli_id: "k-1" }));

    expect(response.status).toBe(400);
  });

  it("returns 404 for a nonexistent kundli before calling FastAPI", async () => {
    mockedFindUnique.mockResolvedValue(null);

    const response = await POST(makeRequest({ kundli_id: "k-missing", rule_id: "rule-1" }));

    expect(response.status).toBe(404);
    expect(mockedFetch).not.toHaveBeenCalled();
  });

  it("returns matched=true with the rule when it appears in the evaluation output", async () => {
    mockedFindUnique.mockResolvedValue({ id: "k-1" });
    mockedFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        Love: [{ ...MATCHED_RULE }, { id: "rule-2", name: "Other" }],
        Career: [{ id: "rule-3", name: "Third" }],
      }),
    });

    const response = await POST(makeRequest({ kundli_id: "k-1", rule_id: "rule-1" }));
    const body = await response.json();

    expect(mockedGetBackendToken).toHaveBeenCalledWith(
      null,
      expect.objectContaining({
        id: "admin-1", role: "ADMIN", kind: "LEGACY_GOOGLE", credentialsVersion: null,
      }),
    );
    expect(mockedFetch).toHaveBeenCalledWith(
      expect.stringContaining("/evaluate"),
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ Authorization: "Bearer minted-backend-token" }),
        body: JSON.stringify({ kundli_id: "k-1" }),
      }),
    );
    expect(response.status).toBe(200);
    expect(body).toEqual({
      kundli_id: "k-1",
      matched: true,
      category: "Love",
      rule: MATCHED_RULE,
    });
  });

  it("returns matched=false when the rule does not appear in any category", async () => {
    mockedFindUnique.mockResolvedValue({ id: "k-1" });
    mockedFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ Love: [{ id: "rule-2", name: "Other" }] }),
    });

    const response = await POST(makeRequest({ kundli_id: "k-1", rule_id: "rule-1" }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ kundli_id: "k-1", matched: false });
  });

  it("returns 502 when FastAPI is unreachable", async () => {
    mockedFindUnique.mockResolvedValue({ id: "k-1" });
    mockedFetch.mockRejectedValue(new Error("network error"));

    const response = await POST(makeRequest({ kundli_id: "k-1", rule_id: "rule-1" }));

    expect(response.status).toBe(502);
  });

  it("passes through non-OK upstream status codes", async () => {
    mockedFindUnique.mockResolvedValue({ id: "k-1" });
    mockedFetch.mockResolvedValue({
      ok: false,
      status: 422,
      json: async () => ({ detail: "invalid house_system" }),
    });

    const response = await POST(makeRequest({ kundli_id: "k-1", rule_id: "rule-1" }));

    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ detail: "invalid house_system" });
  });
});
