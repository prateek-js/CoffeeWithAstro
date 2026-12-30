import { Prisma, PrismaClient } from "@/app/generated/prisma/client";
import { compare } from "bcryptjs";

import {
  getAdminUiSessionCookie,
  isAdminUiSessionValid,
} from "./admin-auth";
import { decodeAdminUiSessionToken, hasManagedOperatorTokenMarker } from "./admin-ui-session";
import { getRequiredPrismaClient } from "./prisma";
import {
  clearCredentialLoginThrottle,
  isCredentialLoginThrottled,
  isReservedLegacyOperatorLogin,
  normalizeOperatorLogin,
  pruneExpiredCredentialLoginThrottles,
  recordCredentialLoginFailure,
  type CredentialThrottleRequest,
} from "./credential-login-throttle";
import { DUMMY_PASSWORD_HASH } from "./integration-accounts";
import {
  OperatorManagementError,
  withManagementErrors,
} from "./operator-accounts";
import { ensureEnvironmentOperator } from "./environment-operator";
import {
  readEnvironmentOperatorConfig,
  verifyEnvironmentOperatorHash,
  verifyEnvironmentOperatorPassword,
  environmentOperatorLogin,
} from "./operator-environment";
import { ENVIRONMENT_OPERATOR_EMAIL } from "./operator-types";
import type {
  EnvironmentOperatorPrincipal,
  ManagedOperatorPrincipal,
  OperatorAccessResult,
} from "./operator-types";

const OPERATOR_SELECT = {
  id: true, email: true,
  role: true,
  accountKind: true,
  operatorLogin: true,
  operatorPasswordHash: true,
  operatorCredentialsVersion: true,
  operatorDisabledAt: true,
  disabledAt: true,
} as const satisfies Prisma.UserSelect;

type OperatorRow = Prisma.UserGetPayload<{ select: typeof OPERATOR_SELECT }>;

function usableOperator(row: OperatorRow | null): boolean {
  if (
    !row ||
    row.email === ENVIRONMENT_OPERATOR_EMAIL ||
    row.role !== "ADMIN" ||
    row.accountKind !== "ADMIN_OPERATOR" ||
    !row.operatorLogin ||
    !row.operatorPasswordHash ||
    row.disabledAt !== null ||
    row.operatorDisabledAt !== null
  ) {
    return false;
  }
  // A newly configured legacy username can never repurpose an already issued
  // managed operator identity. The legacy Google path is a different claim type.
  return !isReservedLegacyOperatorLogin(row.operatorLogin);
}

export interface OperatorPrincipalOptions {
  /** Server-only dependencies used by deterministic tests. */
  db?: PrismaClient;
  cookieToken?: string | null;
}

