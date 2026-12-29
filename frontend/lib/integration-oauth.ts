import type { OAuthScope } from "./oauth";

export const INTEGRATION_WRITE_SCOPES = [
  "charts:write",
  "questions:write",
  "charts:delete",
] as const;

const integrationWriteScopes: ReadonlySet<string> = new Set(
  INTEGRATION_WRITE_SCOPES,
);

export function scopesAllowedForAccount(
  scopes: readonly OAuthScope[],
  accountKind: "PERSONAL" | "INTEGRATION",
  disabledAt: Date | null,
): boolean {
  if (scopes.length === 0) return false;
  if (accountKind === "INTEGRATION" && disabledAt !== null) return false;

  return scopes.every(
    (scope) =>
      accountKind === "INTEGRATION" || !integrationWriteScopes.has(scope),
  );
}
