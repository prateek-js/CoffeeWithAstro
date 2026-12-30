import { randomBytes } from "node:crypto";
import { hash } from "bcryptjs";

import { Prisma, PrismaClient } from "@/app/generated/prisma/client";
import { getRequiredPrismaClient } from "@/lib/prisma";
import {
  clearCredentialLoginThrottle,
  isReservedLegacyOperatorLogin,
  normalizeOperatorLogin,
} from "./credential-login-throttle";

const BCRYPT_COST = 12;
const READ_LIMIT = 100;

type ActorRow = {
  accountKind: "PERSONAL" | "INTEGRATION" | "ADMIN_OPERATOR";
  role: "USER" | "ADMIN";
  disabledAt: Date | null;
  operatorDisabledAt: Date | null;
  operatorCredentialsVersion: number;
};

type Transaction = Prisma.TransactionClient;
export type OperatorManagementErrorCode =
  | "invalid_input"
  | "login_taken"
  | "operator_not_found"
  | "self_disable"
  | "throttled"
  | "actor_forbidden"
  | "operator_unavailable";

export class OperatorManagementError extends Error {
  constructor(
    public readonly code: OperatorManagementErrorCode,
    public readonly status: number,
  ) {
    super(code);
    this.name = "OperatorManagementError";
  }
}

export interface OperatorActionOptions {
  /** Server-side test/race injection only; never an HTTP field. */
  db?: PrismaClient;
  /** Current managed principal credential version, null for legacy Google. */
  actorCredentialsVersion?: number | null;
}

export interface OperatorListItem {
  id: string;
  login: string;
  name: string | null;
  kind: "ADMIN_OPERATOR";
  status: "ENABLED" | "DISABLED";
  createdAt: Date;
  updatedAt: Date;
}

export interface OperatorAuditItem {
  id: string;
  actorUserId: string;
  targetOperatorId: string;
  action: string;
  outcome: string;
  createdAt: Date;
}

function uniqueLoginConflict(error: unknown): boolean {
  return typeof error === "object" && error !== null &&
    "code" in error && error.code === "P2002";
}

export async function withManagementErrors<T>(action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (error) {
    if (error instanceof OperatorManagementError) throw error;
    if (uniqueLoginConflict(error)) {
      throw new OperatorManagementError("login_taken", 409);
    }
    // Never return provider details to a caller, and never retry against the
    // resilient in-memory Prisma proxy after a real database failure.
    throw new OperatorManagementError("operator_unavailable", 503);
  }
}

async function lockCurrentActor(
  tx: Transaction,
  actorUserId: string,
  options: OperatorActionOptions,
): Promise<void> {
  // The row lock defines the authorization point relative to concurrent
  // disable/reset operations. Expected managed credentials cannot become
  // current again while this action waits for an earlier reset to finish.
  const rows = await tx.$queryRaw<ActorRow[]>`
    SELECT "accountKind", "role", "disabledAt", "operatorDisabledAt", "operatorCredentialsVersion"
    FROM users WHERE id = ${actorUserId} FOR UPDATE
  `;
  const actor = rows[0];
  if (!actor || actor.role !== "ADMIN" || actor.disabledAt !== null) {
    throw new OperatorManagementError("actor_forbidden", 403);
  }
  if (actor.accountKind === "PERSONAL") {
    if (options.actorCredentialsVersion !== undefined && options.actorCredentialsVersion !== null) {
      throw new OperatorManagementError("actor_forbidden", 403);
    }
    return;
  }
  if (
    actor.accountKind !== "ADMIN_OPERATOR" ||
    actor.operatorDisabledAt !== null ||
    options.actorCredentialsVersion === undefined ||
    options.actorCredentialsVersion === null ||
    actor.operatorCredentialsVersion !== options.actorCredentialsVersion
  ) {
    throw new OperatorManagementError("actor_forbidden", 403);
  }
}

async function recordAudit(
  tx: Transaction,
  actorUserId: string,
  targetOperatorId: string,
  action: "operator.provisioned" | "operator.password_reset" | "operator.disabled" | "operator.enabled",
): Promise<void> {
  await tx.operatorAuditEvent.create({
    data: { actorUserId, targetOperatorId, action, outcome: "SUCCESS" },
  });
}

export async function provisionOperator(
  actorUserId: string,
  input: { login: string; displayName?: string },
  options: OperatorActionOptions = {},
): Promise<{ id: string; login: string; temporaryPassword: string }> {
  return withManagementErrors(async () => {
    const login = typeof input.login === "string" ? normalizeOperatorLogin(input.login) : null;
    if (!login || isReservedLegacyOperatorLogin(login)) {
      throw new OperatorManagementError(
        login ? "login_taken" : "invalid_input",
        login ? 409 : 422,
      );
    }
    if (input.displayName !== undefined && typeof input.displayName !== "string") {
      throw new OperatorManagementError("invalid_input", 422);
    }
    const displayName = input.displayName?.trim() ?? null;
    if (displayName !== null) {
      const length = Array.from(displayName).length;
      if (length < 1 || length > 120) {
        throw new OperatorManagementError("invalid_input", 422);
      }
    }

    const temporaryPassword = randomBytes(32).toString("base64url");
    const email = `operator+${randomBytes(16).toString("hex")}@operators.invalid`;
    const db = options.db ?? getRequiredPrismaClient();
    const created = await db.$transaction(async (tx) => {
      await lockCurrentActor(tx, actorUserId, options);
      const existing = await tx.user.findUnique({
        where: { operatorLogin: login },
        select: { id: true },
      });
      if (existing) throw new OperatorManagementError("login_taken", 409);
      const operatorPasswordHash = await hash(temporaryPassword, BCRYPT_COST);
      const operator = await tx.user.create({
        data: {
          accountKind: "ADMIN_OPERATOR",
          role: "ADMIN",
          email,
          name: displayName,
          operatorLogin: login,
          operatorPasswordHash,
          operatorCredentialsVersion: 0,
          operatorDisabledAt: null,
        },
        select: { id: true, operatorLogin: true },
      });
      if (operator.operatorLogin !== login) {
        throw new OperatorManagementError("operator_unavailable", 503);
      }
      await recordAudit(tx, actorUserId, operator.id, "operator.provisioned");
      return { id: operator.id, login: operator.operatorLogin, temporaryPassword };
    });
    return created;
  });
}

