import { OAUTH_SCOPES, SCOPE_DESCRIPTIONS } from "./oauth";
import {
  INTEGRATION_WRITE_SCOPES,
  scopesAllowedForAccount,
} from "./integration-oauth";

const READ_SCOPES = ["chat", "charts:read", "readings:read"] as const;

describe("integration OAuth scopes", () => {
  it("registers a description for exactly the three new write scopes", () => {
    expect(INTEGRATION_WRITE_SCOPES).toEqual([
      "charts:write",
      "questions:write",
      "charts:delete",
    ]);
    for (const scope of INTEGRATION_WRITE_SCOPES) {
      expect(OAUTH_SCOPES).toContain(scope);
      expect(SCOPE_DESCRIPTIONS[scope].length).toBeGreaterThan(0);
    }
  });

  it.each([...READ_SCOPES])("preserves personal read-only scope %s", (scope) => {
    expect(scopesAllowedForAccount([scope], "PERSONAL", null)).toBe(true);
  });

  it.each([...INTEGRATION_WRITE_SCOPES])("denies personal account write scope %s", (scope) => {
    expect(scopesAllowedForAccount([scope], "PERSONAL", null)).toBe(false);
  });

  it("denies a mixed personal request when any write scope is present", () => {
    expect(
      scopesAllowedForAccount(["charts:read", "charts:write"], "PERSONAL", null),
    ).toBe(false);
  });

  it.each([...INTEGRATION_WRITE_SCOPES])("allows an enabled integration to approve %s explicitly", (scope) => {
    expect(scopesAllowedForAccount([scope], "INTEGRATION", null)).toBe(true);
  });

  it("keeps read-only scopes available to an enabled integration", () => {
    expect(scopesAllowedForAccount([...READ_SCOPES], "INTEGRATION", null)).toBe(true);
  });

  it("denies every scope to a disabled integration", () => {
    expect(
      scopesAllowedForAccount(
        [...READ_SCOPES, ...INTEGRATION_WRITE_SCOPES],
        "INTEGRATION",
        new Date("2026-12-29T00:00:00.000Z"),
      ),
    ).toBe(false);
  });

  it.each([...READ_SCOPES, ...INTEGRATION_WRITE_SCOPES])(
    "denies every scope to a standalone admin operator: %s",
    (scope) => {
      expect(scopesAllowedForAccount([scope], "ADMIN_OPERATOR", null)).toBe(false);
    },
  );

  it("does not treat an empty scope list as a valid grant", () => {
    expect(scopesAllowedForAccount([], "PERSONAL", null)).toBe(false);
    expect(scopesAllowedForAccount([], "INTEGRATION", null)).toBe(false);
  });
});
