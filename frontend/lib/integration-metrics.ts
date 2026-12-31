import { metric } from "@vercel/functions";

export type IntegrationManagementAction =
  | "provision"
  | "reset_password"
  | "disable"
  | "enable"
  | "revoke_grant"
  | "delete_account";

type IntegrationManagementOutcome =
  | "success"
  | "validation_error"
  | "login_taken"
  | "not_found"
  | "internal_error";

const ERROR_OUTCOMES: ReadonlyMap<string, IntegrationManagementOutcome> = new Map([
  ["Integration login is already in use", "login_taken"],
  ["Integration login must be 3-64 lowercase login characters", "validation_error"],
  ["Integration display name must be 1-120 characters", "validation_error"],
  ["Integration account not found", "not_found"],
  ["Integration grant not found", "not_found"],
]);

export async function measureIntegrationManagement<T>(
  action: IntegrationManagementAction,
  operation: () => Promise<T>,
): Promise<T> {
  const startedAt = performance.now();
  let outcome: IntegrationManagementOutcome = "success";

  try {
    return await operation();
  } catch (error) {
    const mappedOutcome = error instanceof Error ? ERROR_OUTCOMES.get(error.message) : undefined;
    outcome = mappedOutcome ?? "internal_error";
    throw error;
  } finally {
    try {
      // Only fixed names/actions/outcomes: no logins, identity IDs, URLs or credentials.
      metric("admin.integration.management", 1, { action, outcome });
      metric(
        "admin.integration.management.duration_ms",
        Math.max(0, performance.now() - startedAt),
        { action, outcome },
      );
    } catch {
      // Observability must not alter authorization, lifecycle state or public errors.
    }
  }
}
