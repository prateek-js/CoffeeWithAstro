import { isIP } from "node:net";

import {
  clearCredentialLoginThrottle,
  isCredentialLoginThrottled,
  pruneExpiredCredentialLoginThrottles,
  recordCredentialLoginFailure,
  safeCredentialLoginIdentity,
  type CredentialThrottleRequest,
  type LoginThrottleDb,
} from "./credential-login-throttle";

export type { LoginThrottleDb, LoginThrottleOptions } from "./credential-login-throttle";
export { safeCredentialLoginIdentity as safeLoginIdentity } from "./credential-login-throttle";

function request(
  identity: string,
  networkKey: string | undefined,
  knownIntegration: boolean,
): CredentialThrottleRequest {
  return {
    namespace: "integration-login:v1",
    identity: knownIntegration
      ? { kind: "named", canonicalLogin: safeCredentialLoginIdentity(identity) }
      : { kind: "unknown" },
    networkKey,
  };
}

export async function integrationLoginThrottled(
  db: LoginThrottleDb,
  identity: string,
  moment: Date,
  networkKey?: string,
  knownIntegration = true,
): Promise<boolean> {
  return isCredentialLoginThrottled(db, request(identity, networkKey, knownIntegration), moment);
}

export async function recordIntegrationLoginFailure(
  db: LoginThrottleDb,
  identity: string,
  moment: Date,
  networkKey?: string,
  knownIntegration = true,
): Promise<void> {
  await recordCredentialLoginFailure(db, request(identity, networkKey, knownIntegration), moment);
}

export async function pruneExpiredIntegrationLoginThrottles(
  db: LoginThrottleDb,
  moment: Date,
): Promise<void> {
  await pruneExpiredCredentialLoginThrottles(db, moment);
}

export async function clearIntegrationLoginThrottle(
  db: LoginThrottleDb,
  identity: string,
  networkKey?: string,
): Promise<void> {
  await clearCredentialLoginThrottle(db, request(identity, networkKey, true));
}

export function trustedIntegrationNetworkKey(request?: Request): string | undefined {
  // Only an explicitly trusted append-style proxy may supply network identity.
  if (process.env.INTEGRATION_AUTH_TRUST_PROXY !== "true" || !request) {
    return undefined;
  }
  const forwarded = request.headers.get("x-forwarded-for");
  const candidate = forwarded?.split(",").at(-1)?.trim();
  return candidate && isIP(candidate) ? candidate : undefined;
}
