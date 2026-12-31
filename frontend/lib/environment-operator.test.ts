import type { Prisma, PrismaClient } from "@/app/generated/prisma/client";
import { compare, hash } from "bcryptjs";

import { ensureEnvironmentOperator, environmentOperatorLogin } from "./environment-operator";
import { ENVIRONMENT_OPERATOR_EMAIL } from "./operator-types";

jest.mock("bcryptjs", () => ({ hash: jest.fn(), compare: jest.fn() }));
const hashMock = hash as unknown as jest.Mock;
const compareMock = compare as unknown as jest.Mock;

const LOGIN = "environment.owner";
const PASSWORD = "local-env-root-secret-value";
type RootRow = {
  id: string; email: string; role: string; accountKind: string;
  operatorLogin: string | null; operatorPasswordHash: string | null;
  operatorCredentialsVersion: number; disabledAt: Date | null; operatorDisabledAt: Date | null;
};

function root(changes: Partial<RootRow> = {}): RootRow {
  return {
    id: "root-id", email: ENVIRONMENT_OPERATOR_EMAIL, role: "ADMIN", accountKind: "ADMIN_OPERATOR",
    operatorLogin: LOGIN, operatorPasswordHash: "root-hash", operatorCredentialsVersion: 1,
    disabledAt: null, operatorDisabledAt: null, ...changes,
  };
}

function fixture(current: RootRow | null = null, collision: RootRow | null = null) {
  const audit = {
    create: jest.fn(async (args: { data: Record<string, unknown> }) => {
      void args;
      return { id: "audit-id" };
    }),
  };
  const user = {
    findUnique: jest.fn(async (args: { where: { email?: string; operatorLogin?: string } }) =>
      args.where.email === ENVIRONMENT_OPERATOR_EMAIL ? current : collision),
    create: jest.fn(async (args: { data: Record<string, unknown> }) => {
      void args;
      return {
        id: "root-id", role: "ADMIN", accountKind: "ADMIN_OPERATOR",
        operatorLogin: LOGIN, operatorCredentialsVersion: 1,
      };
    }),
    updateMany: jest.fn(async () => ({ count: 1 })),
  };
  const tx = { user, operatorAuditEvent: audit, $queryRaw: jest.fn().mockResolvedValue([]) };
  const db = {
    $transaction: jest.fn(async (work: (tx: Prisma.TransactionClient) => Promise<unknown>) =>
      work(tx as unknown as Prisma.TransactionClient)),
  } as unknown as PrismaClient;
  return { db, user, audit, tx };
}

const keys = ["ADMIN_OPERATOR_LOGIN", "ADMIN_OPERATOR_PASSWORD", "ADMIN_OPERATOR_CREDENTIALS_VERSION", "ADMIN_UI_USERNAME"] as const;
const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
beforeEach(() => {
  jest.clearAllMocks();
  process.env.ADMIN_OPERATOR_LOGIN = ` ${LOGIN.toUpperCase()} `;
  process.env.ADMIN_OPERATOR_PASSWORD = PASSWORD;
  process.env.ADMIN_OPERATOR_CREDENTIALS_VERSION = "1";
  process.env.ADMIN_UI_USERNAME = "legacy.owner";
});
afterAll(() => {
  for (const key of keys) {
    if (previous[key] === undefined) delete process.env[key];
    else process.env[key] = previous[key];
  }
});

it("does nothing without configuration and rejects partial or invalid configuration without exposing it", async () => {
  delete process.env.ADMIN_OPERATOR_LOGIN;
  delete process.env.ADMIN_OPERATOR_PASSWORD;
  const { db, user } = fixture();
  await expect(ensureEnvironmentOperator({ db })).resolves.toBeNull();
  process.env.ADMIN_OPERATOR_LOGIN = LOGIN;
  await expect(ensureEnvironmentOperator({ db })).rejects.toMatchObject({ code: "operator_unavailable", status: 503 });
  process.env.ADMIN_OPERATOR_PASSWORD = "short";
  await expect(ensureEnvironmentOperator({ db })).rejects.toMatchObject({ code: "operator_unavailable", status: 503 });
  process.env.ADMIN_OPERATOR_PASSWORD = PASSWORD;
  process.env.ADMIN_OPERATOR_LOGIN = "not valid!";
  expect(() => environmentOperatorLogin()).toThrow("operator_unavailable");
  expect(user.findUnique).not.toHaveBeenCalled();
});

it("initializes one role-fixed internal root and one audit record without exposing plaintext or hash", async () => {
  hashMock.mockResolvedValue("stored-root-hash");
  const { db, user, audit, tx } = fixture();
  await expect(ensureEnvironmentOperator({ db })).resolves.toEqual({
    id: "root-id", role: "ADMIN", kind: "ENVIRONMENT_ADMIN", credentialsVersion: 1,
  });
  const input = user.create.mock.calls[0][0].data as Record<string, unknown>;
  expect(input).toMatchObject({
    email: ENVIRONMENT_OPERATOR_EMAIL, role: "ADMIN", accountKind: "ADMIN_OPERATOR",
    name: "Environment administrator", operatorLogin: LOGIN,
    operatorPasswordHash: "stored-root-hash", operatorCredentialsVersion: 1,
  });
  expect(input).not.toHaveProperty("password");
  expect(hash).toHaveBeenCalledWith(PASSWORD, 12);
  expect(tx.$queryRaw).toHaveBeenCalled();
  expect(audit.create).toHaveBeenCalledWith({ data: {
    actorUserId: "root-id", targetOperatorId: "root-id",
    action: "operator.environment_initialized", outcome: "SUCCESS",
  } });
});

