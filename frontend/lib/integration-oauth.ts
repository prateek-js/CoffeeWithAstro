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
  accountKind: "PERSONAL" | "INTEGRATION" | "ADMIN_OPERATOR",
  disabledAt: Date | null,
): boolean {
  if (accountKind === "ADMIN_OPERATOR" || scopes.length === 0) return false;
  if (accountKind === "INTEGRATION" && disabledAt !== null) return false;

  return scopes.every(
    (scope) =>
      accountKind === "INTEGRATION" || !integrationWriteScopes.has(scope),
  );
}
