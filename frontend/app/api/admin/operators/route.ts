import { NextRequest } from "next/server";

import { listOperators, provisionOperator } from "@/lib/operator-accounts";
import { requireOperatorAdministrator } from "@/lib/operator-guard";
import { measureOperatorManagement } from "@/lib/operator-metrics";
import {
  hasExactKeys,
  isRecord,
  operatorErrorResponse,
  operatorJson,
  readOperatorJson,
} from "@/lib/operator-route";

export async function GET() {
  const guard = await requireOperatorAdministrator();
  if ("error" in guard) return guard.error;
  try {
    const operators = await listOperators();
    return operatorJson({
      currentActorId: guard.actor.id,
      operators: operators.map((operator) => ({
        ...operator,
        createdAt: operator.createdAt.toISOString(),
        updatedAt: operator.updatedAt.toISOString(),
      })),
    });
  } catch (error) {
    return operatorErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  const guard = await requireOperatorAdministrator(request);
  if ("error" in guard) return guard.error;
  const body = await readOperatorJson(request);
  if (!body.ok) return body.response;

  const validShape = isRecord(body.value) &&
    (hasExactKeys(body.value, ["login"]) || hasExactKeys(body.value, ["login", "displayName"])) &&
    typeof body.value.login === "string" && body.value.login.trim().length > 0 &&
    (body.value.displayName === undefined || (
      typeof body.value.displayName === "string" && body.value.displayName.trim().length > 0
    ));
  if (!validShape) {
    return operatorJson({ error: "validation_error" }, { status: 422 });
  }

  const input = body.value as { login: string; displayName?: string };
  try {
    const created = await measureOperatorManagement("provision", () =>
      provisionOperator(guard.actor.id, {
        login: input.login,
        ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
      }, { actorCredentialsVersion: guard.actor.credentialsVersion, actorKind: guard.actor.kind }),
    );
    return operatorJson(created, { status: 201 });
  } catch (error) {
    return operatorErrorResponse(error);
  }
}