export async function getOperatorPrincipal(
  options: OperatorPrincipalOptions = {},
): Promise<OperatorAccessResult> {
  return withManagementErrors(async () => {
    const cookieToken = options.cookieToken !== undefined
      ? options.cookieToken
      : await getAdminUiSessionCookie();

    // An unverified marker only chooses this branch. It never authorizes the
    // actor: managed claims must still verify signature, expiry, type and DB.
    if (hasManagedOperatorTokenMarker(cookieToken)) {
      const claims = await decodeAdminUiSessionToken(cookieToken);
      if (claims?.kind === "ENVIRONMENT_ADMIN") {
        const config = readEnvironmentOperatorConfig();
        const db = options.db ?? getRequiredPrismaClient();
        if (!config) return { status: "unauthenticated" };
        const row = await db.user.findFirst({
          where: { id: claims.userId, email: ENVIRONMENT_OPERATOR_EMAIL, accountKind: "ADMIN_OPERATOR" },
          select: OPERATOR_SELECT,
        });
        if (
          !row || row.id !== claims.userId || row.email !== ENVIRONMENT_OPERATOR_EMAIL ||
          row.role !== "ADMIN" || row.accountKind !== "ADMIN_OPERATOR" ||
          row.operatorLogin !== config.login || !row.operatorPasswordHash ||
          row.disabledAt !== null || row.operatorDisabledAt !== null ||
          row.operatorCredentialsVersion !== claims.operatorCredentialsVersion ||
          row.operatorCredentialsVersion !== config.version ||
          !(await verifyEnvironmentOperatorHash(row.operatorPasswordHash))
        ) {
          return { status: "unauthenticated" };
        }
        return {
          status: "authorized",
          principal: {
            id: row.id, role: "ADMIN", kind: "ENVIRONMENT_ADMIN",
            credentialsVersion: row.operatorCredentialsVersion,
          },
        };
      }
      if (claims?.kind !== "MANAGED_OPERATOR") {
        return { status: "unauthenticated" };
      }
      const db = options.db ?? getRequiredPrismaClient();
      const row = await db.user.findFirst({
        where: { id: claims.userId, accountKind: "ADMIN_OPERATOR" },
        select: OPERATOR_SELECT,
      });
      if (
        !usableOperator(row) ||
        !row ||
        row.id !== claims.userId ||
        row.operatorCredentialsVersion !== claims.operatorCredentialsVersion
      ) {
        return { status: "unauthenticated" };
      }
      return {
        status: "authorized",
        principal: {
          id: row.id,
          role: "ADMIN",
          kind: "MANAGED_OPERATOR",
          credentialsVersion: row.operatorCredentialsVersion,
        },
      };
    }

    // Preserve the established legacy order: Google identity/role first,
    // then the signed admin-UI password session. Missing cookies still fail.
    const { auth } = await import("@/auth");
    const session = await auth();
    if (!session?.user?.id) return { status: "unauthenticated" };
    if (session.user.role !== "ADMIN") return { status: "forbidden" };
    if (!(await isAdminUiSessionValid(cookieToken))) {
      return { status: "unauthenticated" };
    }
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
}

export interface OperatorLoginOptions {
  /** Server-side test/race injection; not accepted from an HTTP body. */
  db?: PrismaClient;
  now?: Date;
  /** Only the trusted append-style proxy helper supplies this. */
  networkKey?: string;
}

export async function verifyEnvironmentOperatorCredentials(
  login: string,
  password: string,
  options: OperatorLoginOptions = {},
): Promise<EnvironmentOperatorPrincipal | null> {
  return withManagementErrors(async () => {
    const config = readEnvironmentOperatorConfig();
    const normalized = normalizeOperatorLogin(login);
    if (!config || normalized !== config.login) return null;
    const db = options.db ?? getRequiredPrismaClient();
    const moment = options.now ?? new Date();
    await pruneExpiredCredentialLoginThrottles(db, moment);
    const request: CredentialThrottleRequest = {
      namespace: "admin-login:v1",
      identity: { kind: "named", canonicalLogin: config.login },
      networkKey: options.networkKey,
    };
    let locked = await isCredentialLoginThrottled(db, request, moment);
    const matches = verifyEnvironmentOperatorPassword(password);
    await compare(password, DUMMY_PASSWORD_HASH).catch(() => false);
    if (locked) throw new OperatorManagementError("throttled", 429);
    if (!matches) {
      await recordCredentialLoginFailure(db, request, moment);
      if (await isCredentialLoginThrottled(db, request, moment)) {
        throw new OperatorManagementError("throttled", 429);
      }
      return null;
    }
    const principal = await ensureEnvironmentOperator({ db });
    if (!principal) return null;
    locked = await isCredentialLoginThrottled(db, request, moment);
    if (locked) throw new OperatorManagementError("throttled", 429);
    await clearCredentialLoginThrottle(db, request);
    return principal;
  });
}

export async function verifyOperatorCredentials(
  login: string,
  password: string,
  options: OperatorLoginOptions = {},
): Promise<ManagedOperatorPrincipal | EnvironmentOperatorPrincipal | null> {
  return withManagementErrors(async () => {
    const normalized = normalizeOperatorLogin(login);
    // This helper must never become a fallback into the legacy bootstrap.
    if (normalized && isReservedLegacyOperatorLogin(normalized)) return null;
    if (normalized && normalized === environmentOperatorLogin()) {
      return verifyEnvironmentOperatorCredentials(login, password, options);
    }
    const db = options.db ?? getRequiredPrismaClient();
    const moment = options.now ?? new Date();
    await pruneExpiredCredentialLoginThrottles(db, moment);

    const user = normalized
      ? await db.user.findUnique({
          where: { operatorLogin: normalized },
          select: OPERATOR_SELECT,
        })
      : null;
    const eligible = usableOperator(user);
    const request: CredentialThrottleRequest = {
      namespace: "admin-login:v1",
      identity: eligible && user?.operatorLogin
        ? { kind: "named", canonicalLogin: user.operatorLogin }
        : { kind: "unknown" },
      networkKey: options.networkKey,
    };
    let alreadyLocked = await isCredentialLoginThrottled(db, request, moment);
    let matches = false;
    try {
      matches = await compare(
        password,
        eligible && user?.operatorPasswordHash
          ? user.operatorPasswordHash
          : DUMMY_PASSWORD_HASH,
      );
    } catch {
      matches = false;
    }

    if (alreadyLocked) throw new OperatorManagementError("throttled", 429);
    if (!eligible || !user || !matches) {
      await recordCredentialLoginFailure(db, request, moment);
      if (await isCredentialLoginThrottled(db, request, moment)) {
        throw new OperatorManagementError("throttled", 429);
      }
      return null;
    }

    // bcrypt yields while a reset/disable can commit. Bind success to the
    // exact hash, login and credentials version that we actually verified.
    const current = await db.user.findUnique({
      where: { id: user.id },
      select: OPERATOR_SELECT,
    });
    if (
      !usableOperator(current) ||
      !current ||
      current.id !== user.id ||
      current.operatorLogin !== user.operatorLogin ||
      current.operatorPasswordHash !== user.operatorPasswordHash ||
      current.operatorCredentialsVersion !== user.operatorCredentialsVersion
    ) {
      return null;
    }
    alreadyLocked = await isCredentialLoginThrottled(db, request, moment);
    if (alreadyLocked) throw new OperatorManagementError("throttled", 429);

    await clearCredentialLoginThrottle(db, request);
    return {
      id: current.id,
      role: "ADMIN",
      kind: "MANAGED_OPERATOR",
      credentialsVersion: current.operatorCredentialsVersion,
    };
  });
}
