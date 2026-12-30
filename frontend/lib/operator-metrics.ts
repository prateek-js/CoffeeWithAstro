import { metric } from "@vercel/functions";

import { OperatorManagementError } from "./operator-accounts";

type ManagementAction = "provision" | "reset_password" | "disable" | "enable";
type ManagementOutcome = "success" | "validation_error" | "login_taken" | "operator_not_found" | "self_disable" | "environment_managed" | "actor_forbidden" | "operator_unavailable" | "throttled";

export async function measureOperatorManagement<T>(
  action: ManagementAction,
  operation: () => Promise<T>,
): Promise<T> {
  let outcome: ManagementOutcome = "success";
  try {
    return await operation();
  } catch (error) {
    if (error instanceof OperatorManagementError) {
      outcome = error.code === "invalid_input" ? "validation_error" : error.code;
    } else {
      outcome = "operator_unavailable";
    }
    throw error;
  } finally {
    try {
      metric("admin.operator.management", 1, { action, outcome });
    } catch {
      // Observability never determines whether an admin action is authorized.
    }
  }
}
