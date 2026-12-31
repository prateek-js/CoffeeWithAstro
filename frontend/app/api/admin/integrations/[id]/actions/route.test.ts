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
jest.mock("@/lib/prisma", () => ({ prisma: {} }));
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
import {
  resetIntegrationPassword,
  revokeIntegrationGrant,
  setIntegrationDisabled,
} from "@/lib/integration-accounts";

import { POST } from "./route";

declare global {
  // eslint-disable-next-line no-var
  var Response: typeof globalThis.Response;
}

const mockedAuth = auth as unknown as jest.Mock;
const mockedReset = resetIntegrationPassword as jest.Mock;
const mockedSetDisabled = setIntegrationDisabled as jest.Mock;
const mockedRevoke = revokeIntegrationGrant as jest.Mock;
const context = { params: Promise.resolve({ id: "integration-1" }) };

function fakeSession(role: "USER" | "ADMIN") {
  return {
    user: { id: "admin-1", role },
    expires: new Date(Date.now() + 60_000).toISOString(),
  } as never;
}

function postRequest(body: unknown): NextRequest {
  return new RequestConstructor(
    "http://localhost/api/admin/integrations/integration-1/actions",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    },
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockedAuth.mockResolvedValue(fakeSession("ADMIN"));
  (getAdminUiSessionCookie as jest.Mock).mockResolvedValue("admin-ui-token");
  (isAdminUiSessionValid as jest.Mock).mockResolvedValue(true);
  (getBackendToken as jest.Mock).mockResolvedValue("backend-token");
});

describe("/api/admin/integrations/[id]/actions", () => {
  it("denies unauthenticated actions before any lifecycle call", async () => {
    mockedAuth.mockResolvedValue(null);

    const response = await POST(postRequest({ action: "reset_password" }), context);

    expect(response.status).toBe(401);
    expect(mockedReset).not.toHaveBeenCalled();
    expect(mockedSetDisabled).not.toHaveBeenCalled();
    expect(mockedRevoke).not.toHaveBeenCalled();
  });

  it("denies non-admin actions before any lifecycle call", async () => {
    mockedAuth.mockResolvedValue(fakeSession("USER"));

    const response = await POST(postRequest({ action: "reset_password" }), context);

    expect(response.status).toBe(403);
    expect(mockedReset).not.toHaveBeenCalled();
  });

  it("resets the target password and discloses the new password once", async () => {
    mockedReset.mockResolvedValue({ temporaryPassword: "new-one-time-secret" });

    const response = await POST(postRequest({ action: "reset_password" }), context);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      temporaryPassword: "new-one-time-secret",
    });
    expect(mockedReset).toHaveBeenCalledWith("admin-1", "integration-1");
  });

  it("audits a standalone environment-root password reset without Google", async () => {
    (requireAdminBackendToken as unknown as jest.Mock).mockResolvedValueOnce({
      token: "synthetic-backend-token", actorUserId: "environment-root-1",
    });
    mockedAuth.mockResolvedValue(null);
    mockedReset.mockResolvedValue({ temporaryPassword: "test-only-credential" });

    const response = await POST(postRequest({ action: "reset_password" }), context);

    expect(response.status).toBe(200);
    expect(mockedReset).toHaveBeenCalledWith("environment-root-1", "integration-1");
    expect(mockedAuth).not.toHaveBeenCalled();
    expect(metric).toHaveBeenCalledWith("admin.integration.management", 1, {
      action: "reset_password", outcome: "success",
    });
    expect(JSON.stringify((metric as unknown as jest.Mock).mock.calls)).not.toContain("environment-root-1");
  });

  it.each([true, false])("sets disabled to %s through the lifecycle service", async (disabled) => {
    mockedSetDisabled.mockResolvedValue(undefined);

    const response = await POST(
      postRequest({ action: "set_disabled", disabled }),
      context,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
    expect(mockedSetDisabled).toHaveBeenCalledWith(
      "admin-1",
      "integration-1",
      disabled,
    );
    expect(metric).toHaveBeenCalledWith("admin.integration.management", 1, {
      action: disabled ? "disable" : "enable", outcome: "success",
    });
  });

  it("revokes the named grant only within the target ownership chain", async () => {
    mockedRevoke.mockResolvedValue(undefined);

    const response = await POST(
      postRequest({ action: "revoke_grant", grantId: "grant-1" }),
      context,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
    expect(mockedRevoke).toHaveBeenCalledWith(
      "admin-1",
      "integration-1",
      "grant-1",
    );
    expect(metric).toHaveBeenCalledWith("admin.integration.management", 1, {
      action: "revoke_grant", outcome: "success",
    });
  });

  it("returns 404 when revocation does not match the integration and grant pair", async () => {
    mockedRevoke.mockRejectedValue(new Error("Integration grant not found"));

    const response = await POST(
      postRequest({ action: "revoke_grant", grantId: "another-users-grant" }),
      context,
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "not_found" });
  });

  it.each([
    {},
    { action: "unknown" },
    { action: "reset_password", grantId: "grant-1" },
    { action: "set_disabled" },
    { action: "set_disabled", disabled: "true" },
    { action: "set_disabled", disabled: true, grantId: "grant-1" },
    { action: "revoke_grant" },
    { action: "revoke_grant", grantId: "" },
    { action: "revoke_grant", grantId: 42 },
    { action: "revoke_grant", grantId: "grant-1", disabled: true },
    null,
    [],
  ])("rejects an invalid action body without a lifecycle call: %p", async (body) => {
    const response = await POST(postRequest(body), context);

    expect(response.status).toBe(422);
    expect(mockedReset).not.toHaveBeenCalled();
    expect(mockedSetDisabled).not.toHaveBeenCalled();
    expect(mockedRevoke).not.toHaveBeenCalled();
  });

  it("returns 400 for malformed JSON", async () => {
    const response = await POST(postRequest("not-json"), context);

    expect(response.status).toBe(400);
    expect(mockedReset).not.toHaveBeenCalled();
  });

  it("returns 413 before parsing an oversized action body", async () => {
    const response = await POST(
      new RequestConstructor(
        "http://localhost/api/admin/integrations/integration-1/actions",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ grantId: "x".repeat(16_385) }),
        },
      ),
      context,
    );

    expect(response.status).toBe(413);
    expect(mockedReset).not.toHaveBeenCalled();
  });
});
