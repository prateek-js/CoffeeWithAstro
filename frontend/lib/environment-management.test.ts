import type { Prisma, PrismaClient } from "@/app/generated/prisma/client";

import { resetOperatorPassword, setOperatorDisabled, listOperators, OperatorManagementError } from "./operator-accounts";

const environmentKeys = ["ADMIN_OPERATOR_LOGIN", "ADMIN_OPERATOR_PASSWORD", "ADMIN_OPERATOR_CREDENTIALS_VERSION"];
const previousEnvironment = Object.fromEntries(environmentKeys.map((key) => [key, process.env[key]]));
beforeEach(() => {
  process.env.ADMIN_OPERATOR_LOGIN = "environment.owner";
  process.env.ADMIN_OPERATOR_PASSWORD = "local-environment-management-password";
  process.env.ADMIN_OPERATOR_CREDENTIALS_VERSION = "1";
});
afterAll(() => {
  for (const key of environmentKeys) {
    if (previousEnvironment[key] === undefined) delete process.env[key];
    else process.env[key] = previousEnvironment[key];
  }
});

async function outcome(work: () => Promise<unknown>): Promise<string> {
  try {
    await work();
    return "allowed";
  } catch (error) {
    return error instanceof OperatorManagementError ? `${error.code}:${error.status}` : "unexpected_failure";
  }
}
import { ENVIRONMENT_OPERATOR_EMAIL } from "./operator-types";

function txFor(actor: { id: string; email: string; accountKind: string; version: number | null }, rootLogin = "environment.owner") {
  const user = {
    findUnique: jest.fn(async (args: { where: { id?: string; email?: string; operatorLogin?: string } }) => {
      if (args.where.email === ENVIRONMENT_OPERATOR_EMAIL || args.where.id === "environment-root-id") {
        return {
          id: "environment-root-id", email: ENVIRONMENT_OPERATOR_EMAIL,
          accountKind: "ADMIN_OPERATOR", role: "ADMIN", operatorLogin: rootLogin,
          operatorCredentialsVersion: 1, operatorDisabledAt: null, disabledAt: null,
          name: "Environment administrator", createdAt: new Date("2026-12-30T00:00:00.000Z"),
        };
      }
      if (args.where.id === actor.id || args.where.operatorLogin === "ordinary.operator") {
        return {
          id: "ordinary-operator", email: "operator+ordinary@operators.invalid",
          accountKind: "ADMIN_OPERATOR", role: "ADMIN", operatorLogin: "ordinary.operator",
          operatorCredentialsVersion: 0, operatorDisabledAt: null, disabledAt: null,
          name: "Ordinary operator", createdAt: new Date("2026-12-31T00:00:00.000Z"),
        };
      }
      return null;
    }),
    updateMany: jest.fn(async () => ({ count: 1 })),
    findMany: jest.fn(async () => [
      { id: "environment-root-id", email: ENVIRONMENT_OPERATOR_EMAIL, name: "Environment administrator", operatorLogin: rootLogin, operatorCredentialsVersion: 1, operatorDisabledAt: null, disabledAt: null, createdAt: new Date("2026-12-30T00:00:00.000Z") },
      { id: "ordinary-operator", email: "operator+ordinary@operators.invalid", name: "Ordinary operator", operatorLogin: "ordinary.operator", operatorCredentialsVersion: 0, operatorDisabledAt: null, disabledAt: null, createdAt: new Date("2026-12-31T00:00:00.000Z") },
    ]),
    create: jest.fn(async () => ({ id: "ordinary-operator", operatorLogin: "ordinary.operator" })),
  };
  const db = {
    user,
    operatorAuditEvent: { create: jest.fn(async () => ({ id: "audit-id" })) },
    $executeRaw: jest.fn(async () => 0),
    $queryRaw: jest.fn(async () => [{
      accountKind: actor.accountKind, role: "ADMIN", operatorDisabledAt: null,
      disabledAt: null, operatorCredentialsVersion: actor.version, email: actor.email,
    }]),
    $transaction: jest.fn(async (work: (transaction: Prisma.TransactionClient) => Promise<unknown>) => work(db as unknown as Prisma.TransactionClient)),
  } as unknown as PrismaClient;
  return { db, user };
}

const cases = [
  { kind: "ENVIRONMENT_ADMIN" as const, actor: { id: "environment-root-id", email: ENVIRONMENT_OPERATOR_EMAIL, accountKind: "ADMIN_OPERATOR", version: 1 }, credentialsVersion: 1 },
  { kind: "MANAGED_OPERATOR" as const, actor: { id: "ordinary-operator", email: "operator+ordinary@operators.invalid", accountKind: "ADMIN_OPERATOR", version: 0 }, credentialsVersion: 0 },
  { kind: "LEGACY_GOOGLE" as const, actor: { id: "legacy-admin", email: "legacy@example.invalid", accountKind: "PERSONAL", version: null }, credentialsVersion: null },
];

it.each(cases)("never resets or disables root credentials through $kind", async ({ kind, actor, credentialsVersion }) => {
  const { db, user } = txFor(actor);
  const options = { db, actorKind: kind, actorCredentialsVersion: credentialsVersion };
  expect(await outcome(() => resetOperatorPassword(actor.id, "environment-root-id", options))).toBe("environment_managed:409");
  expect(await outcome(() => setOperatorDisabled(actor.id, "environment-root-id", false, options))).toBe("environment_managed:409");
  if (kind === "ENVIRONMENT_ADMIN") {
    expect(await outcome(() => setOperatorDisabled(actor.id, actor.id, true, options))).toBe("environment_managed:409");
  } else {
    expect(await outcome(() => setOperatorDisabled(actor.id, "environment-root-id", true, options))).toBe("environment_managed:409");
  }
  expect(user.updateMany).not.toHaveBeenCalled();
});

it("preserves ordinary managed reset operations and safe source-specific list projections", async () => {
  const kind = "MANAGED_OPERATOR" as const;
  const actor = { id: "ordinary-operator", email: "operator+ordinary@operators.invalid", accountKind: "ADMIN_OPERATOR", version: 0 };
  const { db, user } = txFor(actor);
  const { db: unmanaged } = txFor(actor, "ordinary.operator");
  const rotated = await resetOperatorPassword(actor.id, "ordinary-operator", { db: unmanaged, actorKind: kind, actorCredentialsVersion: 0 });
  expect(rotated.temporaryPassword).toHaveLength(43);
  expect(unmanaged.user.updateMany).toHaveBeenCalled();
  const operators = await listOperators({ db });
  expect(operators[0]).toMatchObject({ login: "environment.owner", environmentManaged: true });
  expect(operators[0]).not.toHaveProperty("email");
  expect(operators[0]).not.toHaveProperty("operatorPasswordHash");
  expect(operators[1]).not.toHaveProperty("environmentManaged");
  expect(operators[1]).toMatchObject({ login: "ordinary.operator" });
});
