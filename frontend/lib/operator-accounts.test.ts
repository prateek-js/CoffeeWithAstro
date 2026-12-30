import { hash } from "bcryptjs";
import type { PrismaClient } from "@/app/generated/prisma/client";
import { prisma, getRequiredPrismaClient } from "@/lib/prisma";
import {
  listOperatorAudit,
  listOperators,
  provisionOperator,
  resetOperatorPassword,
  setOperatorDisabled,
} from "./operator-accounts";
import { clearCredentialLoginThrottle } from "./credential-login-throttle";

jest.mock("bcryptjs", () => ({ hash: jest.fn(async () => "synthetic-bcrypt-hash") }));
jest.mock("@/lib/prisma", () => ({
  getRequiredPrismaClient: jest.fn(),
  prisma: { user: { create: jest.fn() } },
}));
jest.mock("./credential-login-throttle", () => ({
  ...jest.requireActual<typeof import("./credential-login-throttle")>("./credential-login-throttle"),
  clearCredentialLoginThrottle: jest.fn(async () => undefined),
}));

const legacyActor = {
  accountKind: "PERSONAL", role: "ADMIN", disabledAt: null,
  operatorDisabledAt: null, operatorCredentialsVersion: 0,
};

function database(actor = legacyActor) {
  const tx = {
    user: { create: jest.fn(), findUnique: jest.fn(), findMany: jest.fn(), updateMany: jest.fn() },
    operatorAuditEvent: { create: jest.fn(), findMany: jest.fn() },
    $queryRaw: jest.fn().mockResolvedValue([actor]),
    $executeRaw: jest.fn(),
  };
  const root = {
    ...tx,
    $transaction: async <T>(action: (transaction: typeof tx) => Promise<T>) => action(tx),
  };
  return { db: root as unknown as PrismaClient, tx };
}

beforeEach(() => {
  jest.clearAllMocks();
  delete process.env.ADMIN_UI_USERNAME;
});

afterAll(() => {
  delete process.env.ADMIN_UI_USERNAME;
});

test("provisioning uses a managed role, strong one-time password and safe actor audit", async () => {
  const { db, tx } = database();
  const created = { id: "operator-1", operatorLogin: "ops.one", name: "Operator One" };
  tx.user.create.mockResolvedValue(created);
  const result = await provisionOperator("legacy-actor", { login: " Ops.One ", displayName: " Operator One " }, { db });
  expect(result.login).toBe("ops.one");
  expect(result.id).toBe(created.id);
  expect(result.temporaryPassword).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(hash).toHaveBeenCalledWith(result.temporaryPassword, 12);
  const data = tx.user.create.mock.calls[0][0].data;
  expect(data).toMatchObject({
    accountKind: "ADMIN_OPERATOR", role: "ADMIN", operatorLogin: "ops.one",
    operatorCredentialsVersion: 0, name: "Operator One",
  });
  expect(data.email).toMatch(/@operators\.invalid$/);
  expect(data.passwordHash).toBeUndefined();
  expect(data.role).not.toBe("USER");
  const audit = tx.operatorAuditEvent.create.mock.calls[0][0].data;
  expect(audit).toEqual({
    actorUserId: "legacy-actor", targetOperatorId: created.id,
    action: "operator.provisioned", outcome: "SUCCESS",
  });
  expect(audit).not.toHaveProperty("passwordHash");
  expect(audit).not.toHaveProperty("operatorPasswordHash");
});

test("test_reserved_legacy_login_variants_are_rejected", async () => {
  process.env.ADMIN_UI_USERNAME = " Legacy.Admin ";
  const { db, tx } = database();
  await expect(provisionOperator("actor", { login: " Legacy.Admin " }, { db })).rejects.toMatchObject({
    code: "login_taken", status: 409,
  });
  expect(tx.user.create).not.toHaveBeenCalled();
  expect(hash).not.toHaveBeenCalled();
});

test("test_db_failure_never_creates_mock_identity", async () => {
  jest.mocked(getRequiredPrismaClient).mockImplementation(() => {
    throw new Error("real database unavailable");
  });
  await expect(provisionOperator("actor", { login: "operator.valid" })).rejects.toMatchObject({
    code: "operator_unavailable", status: 503,
  });
  expect(prisma.user.create).not.toHaveBeenCalled();
});

test("display names are bounded and an absent actor cannot provision or reset", async () => {
  const { db, tx } = database();
  await expect(provisionOperator("actor", { login: "ops.valid", displayName: "   " }, { db })).rejects.toMatchObject({ code: "invalid_input", status: 422 });
  const displayName = "ऑपरेटर".repeat(20);
  expect(Array.from(displayName)).toHaveLength(120);
  tx.user.create.mockResolvedValue({ id: "operator-2", operatorLogin: "ops.valid" });
  await provisionOperator("actor", { login: "ops.valid", displayName }, { db });
  expect(tx.user.create.mock.calls[0][0].data.name).toBe(displayName);
  tx.$queryRaw.mockResolvedValue([]);
  await expect(resetOperatorPassword("actor", "operator-1", { db })).rejects.toMatchObject({ status: 403 });
  expect(tx.user.updateMany).not.toHaveBeenCalled();
});

