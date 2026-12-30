import { SignJWT } from "jose";
import type { PrismaClient } from "@/app/generated/prisma/client";
import { auth } from "@/auth";
import { compare } from "bcryptjs";

import {
  getOperatorPrincipal,
  verifyOperatorCredentials,
} from "./operator-auth";
import {
  createAdminUiSessionToken,
  decodeAdminUiSessionToken,
  isAdminUiSessionValid,
} from "./admin-ui-session";
import { clearCredentialLoginThrottle, isCredentialLoginThrottled, recordCredentialLoginFailure } from "./credential-login-throttle";
import { DUMMY_PASSWORD_HASH } from "./integration-accounts";

jest.mock("@/auth", () => ({ auth: jest.fn() }));
jest.mock("bcryptjs", () => {
  const actual = jest.requireActual<typeof import("bcryptjs")>("bcryptjs");
  return { ...actual, compare: jest.fn() };
});
jest.mock("@/lib/prisma", () => ({
  getRequiredPrismaClient: jest.fn(),
  prisma: { user: { findUnique: jest.fn(), findFirst: jest.fn() } },
}));
jest.mock("@vercel/functions", () => ({ metric: jest.fn() }));
jest.mock("./credential-login-throttle", () => ({
  ...jest.requireActual<typeof import("./credential-login-throttle")>("./credential-login-throttle"),
  isCredentialLoginThrottled: jest.fn(),
  recordCredentialLoginFailure: jest.fn(async () => undefined),
  clearCredentialLoginThrottle: jest.fn(async () => undefined),
}));

const SECRET = "task82-admin-session-signing-secret";
const mockedAuth = auth as unknown as jest.Mock;
const mockedCompare = compare as unknown as jest.Mock;

function managed(version = 0) {
  return { id: "operator-1", role: "ADMIN" as const, kind: "MANAGED_OPERATOR" as const, credentialsVersion: version };
}

type OperatorFixture = {
  id: string;
  role: string;
  accountKind: string;
  operatorLogin: string;
  operatorPasswordHash: string;
  operatorCredentialsVersion: number;
  operatorDisabledAt: Date | null;
  disabledAt: Date | null;
};

function current(version = 0): OperatorFixture {
  return {
    id: "operator-1", role: "ADMIN", accountKind: "ADMIN_OPERATOR",
    operatorLogin: "ops.one", operatorPasswordHash: "stored-hash",
    operatorCredentialsVersion: version, operatorDisabledAt: null, disabledAt: null,
  };
}

function db(user: unknown = current()) {
  return {
    user: { findFirst: jest.fn().mockResolvedValue(user), findUnique: jest.fn().mockResolvedValue(user) },
    $queryRaw: jest.fn().mockResolvedValue([]),
    $executeRaw: jest.fn().mockResolvedValue(0),
  } as unknown as PrismaClient;
}

beforeEach(() => {
  jest.clearAllMocks();
  process.env.ADMIN_UI_SESSION_SECRET = SECRET;
  delete process.env.ADMIN_UI_USERNAME;
  mockedAuth.mockResolvedValue(null);
  mockedCompare.mockResolvedValue(false);
  jest.mocked(isCredentialLoginThrottled).mockResolvedValue(false);
  jest.mocked(recordCredentialLoginFailure).mockResolvedValue(undefined);
});

afterAll(() => {
  delete process.env.ADMIN_UI_SESSION_SECRET;
  delete process.env.ADMIN_UI_USERNAME;
});

test("managed cookies are signed with the actor and verified from live DB state without Google", async () => {
  const token = await createAdminUiSessionToken(managed(3));
  const decoded = await decodeAdminUiSessionToken(token);
  expect(decoded).toEqual({
    scope: "admin-ui", kind: "MANAGED_OPERATOR", userId: "operator-1",
    operatorKind: "ADMIN_OPERATOR", operatorCredentialsVersion: 3,
  });
  const principal = await getOperatorPrincipal({ cookieToken: token, db: db(current(3)) });
  expect(principal).toEqual({ status: "authorized", principal: managed(3) });
  expect(mockedAuth).not.toHaveBeenCalled();
});

test("legacy scope-only cookies still require an ADMIN Google session", async () => {
  const token = await createAdminUiSessionToken();
  expect(await isAdminUiSessionValid(token)).toBe(true);
  mockedAuth.mockResolvedValue({ user: { id: "legacy-user", role: "ADMIN" } });
  const access = await getOperatorPrincipal({ cookieToken: token, db: db() });
  expect(access).toEqual({
    status: "authorized",
    principal: { id: "legacy-user", role: "ADMIN", kind: "LEGACY_GOOGLE", credentialsVersion: null },
  });
  mockedAuth.mockResolvedValue({ user: { id: "user", role: "USER" } });
  expect((await getOperatorPrincipal({ cookieToken: token, db: db() })).status).toBe("forbidden");
  mockedAuth.mockResolvedValue({ user: { id: "admin-user", role: "ADMIN" } });
  expect((await getOperatorPrincipal({ cookieToken: null, db: db() })).status).toBe("unauthenticated");
});

