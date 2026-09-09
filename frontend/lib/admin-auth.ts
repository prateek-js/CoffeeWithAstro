/**
 * Admin-UI credential verification + session issuance (Task 44).
 *
 * This is a SECOND, app-internal credential layer on top of the existing
 * ADMIN-role gate (Task 17/41): a dedicated admin username + password,
 * configured via env (`ADMIN_UI_USERNAME` / `ADMIN_UI_PASSWORD_HASH` — the
 * password is stored as a bcrypt hash, never plaintext), that gates ALL
 * `/admin` pages and ALL `/api/admin/*` proxy routes.
 *
 * Layering semantics (Task 44 acceptance criteria):
 * - Non-password access is denied even for a valid ADMIN-role Google
 *   session (the admin-UI session cookie is required on top of the role).
 * - Password access is impossible without the ADMIN role: both the
 *   `/admin/login` page and `POST /api/admin/login` still require an
 *   authenticated ADMIN-role session before credentials are checked.
 *
 * The admin-UI session is deliberately distinct from the Google-OAuth
 * session: a short-lived HS256 JWT (signed with `ADMIN_UI_SESSION_SECRET`
 * or, if unset, `AUTH_SECRET`) carrying an `admin-ui` scope claim, stored
 * in its own httpOnly cookie. Auth.js's session cookie is never read by
 * this module, and FastAPI never sees this token.
 *
 * Failed-attempt rate limiting (Task 44: "basic counter/lockout"; BUG-006):
 * a per-username failure counter with a sliding window, backed by the
 * `admin_login_failures` table so the count is SHARED across Vercel
 * serverless instances (the original in-process `Map` reset per instance,
 * making the effective lockout far weaker than MAX_FAILED_ATTEMPTS). After
 * MAX_FAILED_ATTEMPTS failures within the window, verification is locked
 * for LOCKOUT_MS even for the correct password. The upsert/increment is
 * near-atomic; a lockout counter does not need exact counts.
 */

import { prisma } from "@/lib/prisma";

import { ADMIN_UI_COOKIE_NAME } from "./admin-ui-session";

/**
 * bcryptjs is imported lazily inside verifyAdminCredentials. Note: this file
 * is NOT edge-safe (bcryptjs is Node-only) — edge middleware must import
 * from `./admin-ui-session` instead, which holds the JWT-only session path.
 */
async function bcryptCompare(
  submitted: string,
  hash: string,
): Promise<boolean> {
  const { compare } = await import("bcryptjs");
  return compare(submitted, hash);
}

// ---------------------------------------------------------------------------
// Rate limiting (DB-backed counter/lockout — shared across instances, BUG-006)
// ---------------------------------------------------------------------------

const MAX_FAILED_ATTEMPTS = 5;
const FAILURE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes lock once tripped

function failureKey(username: string): string {
  return username.trim().toLowerCase();
}

/**
 * True when the key is locked, or when its failure window has expired (in
 * which case the stale row is deleted on the spot).
 */
async function isLocked(key: string, now: Date): Promise<boolean> {
  const record = await prisma.adminLoginFailure.findUnique({
    where: { username: key },
  });
  if (!record) return false;
  if (record.lockedUntil && record.lockedUntil > now) return true;
  if (now.getTime() - record.windowStart.getTime() > FAILURE_WINDOW_MS) {
    await prisma.adminLoginFailure.delete({ where: { username: key } });
  }
  return false;
}

/**
 * Records one failure inside the sliding window and trips the lockout once
 * MAX_FAILED_ATTEMPTS is reached. `create`-or-reset then `increment`
 * preserves the semantics of the original in-memory version: a failure
 * after the window expired starts a fresh window at 1.
 */
async function recordFailure(key: string, now: Date): Promise<void> {
  const record = await prisma.adminLoginFailure.upsert({
    where: { username: key },
    create: { username: key, count: 1, windowStart: now, lockedUntil: null },
    update: {},
  });

  const windowExpired = now.getTime() - record.windowStart.getTime() > FAILURE_WINDOW_MS;
  const count = windowExpired ? 1 : record.count + 1;

  await prisma.adminLoginFailure.update({
    where: { username: key },
    data: {
      count,
      windowStart: windowExpired ? now : record.windowStart,
      lockedUntil: count >= MAX_FAILED_ATTEMPTS ? new Date(now.getTime() + LOCKOUT_MS) : null,
    },
  });
}

async function clearFailures(key: string): Promise<void> {
  await prisma.adminLoginFailure.deleteMany({ where: { username: key } });
}

