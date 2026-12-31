/**
 * Shared authorization for /api/admin/* proxies.
 *
 * Legacy Google administrators retain the established Auth.js ADMIN plus
 * signed admin-UI credential bootstrap. Managed operators instead use typed
 * credentials and current Prisma state: role, kind, disabled state, and
 * credentials version. Backend tokens are always derived from that resolved
 * principal and remain separate from browser cookies and MCP agent tokens.
 * CSRF checks run before any identity or provider work.
 */
import { NextResponse } from "next/server";

import { getBackendToken, mintBackendTokenForOperator } from "./backend-token";
import { getOperatorPrincipal } from "./operator-auth";
import { OperatorManagementError } from "./operator-accounts";
import { assertSameOrigin } from "./same-origin";

export type AdminGuardResult = { token: string; actorUserId: string } | { error: NextResponse };

export async function requireAdminBackendToken(
  request?: Request,
): Promise<AdminGuardResult> {
  if (request) {
    const crossOrigin = assertSameOrigin(request);
    if (crossOrigin) return { error: crossOrigin };
  }

  try {
    const access = await getOperatorPrincipal();
    if (access.status === "unauthenticated") {
      return {
        error: NextResponse.json({ error: "admin_ui_session_required" }, { status: 401 }),
      };
    }
    if (access.status === "forbidden") {
      return { error: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
    }

    const { principal } = access;
    const token = principal.kind === "MANAGED_OPERATOR" || principal.kind === "ENVIRONMENT_ADMIN"
      ? await mintBackendTokenForOperator(principal)
      : await getBackendToken(null, principal);
    if (!token) {
      return { error: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
    }
    return { token, actorUserId: principal.id };
  } catch (error) {
    if (error instanceof OperatorManagementError) {
      return {
        error: NextResponse.json({ error: "operator_unavailable" }, { status: error.status }),
      };
    }
    return {
      error: NextResponse.json({ error: "operator_unavailable" }, { status: 503 }),
    };
  }
}