test("reset increments only operator credentials, clears only its namespace and audits", async () => {
  const { db, tx } = database();
  tx.user.updateMany.mockResolvedValue({ count: 1 });
  tx.user.findUnique.mockResolvedValue({ operatorLogin: "ops.one" });
  const result = await resetOperatorPassword("legacy-actor", "operator-1", { db });
  expect(result.temporaryPassword).toMatch(/^[A-Za-z0-9_-]{43}$/);
  const mutation = tx.user.updateMany.mock.calls[0][0];
  expect(mutation.where).toMatchObject({ id: "operator-1", accountKind: "ADMIN_OPERATOR" });
  expect(mutation.data.operatorCredentialsVersion).toEqual({ increment: 1 });
  expect(mutation.data.operatorPasswordHash).toBe("synthetic-bcrypt-hash");
  expect(mutation.data).not.toHaveProperty("role");
  expect(mutation.data).not.toHaveProperty("accountKind");
  expect(clearCredentialLoginThrottle).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({
      namespace: "admin-login:v1", identity: { kind: "named", canonicalLogin: "ops.one" },
    }),
  );
  expect(tx.operatorAuditEvent.create.mock.calls[0][0].data.action).toBe("operator.password_reset");
});

test("self-disable is rejected before mutation while another operator can be disabled", async () => {
  const managed = {
    accountKind: "ADMIN_OPERATOR", role: "ADMIN", disabledAt: null,
    operatorDisabledAt: null, operatorCredentialsVersion: 3,
  };
  const { db, tx } = database(managed);
  await expect(setOperatorDisabled("operator-1", "operator-1", true, { db, actorCredentialsVersion: 3 })).rejects.toMatchObject({
    code: "self_disable", status: 409,
  });
  expect(tx.user.updateMany).not.toHaveBeenCalled();
  expect(tx.operatorAuditEvent.create).not.toHaveBeenCalled();
});

test("another valid actor can disable and re-enable while reset invalidates older versions", async () => {
  const { db, tx } = database();
  tx.user.updateMany.mockResolvedValue({ count: 1 });
  tx.user.findUnique.mockResolvedValue({ operatorLogin: "ops.one" });
  await resetOperatorPassword("legacy-actor", "operator-1", { db });
  await setOperatorDisabled("legacy-actor", "operator-1", true, { db });
  const disable = tx.user.updateMany.mock.calls.at(-1)?.[0];
  expect(disable?.where.id).toEqual({ equals: "operator-1", not: "legacy-actor" });
  expect(disable?.data.operatorDisabledAt).toBeInstanceOf(Date);
  expect(disable?.data.operatorCredentialsVersion).toEqual({ increment: 1 });
  await setOperatorDisabled("legacy-actor", "operator-1", false, { db });
  const enable = tx.user.updateMany.mock.calls.at(-1)?.[0];
  expect(enable?.data.operatorDisabledAt).toBeNull();
  expect(enable?.data.operatorCredentialsVersion).toBeUndefined();
});

test("ordinary and integration identities are never operator mutation targets", async () => {
  const { db, tx } = database();
  tx.user.updateMany.mockResolvedValue({ count: 0 });
  tx.user.findUnique.mockResolvedValue({ accountKind: "PERSONAL", operatorDisabledAt: null });
  await expect(setOperatorDisabled("actor", "personal-id", true, { db })).rejects.toMatchObject({
    code: "operator_not_found", status: 404,
  });
  expect(tx.operatorAuditEvent.create).not.toHaveBeenCalled();
});

test("read models are bounded and contain no credential or authority data", async () => {
  const { db, tx } = database();
  tx.user.findMany.mockResolvedValue([
    {
      id: "operator-1", name: "Operator", operatorLogin: "ops.one",
      operatorDisabledAt: null, createdAt: new Date("2030-01-01T00:00:00Z"),
      operatorPasswordHash: "stored-secret", role: "ADMIN",
    },
  ]);
  tx.$queryRaw.mockResolvedValue([{ targetOperatorId: "operator-1", createdAt: new Date("2030-01-02T00:00:00Z") }]);
  const operators = await listOperators({ db });
  expect(tx.user.findMany.mock.calls[0][0].take).toBe(100);
  expect(operators).toEqual([
    {
      id: "operator-1", name: "Operator", login: "ops.one", kind: "ADMIN_OPERATOR",
      status: "ENABLED", createdAt: new Date("2030-01-01T00:00:00Z"),
      updatedAt: new Date("2030-01-02T00:00:00Z"),
    },
  ]);
  expect(JSON.stringify(operators)).not.toContain("stored-secret");
  expect(tx.user.findMany.mock.calls[0][0].select).not.toHaveProperty("operatorPasswordHash");
  tx.operatorAuditEvent.findMany.mockResolvedValue([]);
  await listOperatorAudit(undefined, { db });
  expect(tx.operatorAuditEvent.findMany.mock.calls[0][0].take).toBe(100);
  expect(tx.operatorAuditEvent.findMany.mock.calls[0][0].where).toEqual({});
});
