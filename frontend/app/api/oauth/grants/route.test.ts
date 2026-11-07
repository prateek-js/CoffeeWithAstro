/**
 * Route-level tests for GET/DELETE /api/oauth/grants — the Connected apps
 * page's list + revoke API (TASK-053, Phase 2).
 *
 * `@/auth` and `@/lib/prisma` are mocked. Coverage: list returns only the
 * session user's non-revoked grants; revoke requires same-origin; ownership
 * is enforced in the WHERE clause (another user's grant id updates zero
 * rows → 404, no state change); revocation also revokes the grant's live
 * refresh tokens; and an already-revoked grant 404s on re-revoke.
 */
import { NextRequest } from "next/server";

jest.mock("@/auth", () => ({
  auth: jest.fn(),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    agentGrant: {
      findMany: jest.fn(),
      updateMany: jest.fn(),
    },
    oauthRefreshToken: {
      updateMany: jest.fn(),
    },
  },
}));

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

import { DELETE, GET } from "./route";

const mockedAuth = auth as unknown as jest.Mock;
const mockedFindMany = prisma.agentGrant.findMany as jest.Mock;
const mockedRevoke = prisma.agentGrant.updateMany as jest.Mock;
const mockedRevokeRefresh = prisma.oauthRefreshToken.updateMany as jest.Mock;

function deleteGrant(id: string, headers: Record<string, string> = {}) {
  return DELETE(
    new NextRequest(`http://localhost/api/oauth/grants?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { Origin: "http://localhost", ...headers },
    }),
  );
}

describe("GET /api/oauth/grants", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedAuth.mockResolvedValue({ user: { id: "user-1" } });
  });

  it("returns only this user's non-revoked grants with the client name", async () => {
    mockedFindMany.mockResolvedValue([
      {
        id: "grant-1",
        clientId: "client-1",
        scopes: "charts:read chat",
        dailyCreditCap: null,
        createdAt: new Date("2026-11-01T00:00:00Z"),
        oauthClient: { name: "Claude Desktop" },
      },
    ]);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(mockedFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: "user-1", revokedAt: null },
      }),
    );
    const body = await response.json();
    expect(body.grants).toEqual([
      {
        id: "grant-1",
        clientName: "Claude Desktop",
        scopes: ["charts:read", "chat"],
        dailyCreditCap: null,
        connectedAt: "2026-11-01T00:00:00.000Z",
      },
    ]);
  });

  it("requires a session", async () => {
    mockedAuth.mockResolvedValue(null);
    const response = await GET();
    expect(response.status).toBe(401);
    expect(mockedFindMany).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/oauth/grants", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedAuth.mockResolvedValue({ user: { id: "user-1" } });
    mockedRevoke.mockResolvedValue({ count: 1 });
    mockedRevokeRefresh.mockResolvedValue({ count: 2 });
  });

  it("revokes the user's own grant and its refresh tokens", async () => {
    const response = await deleteGrant("grant-1");

    expect(response.status).toBe(200);
    expect(mockedRevoke).toHaveBeenCalledWith({
      where: { id: "grant-1", userId: "user-1", revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(mockedRevokeRefresh).toHaveBeenCalledWith({
      where: { grantId: "grant-1", revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    const body = await response.json();
    expect(body.revoked).toBe(true);
  });

  it("a user cannot revoke another user's grant (ownership in the WHERE clause, 404)", async () => {
    // The update matches zero rows because userId doesn't match the owner.
    mockedRevoke.mockResolvedValue({ count: 0 });

    const response = await deleteGrant("someone-elses-grant");

    expect(response.status).toBe(404);
    // No refresh tokens touched — the revoke never happened.
    expect(mockedRevokeRefresh).not.toHaveBeenCalled();
    const body = await response.json();
    expect(body.error).toBe("not_found");
  });

  it("an already-revoked grant 404s on re-revoke", async () => {
    mockedRevoke.mockResolvedValue({ count: 0 });
    const response = await deleteGrant("grant-1");
    expect(response.status).toBe(404);
  });

  it("requires same-origin (cross-site DELETE rejected before any DB work)", async () => {
    const response = await deleteGrant("grant-1", { Origin: "https://evil.example" });
    expect(response.status).toBe(403);
    expect(mockedRevoke).not.toHaveBeenCalled();
  });

  it("requires a session", async () => {
    mockedAuth.mockResolvedValue(null);
    const response = await deleteGrant("grant-1");
    expect(response.status).toBe(401);
    expect(mockedRevoke).not.toHaveBeenCalled();
  });

  it("400s when the id parameter is missing", async () => {
    const response = new NextRequest("http://localhost/api/oauth/grants", {
      method: "DELETE",
      headers: { Origin: "http://localhost" },
    });
    const result = await DELETE(response);
    expect(result.status).toBe(400);
    expect(mockedRevoke).not.toHaveBeenCalled();
  });
});
