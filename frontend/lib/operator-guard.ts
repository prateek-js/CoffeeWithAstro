import { NextResponse } from "next/server";

import { getOperatorPrincipal } from "./operator-auth";
import { operatorErrorResponse, operatorJson } from "./operator-route";
import { assertSameOrigin } from "./same-origin";
import type { OperatorPrincipal } from "./operator-types";

export type OperatorGuardResult =
  | { actor: OperatorPrincipal }
  | { error: NextResponse };

/** Server-only management authorization. Caller-provided actors/roles are ignored. */
export async function requireOperatorAdministrator(
  request?: Request,
): Promise<OperatorGuardResult> {
  if (request) {
    const crossOrigin = assertSameOrigin(request);
    if (crossOrigin) return { error: crossOrigin };
  }
  try {
    const access = await getOperatorPrincipal();
    if (access.status === "unauthenticated") {
      return { error: operatorJson({ error: "unauthorized" }, { status: 401 }) };
    }
    if (access.status === "forbidden") {
      return { error: operatorJson({ error: "forbidden" }, { status: 403 }) };
    }
    return { actor: access.principal };
  } catch (error) {
    return { error: operatorErrorResponse(error) };
  }
}
