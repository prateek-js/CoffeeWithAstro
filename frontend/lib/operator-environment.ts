import { timingSafeEqual } from "node:crypto";
import { compare } from "bcryptjs";

import { isReservedLegacyOperatorLogin, normalizeOperatorLogin } from "./credential-login-throttle";

const MAX_REVISION = 2_147_483_647;

export function isValidEnvironmentOperatorCredentialVersion(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) &&
    value >= 1 && value <= MAX_REVISION;
}

type RootConfig = { login: string; password: string; version: number };

type EnvironmentOperatorConfigurationIssue =
  | "configuration_incomplete"
  | "login_invalid"
  | "login_reserved"
  | "password_length"
  | "credentials_version_invalid";

export class EnvironmentOperatorConfigurationError extends Error {
  constructor(public readonly configurationIssue: EnvironmentOperatorConfigurationIssue) {
    super("operator_unavailable");
    this.name = "EnvironmentOperatorConfigurationError";
  }
}

function invalidConfiguration(issue: EnvironmentOperatorConfigurationIssue): never {
  throw new EnvironmentOperatorConfigurationError(issue);
}

export function environmentOperatorLogin(): string | null {
  const raw = process.env.ADMIN_OPERATOR_LOGIN;
  if (!raw?.trim()) {
    if (process.env.ADMIN_OPERATOR_PASSWORD?.trim()) invalidConfiguration("configuration_incomplete");
    return null;
  }
  const login = normalizeOperatorLogin(raw);
  if (!login) invalidConfiguration("login_invalid");
  if (isReservedLegacyOperatorLogin(login)) invalidConfiguration("login_reserved");
  return login;
}

/** Server-internal configuration only. Never expose these values to callers. */
export function readEnvironmentOperatorConfig(): RootConfig | null {
  const rawLogin = process.env.ADMIN_OPERATOR_LOGIN;
  const password = process.env.ADMIN_OPERATOR_PASSWORD;
  const loginPresent = Boolean(rawLogin?.trim());
  const passwordPresent = typeof password === "string" && password.trim().length > 0;
  if (!loginPresent && !passwordPresent) {
    if (rawLogin?.trim() || password?.trim()) invalidConfiguration("configuration_incomplete");
    return null;
  }
  if (!loginPresent || !passwordPresent || typeof password !== "string") {
    invalidConfiguration("configuration_incomplete");
  }
  const login = environmentOperatorLogin();
  if (!login) invalidConfiguration("configuration_incomplete");
  const bytes = Buffer.byteLength(password, "utf8");
  const revisionText = process.env.ADMIN_OPERATOR_CREDENTIALS_VERSION?.trim() || "1";
  const version = Number(revisionText);
  if (bytes < 16 || bytes > 72) invalidConfiguration("password_length");
  if (
    !/^[1-9]\d*$/.test(revisionText) ||
    !isValidEnvironmentOperatorCredentialVersion(version)
  ) invalidConfiguration("credentials_version_invalid");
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
