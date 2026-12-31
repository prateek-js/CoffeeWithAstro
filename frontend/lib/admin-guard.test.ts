jest.mock("@/auth", () => ({ auth: jest.fn() }));
jest.mock("@/lib/admin-auth", () => ({
  getAdminUiSessionCookie: jest.fn(),
  isAdminUiSessionValid: jest.fn(),
}));
jest.mock("@/lib/backend-token", () => ({
  getBackendToken: jest.fn(),
  mintBackendTokenForOperator: jest.fn(),
}));
jest.mock("./operator-auth", () => ({ getOperatorPrincipal: jest.fn() }), { virtual: true });

import { auth } from "@/auth";
import { getAdminUiSessionCookie, isAdminUiSessionValid } from "@/lib/admin-auth";
import { getBackendToken, mintBackendTokenForOperator } from "@/lib/backend-token";
import { getOperatorPrincipal } from "./operator-auth";
import { OperatorManagementError } from "./operator-accounts";
import { requireAdminBackendToken } from "./admin-guard";

const mockedAuth = auth as unknown as jest.Mock;
const mockedGetCookie = getAdminUiSessionCookie as jest.Mock;
const mockedIsValid = isAdminUiSessionValid as jest.Mock;
const mockedGetBackendToken = getBackendToken as unknown as jest.Mock;
const mockedMintOperator = mintBackendTokenForOperator as unknown as jest.Mock;
const mockedPrincipal = getOperatorPrincipal as unknown as jest.Mock;

function fakeSession(role: "USER" | "ADMIN") {
  return {
    user: { id: "admin-1", role },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as never;
}

function mutationRequest(headers: Record<string, string> = {}): Request {
  return new Request("http://localhost:3000/api/admin/categories", { method: "POST", headers });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockedAuth.mockReset();
  mockedIsValid.mockReset();
  mockedGetBackendToken.mockReset();
  mockedMintOperator.mockReset();
  mockedPrincipal.mockImplementation(async () => {
    const session = await mockedAuth();
    const validCookie = await mockedIsValid();
    if (!session?.user?.id) return { status: "unauthenticated" };
    if (!validCookie) return { status: "unauthenticated" };
    if (session.user.role !== "ADMIN") return { status: "forbidden" };
    return {
      status: "authorized",
      principal: {
        id: session.user.id,
        role: "ADMIN",
        kind: "LEGACY_GOOGLE",
        credentialsVersion: null,
      },
    };
  });
});

