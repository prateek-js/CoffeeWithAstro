import type { Prisma, PrismaClient } from "@/app/generated/prisma/client";
import { decodeJwt, SignJWT } from "jose";
import { hash } from "bcryptjs";

import { getOperatorPrincipal, verifyOperatorCredentials } from "./operator-auth";
import { createAdminUiSessionToken, decodeAdminUiSessionToken } from "./admin-ui-session";
import { mintBackendTokenForOperator, getBackendToken } from "./backend-token";
import { requireAdminBackendToken } from "./admin-guard";
import { ENVIRONMENT_OPERATOR_EMAIL } from "./operator-types";
import {
  clearCredentialLoginThrottle,
  isCredentialLoginThrottled,
  recordCredentialLoginFailure,
} from "./credential-login-throttle";
import { POST } from "@/app/api/admin/login/route";
import { auth } from "@/auth";
import { getRequiredPrismaClient } from "@/lib/prisma";

jest.mock("@/auth", () => ({ auth: jest.fn() }));
jest.mock("@/lib/prisma", () => ({ getRequiredPrismaClient: jest.fn() }));
jest.mock("@/lib/resolve-session", () => ({ resolveSession: jest.fn() }));
jest.mock("@vercel/functions", () => ({ metric: jest.fn() }));
jest.mock("@/lib/credential-login-throttle", () => ({
  ...jest.requireActual<typeof import("@/lib/credential-login-throttle")>("@/lib/credential-login-throttle"),
  isCredentialLoginThrottled: jest.fn(),
  recordCredentialLoginFailure: jest.fn(),
  clearCredentialLoginThrottle: jest.fn(),
  pruneExpiredCredentialLoginThrottles: jest.fn(),
}));
jest.mock("next/headers", () => ({
  cookies: async () => ({ get: () => cookieToken ? { value: cookieToken } : undefined }),
}));

const LOGIN = "environment.owner";
const PASSWORD = "local-environment-integration-password";
const UI_SECRET = "local-environment-ui-session-signing-secret";
const BACKEND_SECRET = "local-environment-backend-signing-secret";
const THROTTLE_SECRET = "local-environment-throttle-secret";
const BASE = "https://www.coffeewithastro.com";
let cookieToken: string | null = null;
let activeDatabase: PrismaClient;
const authMock = auth as unknown as jest.Mock;
const throttleMock = isCredentialLoginThrottled as unknown as jest.Mock;
const failureMock = recordCredentialLoginFailure as unknown as jest.Mock;
const clearMock = clearCredentialLoginThrottle as unknown as jest.Mock;

let passwordHash = "";
const saved = Object.fromEntries([
  "ADMIN_OPERATOR_LOGIN", "ADMIN_OPERATOR_PASSWORD", "ADMIN_OPERATOR_CREDENTIALS_VERSION", "ADMIN_UI_USERNAME",
  "ADMIN_UI_SESSION_SECRET", "AUTH_SECRET", "INTEGRATION_LOGIN_THROTTLE_SECRET", "NODE_ENV",
].map((key) => [key, process.env[key]]));

function row() {
  return {
    id: "environment-root-id", email: ENVIRONMENT_OPERATOR_EMAIL,
    name: "Environment administrator", role: "ADMIN", accountKind: "ADMIN_OPERATOR",
    operatorLogin: LOGIN, operatorPasswordHash: passwordHash, operatorCredentialsVersion: 1,
    disabledAt: null, operatorDisabledAt: null, createdAt: new Date("2026-12-30T00:00:00.000Z"),
  };
}

function database() {
  const current = row();
  const user = {
    findFirst: jest.fn(async () => current),
    findMany: jest.fn(async () => [current]),
    findUnique: jest.fn(async (args: { where: Record<string, unknown> }) =>
      args.where.email === ENVIRONMENT_OPERATOR_EMAIL || args.where.operatorLogin === LOGIN || args.where.id === current.id ? current : null),
    create: jest.fn(async () => { throw new Error("root already exists in this fixture"); }),
    updateMany: jest.fn(async (args: { data: Record<string, unknown> }) => {
      if (typeof args.data.operatorPasswordHash === "string") current.operatorPasswordHash = args.data.operatorPasswordHash;
      if (typeof args.data.operatorCredentialsVersion === "number") current.operatorCredentialsVersion = args.data.operatorCredentialsVersion;
      return { count: 1 };
    }),
  };
  const db = {
    user,
    operatorAuditEvent: { create: jest.fn(async () => ({ id: "audit-id" })) },
    $queryRaw: jest.fn().mockResolvedValue([]),
    $executeRaw: jest.fn().mockResolvedValue(0),
    $transaction: jest.fn(async (work: (tx: Prisma.TransactionClient) => Promise<unknown>) =>
      work(db as unknown as Prisma.TransactionClient)),
  } as unknown as PrismaClient;
  return { db, current, user };
}

