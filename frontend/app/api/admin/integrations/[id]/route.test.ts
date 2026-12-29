import { NextRequest } from "next/server";

import { auth } from "@/auth";
import {
  getAdminUiSessionCookie,
  isAdminUiSessionValid,
} from "@/lib/admin-auth";
import { getBackendToken } from "@/lib/backend-token";
import { deleteIntegrationAccount } from "@/lib/integration-accounts";

jest.mock("@/auth", () => ({ auth: jest.fn() }));
jest.mock("@/lib/admin-auth", () => ({
  getAdminUiSessionCookie: jest.fn(),
  isAdminUiSessionValid: jest.fn(),
}));
jest.mock("@/lib/backend-token", () => ({ getBackendToken: jest.fn() }));
jest.mock("@/lib/prisma", () => ({ prisma: {} }));
jest.mock("@/lib/integration-accounts", () => ({
  provisionIntegration: jest.fn(),
  resetIntegrationPassword: jest.fn(),
  setIntegrationDisabled: jest.fn(),
  revokeIntegrationGrant: jest.fn(),
  deleteIntegrationAccount: jest.fn(),
}));

import { DELETE } from "./route";

declare global {
  // eslint-disable-next-line no-var
  var Response: typeof globalThis.Response;
}

const mockedAuth = auth as unknown as jest.Mock;
const mockedDelete = deleteIntegrationAccount as jest.Mock;
const context = { params: Promise.resolve({ id: "integration-1" }) };

function fakeSession(role: "USER" | "ADMIN") {
  return {
    user: { id: "admin-1", role },
    expires: new Date(Date.now() + 60_000).toISOString(),
  } as never;
}

function deleteRequest() {
  return new NextRequest(
    "http://localhost/api/admin/integrations/integration-1",
    { method: "DELETE" },
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockedAuth.mockResolvedValue(fakeSession("ADMIN"));
  (getAdminUiSessionCookie as jest.Mock).mockResolvedValue("admin-ui-token");
  (isAdminUiSessionValid as jest.Mock).mockResolvedValue(true);
  (getBackendToken as jest.Mock).mockResolvedValue("backend-token");
});

describe("/api/admin/integrations/[id]", () => {
  it("denies unauthenticated deletion before the lifecycle call", async () => {
    mockedAuth.mockResolvedValue(null);

    const response = await DELETE(deleteRequest(), context);

    expect(response.status).toBe(401);
    expect(mockedDelete).not.toHaveBeenCalled();
  });

  it("denies non-admin deletion before the lifecycle call", async () => {
    mockedAuth.mockResolvedValue(fakeSession("USER"));

    const response = await DELETE(deleteRequest(), context);

    expect(response.status).toBe(403);
    expect(mockedDelete).not.toHaveBeenCalled();
  });

  it("irreversibly deletes only the requested integration account", async () => {
    mockedDelete.mockResolvedValue(undefined);

    const response = await DELETE(deleteRequest(), context);

    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
    expect(mockedDelete).toHaveBeenCalledWith("admin-1", "integration-1");
  });

  it("returns 404 when the target is not an integration account", async () => {
    mockedDelete.mockRejectedValue(new Error("Integration account not found"));

    const response = await DELETE(deleteRequest(), context);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "not_found" });
  });

  it("returns a safe error when deletion fails unexpectedly", async () => {
    mockedDelete.mockRejectedValue(new Error("sensitive database details"));

    const response = await DELETE(deleteRequest(), context);

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "internal_error" });
  });
});
