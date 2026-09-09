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
 *
 * Task 44 adds a SECOND, app-internal credential layer: every
 * `/api/admin/*` request must also carry a valid admin-UI password session
 * (`admin-ui-session` cookie, issued by `POST /api/admin/login` after the
 * dedicated username/password check). Non-password access is denied even
 * for a valid ADMIN-role Google session — a role session without the
 * password login gets 401 (see the layering order below), and password
 * access is impossible without the ADMIN role because the role check runs
 * first.
 *
 * Mutating handlers additionally pass the incoming `Request` so this guard
 * can run the `assertSameOrigin` CSRF check (see `lib/same-origin.ts`)
 * before any session work. Safe methods (GET) may omit the argument.
 */
import { NextResponse } from "next/server";

import { auth } from "@/auth";
import {
  getAdminUiSessionCookie,
  isAdminUiSessionValid,
} from "@/lib/admin-auth";
import { getBackendToken } from "@/lib/backend-token";
import { assertSameOrigin } from "@/lib/same-origin";

export type AdminGuardResult = { token: string } | { error: NextResponse };

export async function requireAdminBackendToken(
  request?: Request,
): Promise<AdminGuardResult> {
  if (request) {
    const crossOrigin = assertSameOrigin(request);
    if (crossOrigin) return { error: crossOrigin };
  }

  const session = await auth();

  if (!session?.user?.id) {
    return { error: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
  }

  if (session.user.role !== "ADMIN") {
    return { error: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
  }

  // Task 44: dedicated admin-UI password session is required on top of the
  // ADMIN role — the role gate alone never suffices for `/api/admin/*`.
  const adminUiCookie = await getAdminUiSessionCookie();
  if (!(await isAdminUiSessionValid(adminUiCookie))) {
    return {
      error: NextResponse.json(
        { error: "admin_ui_session_required" },
        { status: 401 },
      ),
    };
  }

  const token = await getBackendToken(session);
  if (!token) {
    // Defensive fallback only — should be unreachable given the checks
    // above already confirmed a valid session with an ADMIN role.
    return { error: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
  }

  return { token };
}
