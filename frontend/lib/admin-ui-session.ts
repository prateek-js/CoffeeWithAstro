/** Edge-safe admin-UI session issuance and strict claim verification. */
import { decodeJwt, SignJWT, jwtVerify } from "jose";

import type {
  AdminUiSessionClaims,
  ManagedOperatorPrincipal, EnvironmentOperatorPrincipal,
} from "./operator-types";

export const ADMIN_UI_COOKIE_NAME = "admin-ui-session";
export const ADMIN_UI_SESSION_TTL_SECONDS = 30 * 60;
const ADMIN_UI_SCOPE = "admin-ui";
const JWT_ALGORITHM = "HS256";

function getSessionSecret(): Uint8Array | null {
  const raw = process.env.ADMIN_UI_SESSION_SECRET ?? process.env.AUTH_SECRET;
  if (!raw) return null;
  return new TextEncoder().encode(raw);
}

export async function createAdminUiSessionToken(
  managed?: ManagedOperatorPrincipal | EnvironmentOperatorPrincipal,
): Promise<string> {
  const secret = getSessionSecret();
  if (!secret) {
    throw new Error(
      "ADMIN_UI_SESSION_SECRET (or AUTH_SECRET) is not configured; cannot issue an admin-UI session.",
    );
  }
  const claims: Record<string, unknown> = { scope: ADMIN_UI_SCOPE };
  if (managed) {
    if (
      (managed.kind !== "MANAGED_OPERATOR" && managed.kind !== "ENVIRONMENT_ADMIN") ||
      managed.role !== "ADMIN" ||
      typeof managed.id !== "string" ||
      managed.id.trim().length === 0 ||
      managed.id.length > 128 ||
      !Number.isSafeInteger(managed.credentialsVersion) ||
      managed.credentialsVersion < (managed.kind === "ENVIRONMENT_ADMIN" ? 1 : 0)
    ) {
      throw new Error("Invalid managed operator session principal.");
    }
    claims.userId = managed.id;
    claims.operatorKind = managed.kind === "ENVIRONMENT_ADMIN"
      ? "ENVIRONMENT_ADMIN" : "ADMIN_OPERATOR";
    claims.operatorCredentialsVersion = managed.credentialsVersion;
  }
  const nowSeconds = Math.floor(Date.now() / 1000);
  return await new SignJWT(claims)
    .setProtectedHeader({ alg: JWT_ALGORITHM })
    .setIssuedAt(nowSeconds)
    .setExpirationTime(nowSeconds + ADMIN_UI_SESSION_TTL_SECONDS)
    .setJti(crypto.randomUUID())
    .sign(secret);
}

export function hasManagedOperatorTokenMarker(
  token: string | undefined | null,
): boolean {
  if (!token || token.length > 8192) return false;
  try {
    const claims = decodeJwt(token);
    return ["userId", "operatorKind", "operatorCredentialsVersion"].some((claim) =>
      Object.prototype.hasOwnProperty.call(claims, claim),
    );
  } catch {
    return false;
  }
}

export async function decodeAdminUiSessionToken(
  token: string | undefined | null,
): Promise<AdminUiSessionClaims | null> {
  if (!token || token.length > 8192 || token.trim() !== token) return null;
  const secret = getSessionSecret();
  if (!secret) return null;
  try {
    const { payload } = await jwtVerify(token, secret, {
      algorithms: [JWT_ALGORITHM],
    });
    if (
      payload.scope !== ADMIN_UI_SCOPE ||
      typeof payload.exp !== "number" ||
      typeof payload.iat !== "number" ||
      !Number.isFinite(payload.exp) ||
      !Number.isFinite(payload.iat) ||
      payload.exp <= payload.iat ||
      payload.exp - payload.iat > ADMIN_UI_SESSION_TTL_SECONDS
    ) {
      return null;
    }
    const managed = ["userId", "operatorKind", "operatorCredentialsVersion"]
      .some((claim) => Object.prototype.hasOwnProperty.call(payload, claim));
    if (!managed) return { scope: ADMIN_UI_SCOPE, kind: "LEGACY_GOOGLE" };
    if (
      (payload.operatorKind !== "ADMIN_OPERATOR" && payload.operatorKind !== "ENVIRONMENT_ADMIN") ||
      typeof payload.userId !== "string" ||
      payload.userId.trim().length === 0 ||
      payload.userId.length > 128 ||
      typeof payload.operatorCredentialsVersion !== "number" ||
      !Number.isSafeInteger(payload.operatorCredentialsVersion) ||
      payload.operatorCredentialsVersion < (payload.operatorKind === "ENVIRONMENT_ADMIN" ? 1 : 0)
    ) {
      return null;
    }
    if (payload.operatorKind === "ENVIRONMENT_ADMIN") {
      return {
        scope: ADMIN_UI_SCOPE,
        kind: "ENVIRONMENT_ADMIN",
        userId: payload.userId,
        operatorKind: "ENVIRONMENT_ADMIN",
        operatorCredentialsVersion: payload.operatorCredentialsVersion,
      };
    }
    return {
      scope: ADMIN_UI_SCOPE,
      kind: "MANAGED_OPERATOR",
      userId: payload.userId,
      operatorKind: "ADMIN_OPERATOR",
      operatorCredentialsVersion: payload.operatorCredentialsVersion,
    };
  } catch {
    return null;
  }
}

export async function verifyAdminUiSessionToken(
  token: string | undefined | null,
): Promise<boolean> {
  return (await decodeAdminUiSessionToken(token)) !== null;
}

export async function isAdminUiSessionValid(
  cookieValue: string | undefined | null,
): Promise<boolean> {
  return verifyAdminUiSessionToken(cookieValue);
}
