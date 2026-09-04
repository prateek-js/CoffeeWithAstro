/**
 * Edge-safe admin-UI session verification (Task 44).
 *
 * Split from `lib/admin-auth.ts` so edge middleware can import the
 * session-validation path without transitively pulling bcryptjs (Node-only:
 * `crypto`, `setImmediate`) into the edge bundle — webpack resolves even a
 * dynamic `import("bcryptjs")` inside a module the middleware imports, and
 * Vercel's Edge Function validator rejects the bundle. Only `jose`, which
 * is Web-Crypto based, appears here. Credential verification (bcrypt) and
 * rate limiting remain in `admin-auth.ts` for the Node runtime.
 */
import { SignJWT, jwtVerify } from "jose";

export const ADMIN_UI_COOKIE_NAME = "admin-ui-session";

export const ADMIN_UI_SESSION_TTL_SECONDS = 30 * 60; // 30 minutes
const ADMIN_UI_SCOPE = "admin-ui";
const JWT_ALGORITHM = "HS256";

function getSessionSecret(): Uint8Array | null {
  const raw = process.env.ADMIN_UI_SESSION_SECRET ?? process.env.AUTH_SECRET;
  if (!raw) return null;
  return new TextEncoder().encode(raw);
}

export async function createAdminUiSessionToken(): Promise<string> {
  const secret = getSessionSecret();
  if (!secret) {
    throw new Error(
      "ADMIN_UI_SESSION_SECRET (or AUTH_SECRET) is not configured; cannot issue an admin-UI session.",
    );
  }
  const nowSeconds = Math.floor(Date.now() / 1000);
  return await new SignJWT({ scope: ADMIN_UI_SCOPE })
    .setProtectedHeader({ alg: JWT_ALGORITHM })
    .setIssuedAt(nowSeconds)
    .setExpirationTime(nowSeconds + ADMIN_UI_SESSION_TTL_SECONDS)
    .setJti(crypto.randomUUID())
    .sign(secret);
}

export async function verifyAdminUiSessionToken(
  token: string | undefined | null,
): Promise<boolean> {
  if (!token) return false;
  const secret = getSessionSecret();
  if (!secret) return false;
  try {
    const { payload } = await jwtVerify(token, secret, {
      algorithms: [JWT_ALGORITHM],
    });
    return payload.scope === ADMIN_UI_SCOPE;
  } catch {
    return false;
  }
}

export async function isAdminUiSessionValid(
  cookieValue: string | undefined | null,
): Promise<boolean> {
  return verifyAdminUiSessionToken(cookieValue);
}