export async function resetOperatorPassword(
  actorUserId: string,
  operatorId: string,
  options: OperatorActionOptions = {},
): Promise<{ temporaryPassword: string }> {
  return withManagementErrors(async () => {
    const temporaryPassword = randomBytes(32).toString("base64url");
    const db = options.db ?? getRequiredPrismaClient();
    await db.$transaction(async (tx) => {
      await lockCurrentActor(tx, actorUserId, options);
      const operatorPasswordHash = await hash(temporaryPassword, BCRYPT_COST);
      const changed = await tx.user.updateMany({
        where: { id: operatorId, accountKind: "ADMIN_OPERATOR" },
        data: { operatorPasswordHash, operatorCredentialsVersion: { increment: 1 } },
      });
      if (changed.count === 0) {
        throw new OperatorManagementError("operator_not_found", 404);
      }
      const operator = await tx.user.findUnique({
        where: { id: operatorId },
        select: { operatorLogin: true },
      });
      if (!operator || !operator.operatorLogin) {
        throw new OperatorManagementError("operator_unavailable", 503);
      }
      await clearCredentialLoginThrottle(tx, {
        namespace: "admin-login:v1",
        identity: { kind: "named", canonicalLogin: operator.operatorLogin },
      });
      await recordAudit(tx, actorUserId, operatorId, "operator.password_reset");
    });
    return { temporaryPassword };
  });
}

export async function setOperatorDisabled(
  actorUserId: string,
  operatorId: string,
  disabled: boolean,
  options: OperatorActionOptions = {},
): Promise<void> {
  return withManagementErrors(async () => {
    if (disabled && actorUserId === operatorId) {
      throw new OperatorManagementError("self_disable", 409);
    }
    const db = options.db ?? getRequiredPrismaClient();
    await db.$transaction(async (tx) => {
      await lockCurrentActor(tx, actorUserId, options);
      const changed = await tx.user.updateMany({
        where: {
          id: { equals: operatorId, not: actorUserId },
          accountKind: "ADMIN_OPERATOR",
        },
        data: disabled
          ? { operatorDisabledAt: new Date(), operatorCredentialsVersion: { increment: 1 } }
          : { operatorDisabledAt: null },
      });
      if (changed.count === 0) {
        throw new OperatorManagementError("operator_not_found", 404);
      }
      await recordAudit(
        tx,
        actorUserId,
        operatorId,
        disabled ? "operator.disabled" : "operator.enabled",
      );
    });
  });
}

type OperatorListRead = {
  id: string;
  name: string | null;
  operatorLogin: string | null;
  operatorDisabledAt: Date | null;
  createdAt: Date;
};

export async function listOperators(
  options: { db?: PrismaClient } = {},
): Promise<OperatorListItem[]> {
  return withManagementErrors(async () => {
    const db = options.db ?? getRequiredPrismaClient();
    const rows = await db.user.findMany({
      where: { accountKind: "ADMIN_OPERATOR", operatorLogin: { not: null } },
      select: {
        id: true, name: true, operatorLogin: true,
        operatorDisabledAt: true, createdAt: true,
      },
      orderBy: { createdAt: "asc" },
      take: READ_LIMIT,
    });
    const operators = rows.flatMap((row: OperatorListRead) => {
      if (!row.operatorLogin) return [];
      return [{
        id: row.id,
        login: row.operatorLogin,
        name: row.name,
        kind: "ADMIN_OPERATOR" as const,
        status: row.operatorDisabledAt ? "DISABLED" as const : "ENABLED" as const,
        createdAt: row.createdAt,
        updatedAt: row.createdAt,
      }];
    });
    if (operators.length === 0) return operators;
    const changes = await db.$queryRaw<Array<{ targetOperatorId: string; createdAt: Date }>>`
      SELECT DISTINCT ON ("targetOperatorId") "targetOperatorId", "createdAt"
      FROM operator_audit_events
      WHERE "targetOperatorId" IN (${Prisma.join(operators.map((operator) => operator.id))})
      ORDER BY "targetOperatorId", "createdAt" DESC
      LIMIT 100
    `;
    const latest = new Map(changes.map((change) => [change.targetOperatorId, change.createdAt]));
    return operators.map((operator) => ({
      ...operator,
      updatedAt: latest.get(operator.id) ?? operator.createdAt,
    }));
  });
}

export async function listOperatorAudit(
  operatorId?: string,
  options: { db?: PrismaClient } = {},
): Promise<OperatorAuditItem[]> {
  return withManagementErrors(async () => {
    const db = options.db ?? getRequiredPrismaClient();
    const where = operatorId ? { targetOperatorId: operatorId } : {};
    if (operatorId) {
      const target = await db.user.findFirst({
        where: { id: operatorId, accountKind: "ADMIN_OPERATOR" },
        select: { id: true },
      });
      if (!target) throw new OperatorManagementError("operator_not_found", 404);
    }
    return db.operatorAuditEvent.findMany({
      where,
      select: {
        id: true, actorUserId: true, targetOperatorId: true,
        action: true, outcome: true, createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: READ_LIMIT,
    });
  });
}