/** Test-only escape hatch: clear the shared rate-limit state. */
export async function __resetAdminUiRateLimitForTests(): Promise<void> {
  await prisma.adminLoginFailure.deleteMany({});
}

/**
 * Constant-time string equality, using the Web Crypto digest (available in
 * both the Edge middleware runtime and Node) — hashing both sides first
 * makes lengths uniform before comparison, so no length leak. Comparison
 * is done byte-by-byte without early exit.
 */
async function constantTimeEqual(a: string, b: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [da, db] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(a)),
    crypto.subtle.digest("SHA-256", encoder.encode(b)),
  ]);
  const va = new Uint8Array(da);
  const vb = new Uint8Array(db);
  let diff = 0;
  for (let i = 0; i < va.length; i += 1) {
    diff |= va[i] ^ vb[i];
  }
  return diff === 0;
}

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

export type AdminUiConfigError = "missing_username" | "missing_hash" | "bad_hash";

/**
 * Reads the admin-UI credential configuration. Returns the config or a
 * named error so callers can distinguish "not configured" (fail closed)
 * from runtime verification failures.
 */
export function getAdminUiCredentials():
  | { username: string; passwordHash: string }
  | { error: AdminUiConfigError } {
  const username = process.env.ADMIN_UI_USERNAME?.trim();
  const passwordHash = process.env.ADMIN_UI_PASSWORD_HASH?.trim();

  if (!username) return { error: "missing_username" };
  if (!passwordHash) return { error: "missing_hash" };
  // bcrypt hashes are always 60 chars ($2a$/$2b$/$2y$ + 53). A malformed
  // hash fails closed rather than throwing inside bcrypt's compare.
  if (!/^\$2[aby]\$/.test(passwordHash)) return { error: "bad_hash" };

  return { username, passwordHash };
}

// ---------------------------------------------------------------------------
// Credential verification
// ---------------------------------------------------------------------------

export type VerifyResult =
  | { ok: true }
  | {
      ok: false;
      reason: "locked" | "invalid_credentials" | "not_configured";
    };

/**
 * Verifies the submitted username/password against the configured
 * credentials. Lockout is checked FIRST so a locked account is rejected
 * without even a bcrypt comparison (no oracle, no CPU burn).
 *
 * Both checks run unconditionally: the username comparison is constant-time
 * (hashed digest + XOR accumulate) and the bcrypt comparison runs against
 * the real configured hash regardless of whether the username matched, so
 * the timing profile is uniform and leaks neither the correct username nor
 * the correct password length.
 */
export async function verifyAdminCredentials(
  submittedUsername: string,
  submittedPassword: string,
): Promise<VerifyResult> {
  const config = getAdminUiCredentials();
  if ("error" in config) {
    return { ok: false, reason: "not_configured" };
  }

  const key = failureKey(submittedUsername);
  const now = new Date();
  if (await isLocked(key, now)) {
    return { ok: false, reason: "locked" };
  }

  const usernameMatches = await constantTimeEqual(submittedUsername, config.username);
  const passwordMatches = await bcryptCompare(submittedPassword, config.passwordHash);

  if (usernameMatches && passwordMatches) {
    await clearFailures(key);
    return { ok: true };
  }

  await recordFailure(key, now);
  const record = await prisma.adminLoginFailure.findUnique({
    where: { username: key },
  });
  if (record?.lockedUntil && record.lockedUntil > now) {
    return { ok: false, reason: "locked" };
  }
  return { ok: false, reason: "invalid_credentials" };
}

// ---------------------------------------------------------------------------
// Admin-UI session (JWT in a dedicated httpOnly cookie)
// ---------------------------------------------------------------------------

export type AdminUiSessionError = "no_cookie" | "invalid_or_expired" | "unconfigured_secret";

export {
  ADMIN_UI_COOKIE_NAME,
  ADMIN_UI_SESSION_TTL_SECONDS,
  createAdminUiSessionToken,
  isAdminUiSessionValid,
  verifyAdminUiSessionToken,
} from "./admin-ui-session";

/**
 * Convenience for route handlers / server components that run in the Node
 * runtime: reads the admin-UI session cookie via `next/headers`. Kept as a
 * dynamic import so this module itself stays importable from the edge
 * middleware (which cannot use `next/headers`'s async `cookies()` API).
 */
export async function getAdminUiSessionCookie(): Promise<string | null> {
  const { cookies } = await import("next/headers");
  const store = await cookies();
  return store.get(ADMIN_UI_COOKIE_NAME)?.value ?? null;
}

/** Cookie options for the admin-UI session (set on login, cleared on logout). */
export function adminUiCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  };
}
