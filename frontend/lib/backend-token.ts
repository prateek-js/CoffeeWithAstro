import { SignJWT } from "jose";
import type { Session } from "next-auth";

import { auth } from "@/auth";
import type {
  LegacyGooglePrincipal, EnvironmentOperatorPrincipal,
  ManagedOperatorPrincipal,
} from "./operator-types";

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

async function signBackendToken(
  userId: string,
  role: string,
  operator?: ManagedOperatorPrincipal | EnvironmentOperatorPrincipal,
): Promise<string> {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const claims: Record<string, unknown> = { role };
  if (operator) {
    claims.account_kind = "ADMIN_OPERATOR";
    claims.credentials_version = operator.credentialsVersion;
  }

  return await new SignJWT(claims)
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
function validPrincipalId(id: string): boolean {
  return typeof id === "string" && id.trim().length > 0 && id.length <= 128;
}

export async function mintBackendTokenForOperator(
  principal: ManagedOperatorPrincipal | EnvironmentOperatorPrincipal,
): Promise<string> {
  if (
    principal.kind !== "MANAGED_OPERATOR" && principal.kind !== "ENVIRONMENT_ADMIN" ||
    principal.role !== "ADMIN" ||
    !validPrincipalId(principal.id) ||
    !Number.isSafeInteger(principal.credentialsVersion) ||
    principal.credentialsVersion < (principal.kind === "ENVIRONMENT_ADMIN" ? 1 : 0)
  ) {
    throw new Error("Invalid managed operator backend principal.");
  }
  return signBackendToken(principal.id, principal.role, principal);
}

export async function getBackendToken(
  session?: Session | null,
  principal?: LegacyGooglePrincipal,
): Promise<string | null> {
  if (principal !== undefined) {
    if (
      principal.kind !== "LEGACY_GOOGLE" ||
      principal.role !== "ADMIN" ||
      principal.credentialsVersion !== null ||
      !validPrincipalId(principal.id)
    ) {
      throw new Error("Invalid legacy admin backend principal.");
    }
    return signBackendToken(principal.id, principal.role);
  }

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
 * Signed refresh-token bundle. `jti`/`expiresAt` are surfaced alongside the
 * token string because BUG-005's DB-backed rotation stores a `RefreshToken`
 * row keyed by the JWT's `jti`: the refresh route atomically revokes that
 * row (single-use rotation) and rejects tokens whose row is already
 * revoked — so the minting caller needs the jti it must insert, and the
 * row's `expiresAt` must match the JWT's real expiry.
 */
export interface MintedRefreshToken {
  token: string;
  jti: string;
  expiresAt: Date;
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
 * Rotation (BUG-005): each refresh token's `jti` is registered in the
 * `refresh_tokens` table at mint time. The refresh route atomically marks
 * the presented token's row revoked in the same transaction that inserts
 * the replacement row — a token whose row is already revoked is a replayed
 * token and fails with 401. This replaces the original stateless
 * best-effort model (where an old refresh token stayed valid until natural
 * expiry) with single-use, server-side revocable rotation. Biometric
 * disable / sign-out still deletes the client-side copy; account deletion
 * cascades the rows away.
 */
export async function mintRefreshTokenForUser(
  userId: string,
): Promise<MintedRefreshToken> {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const jti = crypto.randomUUID();

  const token = await new SignJWT({ typ: "mobile-refresh" })
    .setProtectedHeader({ alg: JWT_ALGORITHM })
    .setSubject(userId)
    .setIssuedAt(nowSeconds)
    .setExpirationTime(nowSeconds + REFRESH_TOKEN_TTL_SECONDS)
    .setJti(jti)
    .sign(toSecretKey(getAuthSecret()));

  return {
    token,
    jti,
    expiresAt: new Date((nowSeconds + REFRESH_TOKEN_TTL_SECONDS) * 1000),
  };
}
