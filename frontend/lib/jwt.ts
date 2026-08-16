import { SignJWT, jwtVerify } from "jose";
import type { JWT, JWTDecodeParams, JWTEncodeParams } from "next-auth/jwt";

/**
 * Custom Auth.js v5 session-token encode/decode: a plain HMAC-SHA256-signed
 * JWS instead of Auth.js's default encrypted JWE (`A256CBC-HS512`).
 *
 * Why this override exists (Task 11 — FastAPI JWT verification):
 *
 * Auth.js v5's default `encode`/`decode` (`@auth/core/jwt`) *encrypts* the
 * session token rather than just signing it. The encryption key is derived
 * from `AUTH_SECRET` via a bespoke HKDF construction whose `info` string is
 * literally `Auth.js Generated Encryption Key (${salt})`, where `salt` is
 * the session cookie name — which itself differs between http (dev) and
 * https (prod, `__Secure-` prefixed) deployments. That scheme is designed
 * for Auth.js's own cookie round-trip, not for third-party verification: a
 * separate backend would have to reimplement Auth.js's internal HKDF/JWE
 * handling and stay in lockstep with cookie-name changes.
 *
 * Per requirements.md #33 ("Google OAuth on mobile is handled via Expo Auth
 * Session ... The same backend JWT validation (shared `AUTH_SECRET`)
 * applies") and this task's plan description ("FastAPI verifies the token
 * using the shared `AUTH_SECRET` (HMAC-SHA256)"), the token needs to be
 * verifiable by an off-the-shelf HS256 JWT library on any platform
 * (`python-jose` on the FastAPI backend today; Expo/React Native later).
 * A directly HS256-signed JWS is the simplest format that satisfies that —
 * so `auth.config.ts` swaps in the functions below via Auth.js's supported
 * `jwt.encode`/`jwt.decode` override hooks (`AuthConfig.jwt`).
 *
 * This only changes the token's wire encoding. The payload shape (`sub`,
 * `role`, etc.) and every `session`/`jwt` callback are unaffected — Auth.js
 * only ever hands callbacks the already-decoded payload object.
 */

const DEFAULT_MAX_AGE = 30 * 24 * 60 * 60; // 30 days — matches Auth.js's default

function toSecretKey(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

export async function encode(params: JWTEncodeParams<JWT>): Promise<string> {
  const { token = {} as JWT, secret, maxAge = DEFAULT_MAX_AGE } = params;
  const secrets = Array.isArray(secret) ? secret : [secret];
  const key = toSecretKey(secrets[0]);

  return await new SignJWT(token as Record<string, unknown>)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + maxAge)
    .setJti(crypto.randomUUID())
    .sign(key);
}

export async function decode(params: JWTDecodeParams): Promise<JWT | null> {
  const { token, secret } = params;
  if (!token) return null;

  const secrets = Array.isArray(secret) ? secret : [secret];
  for (const candidate of secrets) {
    try {
      const { payload } = await jwtVerify(token, toSecretKey(candidate), {
        algorithms: ["HS256"],
      });
      return payload as JWT;
    } catch {
      // Try the next secret (supports secret rotation, same contract as
      // Auth.js's default decode); fall through to null if none verify.
    }
  }
  return null;
}