describe("requireAdminBackendToken — legacy and managed identity", () => {
  it("401 for no session at all", async () => {
    mockedAuth.mockResolvedValue(null);
    const result = await requireAdminBackendToken();
    expect("error" in result && result.error.status).toBe(401);
  });

  it("403 for a non-ADMIN session even with a valid admin-UI session", async () => {
    mockedAuth.mockResolvedValue(fakeSession("USER"));
    mockedGetCookie.mockResolvedValue("admin-ui-token");
    mockedIsValid.mockResolvedValue(true);
    const result = await requireAdminBackendToken();
    expect("error" in result && result.error.status).toBe(403);
  });

  it("401 admin_ui_session_required when the admin-UI layer is missing", async () => {
    mockedAuth.mockResolvedValue(fakeSession("ADMIN"));
    mockedGetCookie.mockResolvedValue(null);
    mockedIsValid.mockResolvedValue(false);
    const result = await requireAdminBackendToken();
    expect("error" in result).toBe(true);
    if ("error" in result) {
      expect(result.error.status).toBe(401);
      const body = await result.error.json();
      expect(body.error).toBe("admin_ui_session_required");
    }
  });

  it("401 for a present but invalid or expired admin-UI cookie", async () => {
    mockedAuth.mockResolvedValue(fakeSession("ADMIN"));
    mockedGetCookie.mockResolvedValue("stale-or-forged-token");
    mockedIsValid.mockResolvedValue(false);
    const result = await requireAdminBackendToken();
    expect("error" in result && result.error.status).toBe(401);
  });

  it("mints a legacy backend token from the already-resolved principal", async () => {
    mockedAuth.mockResolvedValue(fakeSession("ADMIN"));
    mockedGetCookie.mockResolvedValue("admin-ui-token");
    mockedIsValid.mockResolvedValue(true);
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
    const result = await requireAdminBackendToken();
    expect(result).toEqual({ token: "minted-backend-token", actorUserId: "admin-1" });
    expect(mockedGetBackendToken).toHaveBeenCalledWith(
      null,
      expect.objectContaining({ id: "admin-1", kind: "LEGACY_GOOGLE", credentialsVersion: null }),
    );
  });

  it("mints a managed operator token without a Google fallback", async () => {
    const principal = {
      id: "operator-7", role: "ADMIN" as const,
      kind: "MANAGED_OPERATOR" as const, credentialsVersion: 4,
    };
    mockedPrincipal.mockResolvedValue({ status: "authorized", principal });
    mockedMintOperator.mockResolvedValue("managed-backend-token");
    const result = await requireAdminBackendToken();
    expect(result).toEqual({ token: "managed-backend-token", actorUserId: "operator-7" });
    expect(mockedMintOperator).toHaveBeenCalledWith(principal);
    expect(mockedGetBackendToken).not.toHaveBeenCalled();
    expect(mockedAuth).not.toHaveBeenCalled();
  });

  it("carries the verified environment root ID without consulting Google", async () => {
    const principal = {
      id: "environment-root-1", role: "ADMIN" as const,
      kind: "ENVIRONMENT_ADMIN" as const, credentialsVersion: 1,
    };
    mockedPrincipal.mockResolvedValue({ status: "authorized", principal });
    mockedMintOperator.mockResolvedValue("environment-backend-token");

    const result = await requireAdminBackendToken();

    expect(result).toEqual({
      token: "environment-backend-token",
      actorUserId: "environment-root-1",
    });
    expect(mockedMintOperator).toHaveBeenCalledWith(principal);
    expect(mockedGetBackendToken).not.toHaveBeenCalled();
    expect(mockedAuth).not.toHaveBeenCalled();
  });

  it("fails closed when the operator provider is unavailable", async () => {
    mockedPrincipal.mockRejectedValue(new OperatorManagementError("operator_unavailable", 503));
    const result = await requireAdminBackendToken();
    expect("error" in result).toBe(true);
    if ("error" in result) {
      expect(result.error.status).toBe(503);
      expect((await result.error.json()).error).toBe("operator_unavailable");
    }
  });
});

describe("requireAdminBackendToken — CSRF origin layer", () => {
  beforeEach(() => {
    mockedAuth.mockResolvedValue(fakeSession("ADMIN"));
    mockedGetCookie.mockResolvedValue("admin-ui-token");
    mockedIsValid.mockResolvedValue(true);
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
  });

  it("403 cross_origin_rejected before any session work", async () => {
    const result = await requireAdminBackendToken(
      mutationRequest({ Origin: "https://evil.example" }),
    );
    expect("error" in result).toBe(true);
    if ("error" in result) {
      expect(result.error.status).toBe(403);
      const body = await result.error.json();
      expect(body.error).toBe("cross_origin_rejected");
    }
    expect(mockedAuth).not.toHaveBeenCalled();
  });

  it("allows a same-origin mutation", async () => {
    const result = await requireAdminBackendToken(
      mutationRequest({ Origin: "http://localhost:3000" }),
    );
    expect(result).toEqual({ token: "minted-backend-token", actorUserId: "admin-1" });
  });

  it("allows a mutation with no Origin header", async () => {
    const result = await requireAdminBackendToken(mutationRequest());
    expect(result).toEqual({ token: "minted-backend-token", actorUserId: "admin-1" });
  });

  it("skips the origin check for request-less GET calls", async () => {
    const result = await requireAdminBackendToken();
    expect(result).toEqual({ token: "minted-backend-token", actorUserId: "admin-1" });
  });
});
