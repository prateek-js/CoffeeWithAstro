import { randomBytes } from "node:crypto";
import { compare, hash } from "bcryptjs";

import { prisma } from "@/lib/prisma";
import {
  clearIntegrationLoginThrottle,
  integrationLoginThrottled,
  pruneExpiredIntegrationLoginThrottles,
  recordIntegrationLoginFailure,
  safeLoginIdentity,
  type LoginThrottleOptions,
} from "@/lib/integration-login-throttle";

const BCRYPT_COST = 12;
const LOGIN_PATTERN = /^[a-z0-9][a-z0-9._-]*[a-z0-9]$/;

type LifecycleTransaction = Pick<
  typeof prisma,
  | "user"
  | "subscription"
  | "agentGrant"
  | "integrationAuditEvent"
  | "$queryRaw"
  | "$executeRaw"
>;

interface AuditInput {
  actorUserId: string;
  integrationUserId: string;
  grantId?: string;
  action: string;
}

function normalizeIntegrationLogin(login: string): string {
  const normalized = login.trim().toLowerCase();
  if (
    normalized.length < 3 ||
    normalized.length > 64 ||
    !LOGIN_PATTERN.test(normalized)
  ) {
    throw new Error("Integration login must be 3-64 lowercase login characters");
  }
  return normalized;
}

function temporaryPassword(): string {
  return randomBytes(32).toString("base64url");
}

async function recordAudit(
  tx: LifecycleTransaction,
  input: AuditInput,
): Promise<void> {
  await tx.integrationAuditEvent.create({
    data: {
      actorUserId: input.actorUserId,
      integrationUserId: input.integrationUserId,
      grantId: input.grantId ?? null,
      action: input.action,
      outcome: "SUCCESS",
    },
  });
}

function requireMatchedRow(count: number, message: string): void {
  if (count !== 1) {
    throw new Error(message);
  }
}

export async function provisionIntegration(
  actorUserId: string,
  input: { login: string; displayName: string },
): Promise<{
  id: string;
  login: string;
  temporaryPassword: string;
  tier: "PREMIUM";
}> {
  const login = normalizeIntegrationLogin(input.login);
  const displayName = input.displayName.trim();
  if (displayName.length < 1 || displayName.length > 120) {
    throw new Error("Integration display name must be 1-120 characters");
  }

  const existing = await prisma.user.findUnique({
    where: { integrationLogin: login },
    select: { id: true },
  });
  if (existing) {
    throw new Error("Integration login is already in use");
  }

  const password = temporaryPassword();
  const passwordHash = await hash(password, BCRYPT_COST);
  const email = `integration+${randomBytes(16).toString("hex")}@integrations.invalid`;

  const integration = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        accountKind: "INTEGRATION",
        credentialsVersion: 0,
        email,
        integrationLogin: login,
        name: displayName,
        passwordHash,
        role: "USER",
      },
      select: { id: true, integrationLogin: true },
    });
    await tx.subscription.create({
      data: {
        userId: user.id,
        tier: "PREMIUM",
        tokenBalance: 0,
        freeQuestionsUsed: 0,
      },
    });
    await recordAudit(tx, {
      actorUserId,
      integrationUserId: user.id,
      action: "integration.provisioned",
    });
    return user;
  });

  return {
    id: integration.id,
    login: integration.integrationLogin ?? login,
    temporaryPassword: password,
    tier: "PREMIUM",
  };
}

export const DUMMY_PASSWORD_HASH = "$2b$12$lRMVKA3i.Nhn1zCPNaiGdeRkHt3rBB1sy50MtJMKYCdn6RwPAX8RC";

type VerificationOptions = Omit<LoginThrottleOptions, "db"> & {
  /** Full Prisma client used only as a server/test dependency. */
  db?: typeof prisma;
};

