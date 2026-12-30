import type { NextRequest } from "next/server";

import { resetOperatorPassword, setOperatorDisabled, OperatorManagementError } from "@/lib/operator-accounts";
import { requireOperatorAdministrator } from "@/lib/operator-guard";
import { measureOperatorManagement } from "@/lib/operator-metrics";
import { hasExactKeys, isRecord, operatorErrorResponse, operatorJson, readOperatorJson } from "@/lib/operator-route";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: RouteContext) {
  const guard = await requireOperatorAdministrator(request);
  if ("error" in guard) return guard.error;
  const body = await readOperatorJson(request);
  if (!body.ok) return body.response;
  if (!isRecord(body.value) || typeof body.value.action !== "string") {
    return operatorJson({ error: "validation_error" }, { status: 422 });
  }
  const { id } = await params;

  try {
    if (body.value.action === "reset_password" && hasExactKeys(body.value, ["action"])) {
      const result = await measureOperatorManagement("reset_password", () =>
        resetOperatorPassword(guard.actor.id, id, { actorCredentialsVersion: guard.actor.credentialsVersion, actorKind: guard.actor.kind }),
      );
      return operatorJson(result);
    }
    if (
      body.value.action === "set_disabled" &&
      hasExactKeys(body.value, ["action", "disabled"]) &&
      typeof body.value.disabled === "boolean"
    ) {
      if (body.value.disabled && guard.actor.id === id) {
        return operatorErrorResponse(new OperatorManagementError("self_disable", 409));
      }
      const disabled = body.value.disabled;
      await measureOperatorManagement(disabled ? "disable" : "enable", () =>
        setOperatorDisabled(guard.actor.id, id, disabled, {
          actorCredentialsVersion: guard.actor.credentialsVersion,
          actorKind: guard.actor.kind,
        }),
      );
      return operatorJson({ disabled });
    }
    return operatorJson({ error: "validation_error" }, { status: 422 });
  } catch (error) {
    return operatorErrorResponse(error);
  }
}