test("invalid managed markers and expired cookies never fall back to Google", async () => {
  const now = Math.floor(Date.now() / 1000);
  const forged = await new SignJWT({
    scope: "admin-ui", userId: "operator-1", operatorKind: "PERSONAL",
    operatorCredentialsVersion: 0,
  }).setProtectedHeader({ alg: "HS256" }).setIssuedAt(now).setExpirationTime(now + 1800)
    .sign(new TextEncoder().encode(SECRET));
  expect(await getOperatorPrincipal({ cookieToken: forged, db: db() })).toEqual({ status: "unauthenticated" });
  const expired = await new SignJWT({
    scope: "admin-ui", userId: "operator-1", operatorKind: "ADMIN_OPERATOR",
    operatorCredentialsVersion: 0,
  }).setProtectedHeader({ alg: "HS256" }).setIssuedAt(now - 3600)
    .setExpirationTime(now - 1800).sign(new TextEncoder().encode(SECRET));
  expect((await getOperatorPrincipal({ cookieToken: expired, db: db() })).status).toBe("unauthenticated");
  expect(mockedAuth).not.toHaveBeenCalled();
});

test("test_reset_and_disable_invalidate_current_session_and_reenable_requires_fresh_login", async () => {
  const row = current(0);
  const store = { user: { findFirst: jest.fn().mockImplementation(async () => ({ ...row })) } } as unknown as PrismaClient;
  const original = await createAdminUiSessionToken(managed(0));
  expect((await getOperatorPrincipal({ cookieToken: original, db: store })).status).toBe("authorized");
  row.operatorCredentialsVersion = 1;
  expect((await getOperatorPrincipal({ cookieToken: original, db: store })).status).toBe("unauthenticated");
  const reset = await createAdminUiSessionToken(managed(1));
  expect((await getOperatorPrincipal({ cookieToken: reset, db: store })).status).toBe("authorized");
  row.operatorDisabledAt = new Date("2030-01-01T00:00:00Z");
  expect((await getOperatorPrincipal({ cookieToken: reset, db: store })).status).toBe("unauthenticated");
  row.operatorCredentialsVersion = 2;
  row.operatorDisabledAt = null;
  expect((await getOperatorPrincipal({ cookieToken: reset, db: store })).status).toBe("unauthenticated");
  const fresh = await createAdminUiSessionToken(managed(2));
  expect((await getOperatorPrincipal({ cookieToken: fresh, db: store })).status).toBe("authorized");
});

test("test_changed_legacy_config_never_impersonates_an_operator", async () => {
  const token = await createAdminUiSessionToken(managed());
  process.env.ADMIN_UI_USERNAME = " Ops.One ";
  expect((await getOperatorPrincipal({ cookieToken: token, db: db() })).status).toBe("unauthenticated");
  expect(await verifyOperatorCredentials("ops.one", "credential", { db: db() })).toBeNull();
  expect(mockedAuth).not.toHaveBeenCalled();
});

test("unknown, personal, integration, disabled and non-ADMIN logins share UNKNOWN and dummy bcrypt", async () => {
  for (const row of [
    { ...current(), accountKind: "PERSONAL", operatorPasswordHash: "wrong-kind-hash" },
    { ...current(), accountKind: "INTEGRATION", role: "USER" },
    { ...current(), operatorDisabledAt: new Date("2030-01-01Z") },
    { ...current(), role: "USER" },
  ]) {
    const store = db(row);
    mockedCompare.mockResolvedValue(true);
    expect(await verifyOperatorCredentials("ops.one", "candidate-password", { db: store, now: new Date("2030-01-01Z") })).toBeNull();
    expect(mockedCompare).toHaveBeenCalledWith("candidate-password", DUMMY_PASSWORD_HASH);
    expect(recordCredentialLoginFailure).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ namespace: "admin-login:v1", identity: { kind: "unknown" } }),
      expect.any(Date),
    );
  }
});

test("successful login rechecks the exact hash/version and clears its named namespace", async () => {
  const before = current(0);
  const store = db(before);
  mockedCompare.mockResolvedValue(true);
  const result = await verifyOperatorCredentials(" Ops.One ", "candidate-password", { db: store });
  expect(result).toEqual(managed());
  expect(clearCredentialLoginThrottle).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ namespace: "admin-login:v1", identity: { kind: "named", canonicalLogin: "ops.one" } }),
  );
});

test("a reset during bcrypt cannot bind the old password to a newer version", async () => {
  const store = db();
  let reads = 0;
  (store.user.findUnique as unknown as jest.Mock).mockImplementation(async () => {
    reads += 1;
    return reads === 1 ? current(0) : { ...current(1), operatorPasswordHash: "rotated-hash" } as never;
  });
  mockedCompare.mockResolvedValue(true);
  expect(await verifyOperatorCredentials("ops.one", "candidate-password", { db: store })).toBeNull();
  expect(clearCredentialLoginThrottle).not.toHaveBeenCalled();
});

test("throttling and DB failures never create credentials or successful mock identities", async () => {
  jest.mocked(isCredentialLoginThrottled).mockResolvedValue(true);
  await expect(verifyOperatorCredentials("ops.one", "candidate-password", { db: db() })).rejects.toMatchObject({
    code: "throttled", status: 429,
  });
  const failing = { user: { findUnique: jest.fn().mockRejectedValue(new Error("provider failure")) } } as unknown as PrismaClient;
  await expect(verifyOperatorCredentials("ops.one", "candidate-password", { db: failing })).rejects.toMatchObject({
    code: "operator_unavailable", status: 503,
  });
});