export async function verifyIntegrationCredentials(
  login: string,
  password: string,
  options: VerificationOptions = {},
): Promise<{ id: string; credentialsVersion: number } | null> {
  const db = options.db ?? prisma;
  const moment = options.now ?? new Date();
  // Opportunistic pruning occurs on every real credential verification;
  // this is not a scheduler and works across independent instances.
  await pruneExpiredIntegrationLoginThrottles(db, moment);
  const identity = safeLoginIdentity(login);
  let normalized: string | null = null;
  try {
    normalized = normalizeIntegrationLogin(login);
  } catch {
    // Malformed and unknown logins still receive throttle + dummy-bcrypt work.
  }

  const user = normalized
    ? await db.user.findUnique({
        where: { integrationLogin: normalized },
        select: {
          id: true,
          accountKind: true,
          credentialsVersion: true,
          disabledAt: true,
          passwordHash: true,
        },
      })
    : null;
  const eligible = Boolean(
    user &&
      user.accountKind === "INTEGRATION" &&
      user.disabledAt === null &&
      user.passwordHash,
  );
  const locked = await integrationLoginThrottled(
    db,
    identity,
    moment,
    options.networkKey,
    eligible,
  );
  let matches = false;
  try {
    matches = await compare(
      password,
      eligible && user?.passwordHash ? user.passwordHash : DUMMY_PASSWORD_HASH,
    );
  } catch {
    matches = false;
  }

  if (locked) return null;
  if (!eligible || !matches || !user) {
    await recordIntegrationLoginFailure(db, identity, moment, options.networkKey, eligible);
    return null;
  }

  // bcrypt yields while a reset can atomically rotate both hash and version.
  // Claim success only if the exact credentials we checked are still current.
  const current = await db.user.findUnique({
    where: { id: user.id },
    select: {
      accountKind: true,
      credentialsVersion: true,
      disabledAt: true,
      passwordHash: true,
    },
  });
  if (
    !current ||
    current.accountKind !== "INTEGRATION" ||
    current.disabledAt !== null ||
    current.passwordHash !== user.passwordHash ||
    current.credentialsVersion !== user.credentialsVersion
  ) {
    return null;
  }
  if (await integrationLoginThrottled(db, identity, moment, options.networkKey, eligible)) {
    return null;
  }
  await clearIntegrationLoginThrottle(db, identity, options.networkKey);
  return { id: user.id, credentialsVersion: current.credentialsVersion };
}

export async function resetIntegrationPassword(
  actorUserId: string,
  integrationId: string,
): Promise<{ temporaryPassword: string }> {
  const password = temporaryPassword();
  const passwordHash = await hash(password, BCRYPT_COST);

  await prisma.$transaction(async (tx) => {
    const updated = await tx.user.updateMany({
      where: { id: integrationId, accountKind: "INTEGRATION" },
      data: {
        credentialsVersion: { increment: 1 },
        passwordHash,
      },
    });
    requireMatchedRow(updated.count, "Integration account not found");
    const integration = await tx.user.findUnique({
      where: { id: integrationId },
      select: { integrationLogin: true },
    });
    if (integration?.integrationLogin) {
      await clearIntegrationLoginThrottle(
        tx,
        safeLoginIdentity(integration.integrationLogin),
      );
    }
    await recordAudit(tx, {
      actorUserId,
      integrationUserId: integrationId,
      action: "integration.password_reset",
    });
  });

  return { temporaryPassword: password };
}

export async function setIntegrationDisabled(
  actorUserId: string,
  integrationId: string,
  disabled: boolean,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const disabledAt = disabled ? new Date() : null;
    const updated = await tx.user.updateMany({
      where: { id: integrationId, accountKind: "INTEGRATION" },
      data: { disabledAt },
    });
    requireMatchedRow(updated.count, "Integration account not found");

    if (disabled && disabledAt) {
      await tx.agentGrant.updateMany({
        where: { userId: integrationId, revokedAt: null },
        data: { revokedAt: disabledAt },
      });
    }
    await recordAudit(tx, {
      actorUserId,
      integrationUserId: integrationId,
      action: disabled ? "integration.disabled" : "integration.enabled",
    });
  });
}

export async function revokeIntegrationGrant(
  actorUserId: string,
  integrationId: string,
  grantId: string,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const revoked = await tx.agentGrant.updateMany({
      where: {
        id: grantId,
        userId: integrationId,
        user: { accountKind: "INTEGRATION" },
      },
      data: { revokedAt: new Date() },
    });
    requireMatchedRow(revoked.count, "Integration grant not found");
    await recordAudit(tx, {
      actorUserId,
      integrationUserId: integrationId,
      grantId,
      action: "integration.grant_revoked",
    });
  });
}

export async function deleteIntegrationAccount(
  actorUserId: string,
  integrationId: string,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const deleted = await tx.user.deleteMany({
      where: { id: integrationId, accountKind: "INTEGRATION" },
    });
    requireMatchedRow(deleted.count, "Integration account not found");
    await recordAudit(tx, {
      actorUserId,
      integrationUserId: integrationId,
      action: "integration.deleted",
    });
  });
}
