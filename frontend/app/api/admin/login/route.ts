/**
 * POST /api/admin/login — admin-UI credential login (Task 44).
 *
 * Layering: requires BOTH (a) an authenticated ADMIN-role session
 * (cookie session or the mobile bearer token, via `resolveSession`) AND
 * (b) valid dedicated admin-UI credentials (`ADMIN_UI_USERNAME` +
 * bcrypt-hashed `ADMIN_UI_PASSWORD_HASH`). On success, issues a
 * short-lived admin-UI session JWT in a dedicated httpOnly cookie that
 * gates all `/admin` pages and `/api/admin/*` proxies.
 *
 * A valid ADMIN-role session WITHOUT correct password credentials gets 401
 * — the password layer is never bypassed. A correct password WITHOUT the
 * ADMIN role never reaches verification at all (401 on the session check).
 */
import { NextResponse } from "next/server";

import {
  ADMIN_UI_COOKIE_NAME,
  ADMIN_UI_SESSION_TTL_SECONDS,
  adminUiCookieOptions,
  createAdminUiSessionToken,
  verifyAdminCredentials,
} from "@/lib/admin-auth";
import { assertSameOrigin } from "@/lib/same-origin";
import { resolveSession } from "@/lib/resolve-session";

export async function POST(request: Request) {
  // Defense-in-depth CSRF check (see lib/same-origin.ts) — the admin
  // login mints a privileged cookie, so reject browser-asserted cross-site
  // origins before any session work.
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;

  // Layer 1: ADMIN-role session gate (retained per Task 44).
  const session = await resolveSession(request);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  // Layer 2: dedicated admin-UI credentials.
  let body: { username?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const username = typeof body.username === "string" ? body.username : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!username || !password) {
    return NextResponse.json(
      { error: "missing_credentials" },
      { status: 400 },
    );
  }

  const result = await verifyAdminCredentials(username, password);
  if (!result.ok) {
    // 429 distinguishes lockout from plain bad credentials so the login
    // screen can say so; both deny access identically.
    if (result.reason === "locked") {
      return NextResponse.json({ error: "locked" }, { status: 429 });
    }
    return NextResponse.json({ error: result.reason }, { status: 401 });
  }

  const token = await createAdminUiSessionToken();
  const response = NextResponse.json({ ok: true });
  response.cookies.set(
    ADMIN_UI_COOKIE_NAME,
    token,
    adminUiCookieOptions(ADMIN_UI_SESSION_TTL_SECONDS),
  );
  return response;
}
