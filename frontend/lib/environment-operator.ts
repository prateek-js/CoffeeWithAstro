import { compare, hash } from "bcryptjs";

import { Prisma, PrismaClient } from "@/app/generated/prisma/client";
import {
  isValidEnvironmentOperatorCredentialVersion,
  readEnvironmentOperatorConfig,
} from "./operator-environment";
export { environmentOperatorLogin } from "./operator-environment";
import { OperatorManagementError, withManagementErrors } from "./operator-accounts";
import { ENVIRONMENT_OPERATOR_EMAIL } from "./operator-types";
import type { EnvironmentOperatorPrincipal } from "./operator-types";
import { getRequiredPrismaClient } from "./prisma";

const BCRYPT_COST = 12;
const ROOT_SELECT = {
  id: true, email: true, role: true, accountKind: true, operatorLogin: true,
  operatorPasswordHash: true, operatorCredentialsVersion: true,
  disabledAt: true, operatorDisabledAt: true,
} as const satisfies Prisma.UserSelect;

type RootBootstrapIssue =
  | "identity_conflict"
  | "identity_disabled"
  | "login_collision"
  | "stale_revision"
  | "credentials_mismatch"
  | "bootstrap_unavailable";

export class EnvironmentOperatorBootstrapError extends OperatorManagementError {
  constructor(public readonly bootstrapIssue: RootBootstrapIssue = "bootstrap_unavailable") {
    super("operator_unavailable", 503);
    this.name = "EnvironmentOperatorBootstrapError";
  }
}

function unavailable(issue: RootBootstrapIssue = "bootstrap_unavailable"): never {
  throw new EnvironmentOperatorBootstrapError(issue);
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
  return withManagementErrors(async () => {
    const config = readEnvironmentOperatorConfig();
    if (!config) return null;
    const db = options.db ?? getRequiredPrismaClient();
    return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('environment-operator-bootstrap:v1'))::text AS locked`;
    const current = await tx.user.findUnique({
      where: { email: ENVIRONMENT_OPERATOR_EMAIL }, select: ROOT_SELECT,
    });
    if (!current) {
      const collision = await tx.user.findUnique({
        where: { operatorLogin: config.login }, select: { id: true },
      });
      if (collision) unavailable("login_collision");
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
      !isValidEnvironmentOperatorCredentialVersion(current.operatorCredentialsVersion) ||
      current.email !== ENVIRONMENT_OPERATOR_EMAIL ||
      current.accountKind !== "ADMIN_OPERATOR" || current.role !== "ADMIN" ||
      current.operatorLogin !== config.login || !current.operatorPasswordHash
    ) unavailable("identity_conflict");
    if (current.disabledAt !== null || current.operatorDisabledAt !== null) {
      unavailable("identity_disabled");
    }
    if (config.version < current.operatorCredentialsVersion) unavailable("stale_revision");

    const matches = await compare(config.password, current.operatorPasswordHash);
    const version = current.operatorCredentialsVersion;
    if (config.version === version && !matches) unavailable("credentials_mismatch");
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
    });
  });
}
