/**
 * Unit tests for the Task 44 admin-UI layer in `lib/admin-guard.ts`:
 * `requireAdminBackendToken` must require BOTH the ADMIN-role Google
 * session (existing behavior, regression-tested) AND a valid admin-UI
 * password session (new). An ADMIN-role session WITHOUT the password
 * session gets 401 `admin_ui_session_required`.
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

import { auth } from "@/auth";
import {
  getAdminUiSessionCookie,
  isAdminUiSessionValid,
} from "@/lib/admin-auth";
import { getBackendToken } from "@/lib/backend-token";

import { requireAdminBackendToken } from "./admin-guard";

const mockedAuth = auth as unknown as jest.Mock;
const mockedGetCookie = getAdminUiSessionCookie as jest.Mock;
const mockedIsValid = isAdminUiSessionValid as jest.Mock;
const mockedGetBackendToken = getBackendToken as jest.Mock;

function fakeSession(role: "USER" | "ADMIN") {
  return {
    user: { id: "admin-1", role },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as never;
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("requireAdminBackendToken — Task 44 admin-UI layer", () => {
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

  it("401 admin_ui_session_required for an ADMIN session WITHOUT a valid admin-UI session", async () => {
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

  it("401 for a present but invalid/expired admin-UI cookie", async () => {
    mockedAuth.mockResolvedValue(fakeSession("ADMIN"));
    mockedGetCookie.mockResolvedValue("stale-or-forged-token");
    mockedIsValid.mockResolvedValue(false);
    const result = await requireAdminBackendToken();
    expect("error" in result && result.error.status).toBe(401);
  });

  it("mints the backend token when BOTH layers pass", async () => {
    mockedAuth.mockResolvedValue(fakeSession("ADMIN"));
    mockedGetCookie.mockResolvedValue("admin-ui-token");
    mockedIsValid.mockResolvedValue(true);
    mockedGetBackendToken.mockResolvedValue("minted-backend-token");
    const result = await requireAdminBackendToken();
    expect(result).toEqual({ token: "minted-backend-token" });
  });
});