it("reuses idempotent roots and either rejects or disjointly synchronizes credential revisions", async () => {
  compareMock.mockResolvedValue(true);
  const reused = fixture(root());
  await expect(ensureEnvironmentOperator({ db: reused.db })).resolves.toEqual({
    id: "root-id", role: "ADMIN", kind: "ENVIRONMENT_ADMIN", credentialsVersion: 1,
  });
  expect(reused.user.updateMany).not.toHaveBeenCalled();
  expect(reused.audit.create).not.toHaveBeenCalled();

  process.env.ADMIN_OPERATOR_CREDENTIALS_VERSION = "2";
  compareMock.mockResolvedValue(false);
  hashMock.mockResolvedValue("rotated-root-hash");
  const rotated = fixture(root());
  await expect(ensureEnvironmentOperator({ db: rotated.db })).resolves.toMatchObject({ credentialsVersion: 2 });
  expect(rotated.user.updateMany).toHaveBeenCalledWith(expect.objectContaining({
    where: { id: "root-id", operatorCredentialsVersion: 1 },
    data: { operatorPasswordHash: "rotated-root-hash", operatorCredentialsVersion: 2 },
  }));
  expect(rotated.audit.create.mock.calls[0][0].data.action).toBe("operator.credentials_synchronized");
});

it("rejects stale or same-version password overwrites without mutating current state", async () => {
  compareMock.mockResolvedValue(true);
  const stale = fixture(root({ operatorCredentialsVersion: 2 }));
  await expect(ensureEnvironmentOperator({ db: stale.db })).rejects.toMatchObject({ code: "operator_unavailable", status: 503 });
  expect(stale.user.updateMany).not.toHaveBeenCalled();
  compareMock.mockResolvedValue(false);
  const sameRevision = fixture(root());
  await expect(ensureEnvironmentOperator({ db: sameRevision.db })).rejects.toMatchObject({ code: "operator_unavailable", status: 503 });
  expect(sameRevision.user.updateMany).not.toHaveBeenCalled();
  expect(sameRevision.audit.create).not.toHaveBeenCalled();
});

it("never promotes, renames or replaces incompatible identities", async () => {
  const aliasConflict = fixture(root({ accountKind: "PERSONAL" }));
  await expect(ensureEnvironmentOperator({ db: aliasConflict.db })).rejects.toMatchObject({ code: "operator_unavailable", status: 503 });
  expect(aliasConflict.user.create).not.toHaveBeenCalled();
  const loginConflict = fixture(null, root({ id: "other-operator" }));
  await expect(ensureEnvironmentOperator({ db: loginConflict.db })).rejects.toMatchObject({ code: "operator_unavailable", status: 503 });
  expect(loginConflict.user.create).not.toHaveBeenCalled();
  const rename = fixture(root({ operatorLogin: "older.root" }));
  await expect(ensureEnvironmentOperator({ db: rename.db })).rejects.toMatchObject({ code: "operator_unavailable", status: 503 });
  process.env.ADMIN_UI_USERNAME = LOGIN;
  const legacyReserved = fixture();
  await expect(ensureEnvironmentOperator({ db: legacyReserved.db })).rejects.toMatchObject({ code: "operator_unavailable", status: 503 });
});

it.each([0, -1, 2_147_483_648])("rejects an incompatible environment alias credential version %s without recredentialing", async (version) => {
  const incompatible = fixture(root({ operatorCredentialsVersion: version }));
  await expect(ensureEnvironmentOperator({ db: incompatible.db })).rejects.toMatchObject({
    code: "operator_unavailable", status: 503,
  });
  expect(incompatible.user.updateMany).not.toHaveBeenCalled();
  expect(incompatible.user.create).not.toHaveBeenCalled();
  expect(incompatible.audit.create).not.toHaveBeenCalled();
  expect(hash).not.toHaveBeenCalled();
});

it("uses bounded identity diagnostics without changing public operator errors", async () => {
  const incompatible = fixture(root({ accountKind: "PERSONAL" }));
  const result = await ensureEnvironmentOperator({ db: incompatible.db }).then(
    () => "allowed",
    (error: unknown) => error instanceof Error && "bootstrapIssue" in error
      ? error.bootstrapIssue : "unclassified",
  );
  expect(result).toBe("identity_conflict");
  expect(result).not.toContain(PASSWORD);
  expect(incompatible.user.updateMany).not.toHaveBeenCalled();
});

it.each(["disabledAt", "operatorDisabledAt"] as const)("rejects an environment root disabled through %s", async (field) => {
  const disabled = fixture(root({ [field]: new Date("2026-12-30T12:00:00.000Z") }));
  await expect(ensureEnvironmentOperator({ db: disabled.db })).rejects.toMatchObject({ code: "operator_unavailable", status: 503 });
  expect(disabled.user.updateMany).not.toHaveBeenCalled();
});