async function rootToken(version = 1, kind = "ENVIRONMENT_ADMIN", id = "environment-root-id") {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({
    scope: "admin-ui", kind: "ENVIRONMENT_ADMIN", userId: id,
    operatorKind: kind, operatorCredentialsVersion: version,
  }).setProtectedHeader({ alg: "HS256" }).setIssuedAt(now).setExpirationTime(now + 1800)
    .sign(new TextEncoder().encode(UI_SECRET));
}

const beforeAllPromise = hash(PASSWORD, 12).then((result) => { passwordHash = result; });
beforeAll(async () => { await beforeAllPromise; });
beforeEach(() => {
  jest.clearAllMocks();
  cookieToken = null;
  authMock.mockResolvedValue(null);
  throttleMock.mockResolvedValue(false);
  failureMock.mockResolvedValue(undefined);
  clearMock.mockResolvedValue(undefined);
  process.env.ADMIN_OPERATOR_LOGIN = ` ${LOGIN.toUpperCase()} `;
  process.env.ADMIN_OPERATOR_PASSWORD = PASSWORD;
  process.env.ADMIN_OPERATOR_CREDENTIALS_VERSION = "1";
  process.env.ADMIN_UI_USERNAME = "legacy.owner";
  process.env.ADMIN_UI_SESSION_SECRET = UI_SECRET;
  process.env.AUTH_SECRET = BACKEND_SECRET;
  process.env.INTEGRATION_LOGIN_THROTTLE_SECRET = THROTTLE_SECRET;
  Object.defineProperty(process.env, "NODE_ENV", { configurable: true, writable: true, value: "production" });
  activeDatabase = database().db;
  (getRequiredPrismaClient as unknown as jest.Mock).mockReturnValue(activeDatabase);
});
afterAll(() => {
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
});

function request(body: unknown): Request {
  return new Request(`${BASE}/api/admin/login`, {
    method: "POST", headers: { "content-type": "application/json", origin: BASE, host: new URL(BASE).host },
    body: JSON.stringify(body),
  });
}

function rootPrincipal(version = 1) {
  return { id: "environment-root-id", role: "ADMIN" as const, kind: "ENVIRONMENT_ADMIN" as const, credentialsVersion: version };
}

it("issues and verifies the distinct root session marker without changing legacy scope-only cookies", async () => {
  const token = await createAdminUiSessionToken(rootPrincipal());
  await expect(decodeAdminUiSessionToken(token)).resolves.toEqual({
    scope: "admin-ui", kind: "ENVIRONMENT_ADMIN", userId: "environment-root-id",
    operatorKind: "ENVIRONMENT_ADMIN", operatorCredentialsVersion: 1,
  });
  const legacy = await createAdminUiSessionToken();
  await expect(decodeAdminUiSessionToken(legacy)).resolves.toEqual({ scope: "admin-ui", kind: "LEGACY_GOOGLE" });
});

it("validates the current environment root against live alias, password and revision, without Google fallback", async () => {
  const { db, current } = database();
  const token = await rootToken();
  await expect(getOperatorPrincipal({ db, cookieToken: token })).resolves.toEqual({
    status: "authorized", principal: rootPrincipal(),
  });
  await expect(getOperatorPrincipal({
    db, cookieToken: await rootToken(1, "ADMIN_OPERATOR"),
  })).resolves.toEqual({ status: "unauthenticated" });
  current.operatorCredentialsVersion = 2;
  process.env.ADMIN_OPERATOR_CREDENTIALS_VERSION = "2";
  await expect(getOperatorPrincipal({ db, cookieToken: token })).resolves.toEqual({
    status: "unauthenticated",
  });
  await expect(getOperatorPrincipal({ db, cookieToken: await rootToken(2) })).resolves.toEqual({
    status: "authorized", principal: rootPrincipal(2),
  });
  expect(authMock).not.toHaveBeenCalled();
  await expect(getOperatorPrincipal({
    db, cookieToken: await rootToken(2, "ADMIN_OPERATOR"),
  })).resolves.toEqual({ status: "unauthenticated" });
  await expect(getOperatorPrincipal({
    db, cookieToken: await rootToken(2, "ENVIRONMENT_ADMIN", "wrong-id"),
  })).resolves.toEqual({ status: "unauthenticated" });
  await expect(getOperatorPrincipal({
    db, cookieToken: await rootToken(2, "unsupported.kind"),
  })).resolves.toEqual({ status: "unauthenticated" });
  process.env.ADMIN_OPERATOR_PASSWORD = "a-wrong-current-password";
  await expect(getOperatorPrincipal({ db, cookieToken: await rootToken(2) })).resolves.toEqual({
    status: "unauthenticated",
  });
  authMock.mockResolvedValue({ user: { id: "legacy-does-not-revive", role: "ADMIN" } });
  await expect(getOperatorPrincipal({ db, cookieToken: await rootToken(2) })).resolves.toEqual({
    status: "unauthenticated",
  });
  expect(authMock).not.toHaveBeenCalled();
});

