import type { NextRequest } from "next/server";

import {
  getAdminUiSessionCookie,
  isAdminUiSessionValid,
} from "@/lib/admin-auth";

jest.mock("@vercel/functions", () => ({ metric: jest.fn() }));
jest.mock("@/auth", () => ({ auth: jest.fn() }));
jest.mock("@/lib/admin-auth", () => ({
  getAdminUiSessionCookie: jest.fn(),
  isAdminUiSessionValid: jest.fn(),
}));
jest.mock("@/lib/backend-token", () => ({ getBackendToken: jest.fn() }));
jest.mock("@/lib/admin-guard", () => {
  const original = jest.requireActual<typeof import("@/lib/admin-guard")>("@/lib/admin-guard");
  return { ...original, requireAdminBackendToken: jest.fn(original.requireAdminBackendToken) };
});
jest.mock("@/lib/prisma", () => ({
  prisma: { user: { findMany: jest.fn() } },
}));
jest.mock("@/lib/integration-accounts", () => ({
  provisionIntegration: jest.fn(),
  resetIntegrationPassword: jest.fn(),
  setIntegrationDisabled: jest.fn(),
  revokeIntegrationGrant: jest.fn(),
  deleteIntegrationAccount: jest.fn(),
}));

import { NextRequest as RequestConstructor } from "next/server";

import { metric } from "@vercel/functions";
import { auth } from "@/auth";
import { getBackendToken } from "@/lib/backend-token";
import { requireAdminBackendToken } from "@/lib/admin-guard";
import { provisionIntegration } from "@/lib/integration-accounts";
import { prisma } from "@/lib/prisma";

import { GET, POST } from "./route";

declare global {
  // Jest's Node environment needs the Next.js response globals in route modules.
  // eslint-disable-next-line no-var
  var Response: typeof globalThis.Response;
}

const mockedAuth = auth as unknown as jest.Mock;
const mockedFindMany = prisma.user.findMany as jest.Mock;
const mockedProvision = provisionIntegration as jest.Mock;

function fakeSession(role: "USER" | "ADMIN") {
  return {
    user: { id: "admin-1", role },
    expires: new Date(Date.now() + 60_000).toISOString(),
  } as never;
}

