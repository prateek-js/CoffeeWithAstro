import { SignJWT } from "jose";
import type { Session } from "next-auth";

import { auth } from "@/auth";

/**
 * Mints a short-lived, purpose-built HS256-signed JWT for calls from
 * Next.js to the FastAPI backend (`Authorization: Bearer <token>`).
 *
 * This is deliberately *not* Auth.js's own session token. Auth.js's session
 * cookie stays in its default encrypted-JWE form (unmodified from Task 9) —
 * see Amendment 2 in the plan for why an earlier attempt to override
 * Auth.js's `jwt.encode`/`jwt.decode` to make the session cookie itself a
 * plain HS256 JWS was reverted (it removed confidentiality, notably of the
 * `role` claim, from every user's session token app-wide).
 *
 * Instead, this helper reads the already-decrypted session (via `auth()`,
 * or an already-resolved session passed in by the caller — useful for
 * tests and for handlers that have already called `auth()` once) and signs
 * a brand-new, separate token containing only what the backend needs
 * (`sub`, `role`), with a short expiry so a leaked/logged bearer token has
 * a small blast radius. `backend/app/auth.py`'s `decode_token`/
 * `get_current_user` verify this token the same way they always have — they
 * only ever assumed a valid HS256 JWS signed with the shared secret, never
 * anything about how it was minted.
 *
 * Returns `null` if there is no active session, so callers never mint a
 * token — however short-lived — for an unauthenticated caller.
 */

const BACKEND_TOKEN_TTL_SECONDS = 5 * 60; // 5 minutes
/**
 * TTL of the long-lived mobile refresh token (Task 45). This is the only
 * long-lived credential the app mints — the Expo app persists it in
 * `expo-secure-store` (device keychain/keystore) so a biometric unlock can
 * re-mint a short-lived access token without a new interactive Google
 * OAuth flow (Task 45). See `mintRefreshTokenForUser` for the claim shape
 * and why it deliberately carries no `role` claim.
 */
const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
const JWT_ALGORITHM = "HS256";

function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    throw new Error(
      "AUTH_SECRET is not configured; cannot mint a backend token.",
    );
  }
  return secret;
}

function toSecretKey(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

async function signBackendToken(userId: string, role: string): Promise<string> {
  const nowSeconds = Math.floor(Date.now() / 1000);

  return await new SignJWT({ role })
    .setProtectedHeader({ alg: JWT_ALGORITHM })
    .setSubject(userId)
    .setIssuedAt(nowSeconds)
    .setExpirationTime(nowSeconds + BACKEND_TOKEN_TTL_SECONDS)
    .setJti(crypto.randomUUID())
    .sign(toSecretKey(getAuthSecret()));
}

/**
 * Resolve the current Auth.js session and mint a short-lived backend token
 * from it, or return `null` if there is no authenticated session.
 *
 * @param session - An already-resolved Auth.js session (e.g. one the
 *   caller already obtained via `auth()`). When omitted, `auth()` is called
 *   internally. Pass `null` explicitly to represent "no session" without
 *   triggering an internal `auth()` lookup (useful in tests).
 */
export async function getBackendToken(
  session?: Session | null,
): Promise<string | null> {
  const resolvedSession = session === undefined ? await auth() : session;

  const userId = resolvedSession?.user?.id;
  const role = resolvedSession?.user?.role;
  if (!resolvedSession || !userId || !role) {
    return null;
  }

  return await signBackendToken(userId, role);
}

/**
 * Mints the exact same short-lived backend token as `getBackendToken`, for
 * callers that have already authenticated a user *without* going through an
 * Auth.js `Session` (e.g. `POST /api/auth/mobile-token`, added for Task 22 —
 * the Expo mobile app performs its own native Google sign-in and verifies
 * the resulting Google ID token itself, then calls this to mint the same
 * token shape `backend/app/auth.py::get_current_user` already verifies).
 *
 * Exported separately (rather than having mobile-token minting duplicate
 * the signing logic above) so there is exactly one place that knows the
 * token's claim shape, algorithm, and TTL.
 */
export async function mintBackendTokenForUser(
  userId: string,
  role: string,
): Promise<string> {
  return signBackendToken(userId, role);
}

/**
 * Signs a long-lived (30-day) refresh token for the mobile biometric-login
 * feature (Task 45). Unlike `signBackendToken` this token deliberately
 * carries **no `role` claim**:
 *
 *   - `backend/app/auth.py::get_current_user` rejects any token missing the
 *     `role` claim (`get_current_user` reads `payload["role"]` and 401s when
 *     absent), and `frontend/lib/resolve-session.ts`'s bearer fallback
 *     likewise requires a string `role` — so a refresh token is useless as
 *     an access token. It cannot call a single API on its own.
 *   - Its only accepted use is `POST /api/auth/mobile-refresh`
 *     (`frontend/app/api/auth/mobile-refresh/route.ts`), which verifies it
 *     (signature + expiry via `jose`, same shared secret), re-reads the
 *     user's **current** role from the database (so a role change or account
 *     deletion takes effect on the next refresh rather than being frozen for
 *     30 days), and mints a fresh short-lived backend token.
 *
 * Rotation: each successful refresh mints a *new* refresh token, and the
 * client replaces the stored one (best-effort single-use rotation — the old
 * token remains valid until natural expiry, since refresh tokens here are
 * stateless JWTs with no server-side revocation list; the 30-day window is
 * the bound on exposure, and biometric-disable / sign-out deletes the
 * client-side copy).
 */
export async function mintRefreshTokenForUser(userId: string): Promise<string> {
  const nowSeconds = Math.floor(Date.now() / 1000);

  return await new SignJWT({ typ: "mobile-refresh" })
    .setProtectedHeader({ alg: JWT_ALGORITHM })
    .setSubject(userId)
    .setIssuedAt(nowSeconds)
    .setExpirationTime(nowSeconds + REFRESH_TOKEN_TTL_SECONDS)
    .setJti(crypto.randomUUID())
    .sign(toSecretKey(getAuthSecret()));
}
