import { createHmac } from "node:crypto";
import { isIP } from "node:net";

import { Prisma } from "@/app/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export type LoginThrottleDb = Pick<typeof prisma, "$queryRaw" | "$executeRaw">;
export interface LoginThrottleOptions {
  /** Server-side dependency injection; never accepted as a form field. */
  db?: LoginThrottleDb;
  /** Server-derived trusted network identity, not a client-body override. */
  networkKey?: string;
  /** Deterministic clock used by the focused lifecycle/concurrency suite. */
  now?: Date;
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

function hashedKey(domain: "login" | "network", identity: string): string {
  return createHmac("sha256", throttleSecret())
    .update(`integration-login:v1:${domain}:${identity}`)
    .digest("hex");
}

export function safeLoginIdentity(login: string): string {
  return login.trim().toLowerCase().slice(0, 256);
}

function descriptors(
  identity: string,
  networkKey?: string,
  knownIntegration = true,
): Descriptor[] {
  const loginLockMs = boundedInteger("INTEGRATION_LOGIN_LOCKOUT_SECONDS", 60, 900) * 1000;
  const networkLockMs = boundedInteger("INTEGRATION_NETWORK_LOCKOUT_SECONDS", 30, 900) * 1000;
  const result: Descriptor[] = [
    {
      key: hashedKey(
        "login",
        knownIntegration ? identity : UNKNOWN_LOGIN_IDENTITY,
      ),
      limit: boundedInteger("INTEGRATION_LOGIN_FAILURE_LIMIT", 12, 1000),
      windowMs: LOGIN_WINDOW_MS,
      lockMs: loginLockMs,
    },
  ];
  const normalizedNetwork = networkKey?.trim();
  if (normalizedNetwork && normalizedNetwork.length <= 128) {
    result.push({
      key: hashedKey("network", normalizedNetwork),
      limit: boundedInteger("INTEGRATION_NETWORK_FAILURE_LIMIT", 30, 1000),
      windowMs: NETWORK_WINDOW_MS,
      lockMs: networkLockMs,
    });
  }
  return result;
}

export async function integrationLoginThrottled(
  db: LoginThrottleDb,
  identity: string,
  moment: Date,
  networkKey?: string,
  knownIntegration = true,
): Promise<boolean> {
  const keys = descriptors(identity, networkKey, knownIntegration).map((entry) => entry.key);
  const rows = await db.$queryRaw<Array<{ lockedUntil: Date | null }>>`
    SELECT "lockedUntil" FROM integration_login_throttles
    WHERE key IN (${Prisma.join(keys)}) AND "lockedUntil" > ${moment}
    LIMIT 1
  `;
  return rows.length > 0;
}

export async function recordIntegrationLoginFailure(
  db: LoginThrottleDb,
  identity: string,
  moment: Date,
  networkKey?: string,
  knownIntegration = true,
): Promise<void> {
  // Each INSERT/upsert is one PostgreSQL statement and therefore atomic under
  // concurrent instances. Active locks are never extended by more failures;
  // an expired window starts again at count one.
  for (const descriptor of descriptors(identity, networkKey, knownIntegration)) {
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

export async function pruneExpiredIntegrationLoginThrottles(
  db: LoginThrottleDb,
  moment: Date,
): Promise<void> {
  // One indexed, concurrency-safe delete on the real credential path. A row
  // is reusable only after BOTH its accounting window and any lock expire;
  // cleanup must never erase a live lock whose window ended earlier.
  await db.$executeRaw`
    DELETE FROM integration_login_throttles
    WHERE "expiresAt" <= ${moment}
      AND ("lockedUntil" IS NULL OR "lockedUntil" <= ${moment})
  `;
}

export async function clearIntegrationLoginThrottle(
  db: LoginThrottleDb,
  identity: string,
  networkKey?: string,
): Promise<void> {
  const keys = descriptors(identity, networkKey).map((entry) => entry.key);
  await db.$executeRaw`
    DELETE FROM integration_login_throttles WHERE key IN (${Prisma.join(keys)})
  `;
}

export function trustedIntegrationNetworkKey(request?: Request): string | undefined {
  // Next Request has no portable remote socket address. Only honor a proxy
  // header when deployment explicitly declares a trusted append-style proxy.
  // The right-most hop is used so a client's spoofed left-most value is ignored.
  if (process.env.INTEGRATION_AUTH_TRUST_PROXY !== "true" || !request) {
    return undefined;
  }
  const forwarded = request.headers.get("x-forwarded-for");
  const candidate = forwarded?.split(",").at(-1)?.trim();
  return candidate && isIP(candidate) ? candidate : undefined;
}

export { prisma as defaultLoginThrottleDb };