function postRequest(body: unknown): NextRequest {
  return new RequestConstructor("http://localhost/api/admin/integrations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const databaseRow = {
  id: "integration-1",
  integrationLogin: "partner_one",
  disabledAt: null,
  createdAt: new Date("2026-12-29T10:00:00.000Z"),
  passwordHash: "must-never-leak",
  email: "secret@example.invalid",
  subscription: { tier: "PREMIUM", tokenBalance: 999 },
  agentGrants: [
    {
      id: "grant-1",
      clientId: "client-1",
      scopes: "agent charts:read",
      revokedAt: null,
      createdAt: new Date("2026-12-29T10:01:00.000Z"),
      accessToken: "must-never-leak",
    },
  ],
};
const secondDatabaseRow = {
  ...databaseRow,
  id: "integration-2",
  integrationLogin: "partner_two",
};

beforeEach(() => {
  jest.clearAllMocks();
  mockedAuth.mockResolvedValue(fakeSession("ADMIN"));
  (getAdminUiSessionCookie as jest.Mock).mockResolvedValue("admin-ui-token");
  (isAdminUiSessionValid as jest.Mock).mockResolvedValue(true);
  (getBackendToken as jest.Mock).mockResolvedValue("backend-token");
  mockedFindMany.mockResolvedValue([databaseRow]);
});

describe("/api/admin/integrations", () => {
  it("denies unauthenticated reads before querying integration accounts", async () => {
    mockedAuth.mockResolvedValue(null);

    const response = await GET();

    expect(response.status).toBe(401);
    expect(mockedFindMany).not.toHaveBeenCalled();
    expect(mockedProvision).not.toHaveBeenCalled();
  });

  it("denies non-admin reads before querying integration accounts", async () => {
    mockedAuth.mockResolvedValue(fakeSession("USER"));

    const response = await GET();

    expect(response.status).toBe(403);
    expect(mockedFindMany).not.toHaveBeenCalled();
  });

  it("returns only the safe integration and grant fields", async () => {
    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      integrations: [
        {
          id: "integration-1",
          login: "partner_one",
          status: "ENABLED",
          tier: "PREMIUM",
          createdAt: "2026-12-29T10:00:00.000Z",
          grants: [
            {
              id: "grant-1",
              clientId: "client-1",
              scopes: ["agent", "charts:read"],
              createdAt: "2026-12-29T10:01:00.000Z",
              revokedAt: null,
            },
          ],
        },
      ],
    });
    expect(mockedFindMany).toHaveBeenCalledWith({
      where: { accountKind: "INTEGRATION" },
      select: {
        id: true,
        integrationLogin: true,
        disabledAt: true,
        createdAt: true,
        subscription: { select: { tier: true } },
        agentGrants: {
          select: {
            id: true,
            clientId: true,
            scopes: true,
            createdAt: true,
            revokedAt: true,
          },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  });

  it("denies non-admin provisioning before the lifecycle call", async () => {
    mockedAuth.mockResolvedValue(fakeSession("USER"));

    const response = await POST(
      postRequest({ login: "partner_two", displayName: "Partner Two" }),
    );

    expect(response.status).toBe(403);
    expect(mockedProvision).not.toHaveBeenCalled();
  });

  it("provisions with the guarded admin actor and returns the one-time password", async () => {
    mockedProvision.mockResolvedValue({
      id: "integration-2",
      login: "partner_two",
      temporaryPassword: "one-time-secret",
      tier: "PREMIUM",
    });

    const response = await POST(
      postRequest({ login: "partner_two", displayName: "Partner Two" }),
    );

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      id: "integration-2",
      login: "partner_two",
      temporaryPassword: "one-time-secret",
      tier: "PREMIUM",
    });
    expect(mockedProvision).toHaveBeenCalledWith("admin-1", {
      login: "partner_two",
      displayName: "Partner Two",
    });
  });

  it.each([
    { kind: "ENVIRONMENT_ADMIN", actorUserId: "environment-root-1" },
    { kind: "MANAGED_OPERATOR", actorUserId: "managed-operator-1" },
  ])("provision audits the verified $kind actor without a Google session", async ({ actorUserId }) => {
    (requireAdminBackendToken as unknown as jest.Mock).mockResolvedValueOnce({
      token: "synthetic-backend-token", actorUserId,
    });
    mockedAuth.mockResolvedValue(null);
    mockedProvision.mockResolvedValue({
      id: "integration-2", login: "partner_two",
      temporaryPassword: "test-only-credential", tier: "PREMIUM",
    });

    const response = await POST(postRequest({ login: "partner_two", displayName: "Partner Two" }));

    expect(response.status).toBe(201);
    expect(mockedProvision).toHaveBeenCalledWith(actorUserId, {
      login: "partner_two", displayName: "Partner Two",
    });
    expect(mockedAuth).not.toHaveBeenCalled();
    expect(metric).toHaveBeenCalledWith("admin.integration.management", 1, {
      action: "provision", outcome: "success",
    });
    expect(JSON.stringify((metric as unknown as jest.Mock).mock.calls)).not.toContain(actorUserId);
  });

  it("returns a safe conflict when the login already exists", async () => {
    mockedProvision.mockRejectedValue(new Error("Integration login is already in use"));

    const response = await POST(
      postRequest({ login: "partner_one", displayName: "Duplicate" }),
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "login_taken" });
  });

  it.each([
    { login: "partner_two" },
    { displayName: "Partner Two" },
    { login: 42, displayName: "Partner Two" },
    { login: "partner_two", displayName: true },
    { login: "partner_two", displayName: "Partner Two", role: "ADMIN" },
    null,
    [],
  ])("rejects an invalid provisioning body without a lifecycle call: %p", async (body) => {
    const response = await POST(postRequest(body));

    expect(response.status).toBe(422);
    expect(mockedProvision).not.toHaveBeenCalled();
  });

  it("returns 400 for malformed JSON", async () => {
    const response = await POST(postRequest("not-json"));

    expect(response.status).toBe(400);
    expect(mockedProvision).not.toHaveBeenCalled();
  });

  it("returns 413 before parsing an oversized body", async () => {
    const response = await POST(
      new RequestConstructor("http://localhost/api/admin/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: "x".repeat(16_385) }),
      }),
    );

    expect(response.status).toBe(413);
    expect(mockedProvision).not.toHaveBeenCalled();
  });

  it("never exposes a provisioned password or hashes on repeated reads", async () => {
    mockedProvision.mockResolvedValue({
      id: "integration-2",
      login: "partner_two",
      temporaryPassword: "previous-one-time-secret",
      tier: "PREMIUM",
    });
    const provisionResponse = await POST(
      postRequest({ login: "partner_two", displayName: "Partner Two" }),
    );
    expect(await provisionResponse.json()).toMatchObject({
      temporaryPassword: "previous-one-time-secret",
    });
    mockedFindMany.mockResolvedValue([secondDatabaseRow]);

    const firstRead = JSON.stringify(await (await GET()).json());
    const secondRead = JSON.stringify(await (await GET()).json());

    for (const serialized of [firstRead, secondRead]) {
      expect(serialized).not.toContain("previous-one-time-secret");
      expect(serialized).not.toContain("must-never-leak");
      expect(serialized).not.toContain("passwordHash");
      expect(serialized).not.toContain("accessToken");
      expect(serialized).not.toContain("tokenBalance");
    }
  });
});
