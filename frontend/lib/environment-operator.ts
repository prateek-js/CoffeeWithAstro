import { compare, hash } from "bcryptjs";

import { Prisma, PrismaClient } from "@/app/generated/prisma/client";
import { isReservedLegacyOperatorLogin, normalizeOperatorLogin } from "./credential-login-throttle";
import { OperatorManagementError, withManagementErrors } from "./operator-accounts";
import { ENVIRONMENT_OPERATOR_EMAIL } from "./operator-types";
import type { EnvironmentOperatorPrincipal } from "./operator-types";
import { getRequiredPrismaClient } from "./prisma";

const BCRYPT_COST = 12;
const MAX_REVISION = 2_147_483_647;

type Config = { login: string; password: string; version: number };
const ROOT_SELECT = {
  id: true, email: true, role: true, accountKind: true, operatorLogin: true,
  operatorPasswordHash: true, operatorCredentialsVersion: true,
  disabledAt: true, operatorDisabledAt: true,
} as const satisfies Prisma.UserSelect;

function unavailable(): never {
  throw new OperatorManagementError("operator_unavailable", 503);
}

export function environmentOperatorLogin(): string | null {
  const raw = process.env.ADMIN_OPERATOR_LOGIN;
  if (!raw?.trim()) {
    if (process.env.ADMIN_OPERATOR_PASSWORD?.trim()) unavailable();
    return null;
  }
  const login = normalizeOperatorLogin(raw);
  if (!login || isReservedLegacyOperatorLogin(login)) unavailable();
  return login;
}

function readConfig(): Config | null {
  const rawLogin = process.env.ADMIN_OPERATOR_LOGIN;
  const password = process.env.ADMIN_OPERATOR_PASSWORD;
  const hasLogin = Boolean(rawLogin?.trim());
  const hasPassword = typeof password === "string" && password.trim().length > 0;
  if (!hasLogin && !hasPassword) {
    if (rawLogin?.trim() || password?.trim()) unavailable();
    return null;
  }
  if (!hasLogin || !hasPassword || typeof password !== "string") unavailable();
  const login = environmentOperatorLogin();
  if (!login) unavailable();
  const passwordBytes = Buffer.byteLength(password, "utf8");
  const revisionText = process.env.ADMIN_OPERATOR_CREDENTIALS_VERSION?.trim() || "1";
  const revision = Number(revisionText);
  if (
    passwordBytes < 16 || passwordBytes > 72 ||
    !/^[1-9]\d*$/.test(revisionText) || !Number.isSafeInteger(revision) ||
    revision < 1 || revision > MAX_REVISION
  ) unavailable();
  return { login, password, version: revision };
}

function principal(id: string, version: number): EnvironmentOperatorPrincipal {
  return { id, role: "ADMIN", kind: "ENVIRONMENT_ADMIN", credentialsVersion: version };
}

/**
 * Bootstrap only the internal environment administrator from trusted server
 * configuration. Never convert or replace a personal, integration, Google or
 * separately provisioned operator identity.
 */
export async function ensureEnvironmentOperator(
  options: { db?: PrismaClient } = {},
): Promise<EnvironmentOperatorPrincipal | null> {
  const config = readConfig();
  if (!config) return null;
  const db = options.db ?? getRequiredPrismaClient();
  return withManagementErrors(() => db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('environment-operator-bootstrap:v1'))::text AS locked`;
    const current = await tx.user.findUnique({
      where: { email: ENVIRONMENT_OPERATOR_EMAIL }, select: ROOT_SELECT,
    });
    if (!current) {
      const collision = await tx.user.findUnique({
        where: { operatorLogin: config.login }, select: { id: true },
      });
      if (collision) unavailable();
      const created = await tx.user.create({
        data: {
          email: ENVIRONMENT_OPERATOR_EMAIL,
          name: "Environment administrator",
          role: "ADMIN", accountKind: "ADMIN_OPERATOR",
          operatorLogin: config.login,
          operatorPasswordHash: await hash(config.password, BCRYPT_COST),
          operatorCredentialsVersion: config.version,
          operatorDisabledAt: null, disabledAt: null,
        },
        select: { id: true, operatorLogin: true, operatorCredentialsVersion: true },
      });
      if (created.operatorLogin !== config.login || created.operatorCredentialsVersion !== config.version) {
        unavailable();
      }
      await tx.operatorAuditEvent.create({
        data: {
          actorUserId: created.id, targetOperatorId: created.id,
          action: "operator.environment_initialized", outcome: "SUCCESS",
        },
      });
      return principal(created.id, config.version);
    }

    if (
      current.email !== ENVIRONMENT_OPERATOR_EMAIL ||
      current.accountKind !== "ADMIN_OPERATOR" || current.role !== "ADMIN" ||
      current.operatorLogin !== config.login || !current.operatorPasswordHash ||
      current.disabledAt !== null || current.operatorDisabledAt !== null ||
      config.version < current.operatorCredentialsVersion
    ) unavailable();

    const matches = await compare(config.password, current.operatorPasswordHash);
    const version = current.operatorCredentialsVersion;
    if (config.version === version && !matches) unavailable();
    if (config.version === version) return principal(current.id, version);

    const changed = await tx.user.updateMany({
      where: { id: current.id, operatorCredentialsVersion: version },
      data: {
        operatorPasswordHash: await hash(config.password, BCRYPT_COST),
        operatorCredentialsVersion: config.version,
      },
    });
    if (changed.count !== 1) unavailable();
    await tx.operatorAuditEvent.create({
      data: {
        actorUserId: current.id, targetOperatorId: current.id,
        action: "operator.credentials_synchronized", outcome: "SUCCESS",
      },
    });
    return principal(current.id, config.version);
  }));
}