it("logs in the configured admin without Google and rejects wrong credentials or caller-selected authority", async () => {
  const { db, user } = database();
  const accepted = await POST(request({ username: ` ${LOGIN.toUpperCase()} `, password: PASSWORD }));
  expect(accepted.status).toBe(200);
  const cookie = accepted.cookies.get("admin-ui-session");
  expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: "lax", path: "/" });
  await expect(decodeAdminUiSessionToken(cookie?.value)).resolves.toMatchObject({ kind: "ENVIRONMENT_ADMIN" });
  const rejected = await POST(request({ username: LOGIN, password: "wrong-credential" }));
  expect(rejected.status).toBe(401);
  const authority = await POST(request({ username: LOGIN, password: PASSWORD, accountKind: "ADMIN_OPERATOR", actorUserId: "chosen", operatorPasswordHash: "chosen", credentialsVersion: 900 }));
  expect(authority.status).toBe(422);
  expect(user.create).not.toHaveBeenCalled();
  const resolveSession = await import("@/lib/resolve-session");
  expect(resolveSession.resolveSession).not.toHaveBeenCalled();
  expect(authMock).not.toHaveBeenCalled();
});

it("uses a named throttle bucket for root failures and clears it only on provider-backed success", async () => {
  const { db } = database();
  await expect(verifyOperatorCredentials(LOGIN, "wrong-credential", { db, networkKey: "203.0.113.7" })).resolves.toBeNull();
  expect(failureMock).toHaveBeenCalledWith(db, expect.objectContaining({
    namespace: "admin-login:v1", identity: { kind: "named", canonicalLogin: LOGIN }, networkKey: "203.0.113.7",
  }), expect.any(Date));
  await expect(verifyOperatorCredentials(LOGIN, PASSWORD, { db, networkKey: "203.0.113.7" })).resolves.toEqual(rootPrincipal());
  expect(clearMock).toHaveBeenCalledWith(db, expect.objectContaining({ identity: { kind: "named", canonicalLogin: LOGIN } }));
});

it("mints current root backend claims, never legacy fallback claims, while preserving legacy shapes", async () => {
  const token = await mintBackendTokenForOperator(rootPrincipal(7));
  expect(decodeJwt(token)).toMatchObject({
    sub: "environment-root-id", role: "ADMIN", account_kind: "ADMIN_OPERATOR", credentials_version: 7,
  });
  const legacy = await getBackendToken(null, { id: "legacy-admin", role: "ADMIN", kind: "LEGACY_GOOGLE", credentialsVersion: null });
  expect(legacy).toBeTruthy();
  const legacyClaims = decodeJwt(legacy as string);
  expect(legacyClaims.sub).toBe("legacy-admin");
  expect(legacyClaims.role).toBe("ADMIN");
  expect(legacyClaims).not.toHaveProperty("account_kind");
  expect(legacyClaims).not.toHaveProperty("credentials_version");
  expect(Number(legacyClaims.exp) - Number(legacyClaims.iat)).toBe(300);
});

it("allows administrative backend proxying from a verified environment root", async () => {
  const db = activeDatabase;
  cookieToken = await rootToken();
  process.env.ADMIN_OPERATOR_LOGIN = LOGIN;
  process.env.ADMIN_OPERATOR_PASSWORD = PASSWORD;
  const result = await requireAdminBackendToken(new Request(`${BASE}/api/admin/ai-status`, { headers: { origin: BASE, host: new URL(BASE).host } }));
  if (!("token" in result)) throw new Error("expected root backend token");
  expect(decodeJwt(result.token)).toMatchObject({ sub: "environment-root-id", account_kind: "ADMIN_OPERATOR", credentials_version: 1 });
  expect(db.user.findFirst).toHaveBeenCalled();
});
