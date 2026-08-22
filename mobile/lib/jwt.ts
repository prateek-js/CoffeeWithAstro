/**
 * Minimal, dependency-free JWT payload decoding (Task 22 review iteration 1,
 * Critical finding fix).
 *
 * This does NOT verify a token's signature — verification of the backend
 * token always happens server-side (`backend/app/auth.py::get_current_user`,
 * `frontend/lib/resolve-session.ts`). This module only reads the `exp` claim
 * so the client can tell, before ever making a request, that a token it has
 * persisted in `expo-secure-store` is already past its (deliberately short,
 * 5-minute — see `frontend/lib/backend-token.ts`) expiry, instead of trusting
 * mere *presence* of a stored token as proof it is still usable.
 *
 * React Native/Hermes has no global `atob`, so base64url is decoded by hand
 * rather than pulling in a dependency for one field.
 */

const BASE64_CHARS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function base64UrlDecode(input: string): string {
  const base64 = input.replace(/-/g, "+").replace(/_/g, "/");
  let output = "";
  let buffer = 0;
  let bits = 0;
  for (const char of base64) {
    const value = BASE64_CHARS.indexOf(char);
    if (value === -1) continue; // skip "=" padding and any stray characters
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      output += String.fromCharCode((buffer >> bits) & 0xff);
    }
  }
  return output;
}

interface JwtPayload {
  exp?: number;
  [key: string]: unknown;
}

function decodeJwtPayload(token: string): JwtPayload | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    return JSON.parse(base64UrlDecode(parts[1])) as JwtPayload;
  } catch {
    return null;
  }
}

/**
 * Returns `true` if `token` is not a well-formed JWT, has no numeric `exp`
 * claim, or its `exp` has already passed. Returns `false` only for a token
 * that decodes cleanly and is still within its validity window.
 *
 * Errs on the side of "expired" for anything unparsable — a token this
 * client can't even read the expiry of is not one worth trusting as "signed
 * in".
 */
export function isJwtExpired(token: string): boolean {
  const payload = decodeJwtPayload(token);
  if (!payload || typeof payload.exp !== "number") {
    return true;
  }
  return payload.exp * 1000 <= Date.now();
}
