import { timingSafeEqual } from "node:crypto";
import { compare } from "bcryptjs";

import { isReservedLegacyOperatorLogin, normalizeOperatorLogin } from "./credential-login-throttle";

const MAX_REVISION = 2_147_483_647;

export function isValidEnvironmentOperatorCredentialVersion(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) &&
    value >= 1 && value <= MAX_REVISION;
}

type RootConfig = { login: string; password: string; version: number };

function invalidConfiguration(): never {
  throw new Error("operator_unavailable");
}

export function environmentOperatorLogin(): string | null {
  const raw = process.env.ADMIN_OPERATOR_LOGIN;
  if (!raw?.trim()) {
    if (process.env.ADMIN_OPERATOR_PASSWORD?.trim()) invalidConfiguration();
    return null;
  }
  const login = normalizeOperatorLogin(raw);
  if (!login || isReservedLegacyOperatorLogin(login)) invalidConfiguration();
  return login;
}

/** Server-internal configuration only. Never expose these values to callers. */
export function readEnvironmentOperatorConfig(): RootConfig | null {
  const rawLogin = process.env.ADMIN_OPERATOR_LOGIN;
  const password = process.env.ADMIN_OPERATOR_PASSWORD;
  const loginPresent = Boolean(rawLogin?.trim());
  const passwordPresent = typeof password === "string" && password.trim().length > 0;
  if (!loginPresent && !passwordPresent) {
    if (rawLogin?.trim() || password?.trim()) invalidConfiguration();
    return null;
  }
  if (!loginPresent || !passwordPresent || typeof password !== "string") invalidConfiguration();
  const login = environmentOperatorLogin();
  if (!login) invalidConfiguration();
  const bytes = Buffer.byteLength(password, "utf8");
  const revisionText = process.env.ADMIN_OPERATOR_CREDENTIALS_VERSION?.trim() || "1";
  const version = Number(revisionText);
  if (
    bytes < 16 || bytes > 72 ||
    !/^[1-9]\d*$/.test(revisionText) ||
    !isValidEnvironmentOperatorCredentialVersion(version)
  ) invalidConfiguration();
  return { login, password, version };
}

export function environmentOperatorCredentialVersion(): number {
  return readEnvironmentOperatorConfig()?.version ?? 0;
}

export function verifyEnvironmentOperatorPassword(candidate: string): boolean {
  const config = readEnvironmentOperatorConfig();
  if (!config) return false;
  const received = Buffer.from(candidate, "utf8");
  const expected = Buffer.from(config.password, "utf8");
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export async function verifyEnvironmentOperatorHash(hash: string): Promise<boolean> {
  const config = readEnvironmentOperatorConfig();
  if (!config) return false;
  return compare(config.password, hash).catch(() => false);
}
