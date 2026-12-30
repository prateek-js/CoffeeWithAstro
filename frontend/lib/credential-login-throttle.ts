import { createHmac } from "node:crypto";

import { Prisma } from "@/app/generated/prisma/client";
import type { prisma } from "@/lib/prisma";

export type LoginThrottleDb = Pick<typeof prisma, "$queryRaw" | "$executeRaw">;
export interface LoginThrottleOptions {
  db?: LoginThrottleDb;
  networkKey?: string;
  now?: Date;
}

export type CredentialNamespace = "integration-login:v1" | "admin-login:v1";
export type CredentialThrottleLogin =
  | { kind: "named"; canonicalLogin: string }
  | { kind: "legacy_named"; rawIdentity: string }
  | { kind: "unknown" };
export interface CredentialThrottleRequest {
  namespace: CredentialNamespace;
  identity: CredentialThrottleLogin;
  networkKey?: string;
}

interface Descriptor {
  key: string;
  limit: number;
  windowMs: number;
  lockMs: number;
}

const UNKNOWN_LOGIN_IDENTITY = "__unknown__";
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const NETWORK_WINDOW_MS = 60 * 1000;
const DEFAULT_THROTTLE_SECRET =
  "coffeewithastro-jwt-auth-secret-32-chars-minimum-length";

function boundedInteger(name: string, fallback: number, maximum: number): number {
  const parsed = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0
    ? Math.min(parsed, maximum)
    : fallback;
}

function throttleSecret(): string {
  return (
    process.env.INTEGRATION_LOGIN_THROTTLE_SECRET ||
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    DEFAULT_THROTTLE_SECRET
  );
}

export function safeCredentialLoginIdentity(login: string): string {
  return login.trim().toLowerCase().slice(0, 256);
}

export function normalizeOperatorLogin(input: string): string | null {
  const normalized = input.trim().toLowerCase();
  return normalized.length >= 3 &&
    normalized.length <= 64 &&
    /^[a-z0-9][a-z0-9._-]*$/.test(normalized)
    ? normalized
    : null;
}

export function isReservedLegacyOperatorLogin(normalizedLogin: string): boolean {
  const reserved = process.env.ADMIN_UI_USERNAME?.trim().toLowerCase();
  return Boolean(reserved && normalizedLogin.trim().toLowerCase() === reserved);
}

function hashedKey(namespace: CredentialNamespace, domain: "login" | "network", identity: string): string {
  return createHmac("sha256", throttleSecret())
    .update(`${namespace}:${domain}:${identity}`)
    .digest("hex");
}

function descriptors(request: CredentialThrottleRequest): Descriptor[] {
  const loginLockMs = boundedInteger("INTEGRATION_LOGIN_LOCKOUT_SECONDS", 60, 900) * 1000;
  const networkLockMs = boundedInteger("INTEGRATION_NETWORK_LOCKOUT_SECONDS", 30, 900) * 1000;
  const identity = request.identity.kind === "legacy_named"
    ? request.identity.rawIdentity
    : request.identity.kind === "named"
      ? safeCredentialLoginIdentity(request.identity.canonicalLogin)
      : UNKNOWN_LOGIN_IDENTITY;
  const result: Descriptor[] = [
    {
      key: hashedKey(request.namespace, "login", identity),
      limit: boundedInteger("INTEGRATION_LOGIN_FAILURE_LIMIT", 12, 1000),
      windowMs: LOGIN_WINDOW_MS,
      lockMs: loginLockMs,
    },
  ];
  const normalizedNetwork = request.networkKey?.trim();
  if (normalizedNetwork && normalizedNetwork.length <= 128) {
    result.push({
      key: hashedKey(request.namespace, "network", normalizedNetwork),
      limit: boundedInteger("INTEGRATION_NETWORK_FAILURE_LIMIT", 30, 1000),
      windowMs: NETWORK_WINDOW_MS,
      lockMs: networkLockMs,
    });
  }
  return result;
}

export function credentialLoginLockoutSeconds(): number {
  return boundedInteger("INTEGRATION_LOGIN_LOCKOUT_SECONDS", 60, 900);
}

export async function isCredentialLoginThrottled(
  db: LoginThrottleDb,
  request: CredentialThrottleRequest,
  moment: Date = new Date(),
): Promise<boolean> {
  const keys = descriptors(request).map((entry) => entry.key);
  const rows = await db.$queryRaw<Array<{ lockedUntil: Date | null }>>`
    SELECT "lockedUntil" FROM integration_login_throttles
    WHERE key IN (${Prisma.join(keys)}) AND "lockedUntil" > ${moment}
    LIMIT 1
  `;
  return rows.length > 0;
}

export async function recordCredentialLoginFailure(
  db: LoginThrottleDb,
  request: CredentialThrottleRequest,
  moment: Date = new Date(),
): Promise<void> {
  for (const descriptor of descriptors(request)) {
    const expiresAt = new Date(moment.getTime() + descriptor.windowMs);
    const lockedUntil = new Date(moment.getTime() + descriptor.lockMs);
    await db.$queryRaw`
      INSERT INTO integration_login_throttles
        (key, "failureCount", "windowStartedAt", "lockedUntil", "expiresAt", "updatedAt")
      VALUES
        (${descriptor.key}, 1, ${moment},
         CASE WHEN 1 >= ${descriptor.limit} THEN CAST(${lockedUntil} AS TIMESTAMPTZ(3)) ELSE NULL END,
         ${expiresAt}, ${moment})
      ON CONFLICT (key) DO UPDATE SET
        "failureCount" = CASE
          WHEN integration_login_throttles."expiresAt" <= ${moment} THEN 1
          ELSE integration_login_throttles."failureCount" + 1
        END,
        "windowStartedAt" = CASE
          WHEN integration_login_throttles."expiresAt" <= ${moment}
          THEN ${moment} ELSE integration_login_throttles."windowStartedAt"
        END,
        "lockedUntil" = CASE
          WHEN integration_login_throttles."expiresAt" <= ${moment}
            THEN CASE WHEN 1 >= ${descriptor.limit} THEN CAST(${lockedUntil} AS TIMESTAMPTZ(3)) ELSE NULL END
          WHEN integration_login_throttles."lockedUntil" > ${moment}
            THEN integration_login_throttles."lockedUntil"
          WHEN integration_login_throttles."failureCount" + 1 >= ${descriptor.limit}
            THEN CAST(${lockedUntil} AS TIMESTAMPTZ(3))
          ELSE NULL
        END,
        "expiresAt" = CASE
          WHEN integration_login_throttles."expiresAt" <= ${moment}
          THEN ${expiresAt} ELSE integration_login_throttles."expiresAt"
        END,
        "updatedAt" = ${moment}
    `;
  }
}

export async function pruneExpiredCredentialLoginThrottles(
  db: LoginThrottleDb,
  moment: Date,
): Promise<void> {
  // Only fully expired, unlocked rows are removed. No live lock may be
  // revived by accounting expiry, even after its throttle window ends.
  await db.$executeRaw`
    DELETE FROM integration_login_throttles
    WHERE "expiresAt" <= ${moment}
      AND ("lockedUntil" IS NULL OR "lockedUntil" <= ${moment})
  `;
}

export async function clearCredentialLoginThrottle(
  db: LoginThrottleDb,
  request: CredentialThrottleRequest,
): Promise<void> {
  const keys = descriptors(request).map((entry) => entry.key);
  await db.$executeRaw`
    DELETE FROM integration_login_throttles WHERE key IN (${Prisma.join(keys)})
  `;
}
