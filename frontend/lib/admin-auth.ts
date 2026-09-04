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
 * Failed-attempt rate limiting (Task 44: "basic counter/lockout"): an
 * in-memory per-username failure counter with a sliding window — after
 * MAX_FAILED_ATTEMPTS failures within the window, verification is locked
 * for LOCKOUT_SECONDS even for the correct password. The store is
 * per-process (resets on deploy/restart), which is acceptable for the
 * plan's explicitly "basic" requirement; a private-network admin panel is
 * additionally protected by the network layer (Task 41's runbook).
 */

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
// Rate limiting (basic in-memory counter/lockout)
// ---------------------------------------------------------------------------

const MAX_FAILED_ATTEMPTS = 5;
const FAILURE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes lock once tripped

type FailureRecord = { count: number; windowStart: number; lockedUntil: number };

/**
 * In-process failure store. Keyed by lowercased username. Module-level so
 * all verification calls within one server instance share the counter.
 */
const failureStore = new Map<string, FailureRecord>();

/** Test-only escape hatch: clear the in-memory rate-limit state. */
export function __resetAdminUiRateLimitForTests(): void {
  failureStore.clear();
}

function failureKey(username: string): string {
  return username.trim().toLowerCase();
}

function isLocked(key: string, now: number): boolean {
  const record = failureStore.get(key);
  if (!record) return false;
  if (record.lockedUntil > now) return true;
  // Window expired without a lockout — reset the counter.
  if (now - record.windowStart > FAILURE_WINDOW_MS) {
    failureStore.delete(key);
  }
  return false;
}

function recordFailure(key: string, now: number): void {
  const record = failureStore.get(key);
  if (!record || now - record.windowStart > FAILURE_WINDOW_MS) {
    failureStore.set(key, { count: 1, windowStart: now, lockedUntil: 0 });
    return;
  }
  record.count += 1;
  if (record.count >= MAX_FAILED_ATTEMPTS) {
    record.lockedUntil = now + LOCKOUT_MS;
  }
}

function clearFailures(key: string): void {
  failureStore.delete(key);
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
  const now = Date.now();
  if (isLocked(key, now)) {
    return { ok: false, reason: "locked" };
  }

  const usernameMatches = await constantTimeEqual(submittedUsername, config.username);
  const passwordMatches = await bcryptCompare(submittedPassword, config.passwordHash);

  if (usernameMatches && passwordMatches) {
    clearFailures(key);
    return { ok: true };
  }

  recordFailure(key, now);
  const record = failureStore.get(key);
  if (record && record.lockedUntil > now) {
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
