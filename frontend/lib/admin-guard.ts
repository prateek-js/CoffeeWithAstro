/**
 * Shared admin-only guard for the `/api/admin/*` proxy routes (Task 17).
 *
 * `/admin/*` *pages* are already fully covered by `middleware.ts`'s route
 * guard (Task 9's matcher includes `/admin/:path*`, redirecting
 * unauthenticated requests to `/signin` and returning a raw 403 for
 * authenticated non-ADMIN requests). That matcher does NOT cover
 * `/api/admin/*` — a request to e.g. `/api/admin/rules` never passes
 * through the page-level middleware at all. Every new `/api/admin/*` route
 * created by this task therefore enforces the same 401 (no session) / 403
 * (non-admin session) itself, mirroring the order FastAPI's own
 * `get_current_user` → `require_admin` dependency chain uses (see
 * `backend/app/routers/condition_types.py`'s `require_admin` docstring)
 * so an unauthenticated caller always sees 401 before any role check,
 * never a role-check-shaped 403.
 *
 * On success, also mints the short-lived backend bearer token via
 * `getBackendToken` (per Amendment 2 / Task 11 — Auth.js's own session
 * cookie is never forwarded to FastAPI), since every caller needs it
 * immediately after this guard passes.
 */
import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { getBackendToken } from "@/lib/backend-token";

export type AdminGuardResult = { token: string } | { error: NextResponse };

export async function requireAdminBackendToken(): Promise<AdminGuardResult> {
  const session = await auth();

  if (!session?.user?.id) {
    return { error: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
  }

  if (session.user.role !== "ADMIN") {
    return { error: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
  }

  const token = await getBackendToken(session);
  if (!token) {
    // Defensive fallback only — should be unreachable given the checks
    // above already confirmed a valid session with an ADMIN role.
    return { error: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
  }

  return { token };
}
