/**
 * POST /api/admin/logout — clears the admin-UI session cookie (Task 44).
 *
 * Idempotent: clearing an already-absent cookie succeeds. The Google-OAuth
 * session is untouched — logging out of the admin UI does not sign the
 * user out of the app.
 */
import { NextRequest, NextResponse } from "next/server";

import { ADMIN_UI_COOKIE_NAME } from "@/lib/admin-auth";
import { assertSameOrigin } from "@/lib/same-origin";

export async function POST(request: NextRequest) {
  // Defense-in-depth CSRF check — a forged cross-site logout would clear
  // the admin's session cookie (logout CSRF). Safe-method exemption does
  // not apply; non-browser clients send no Origin and pass through.
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;

  const response = NextResponse.json({ ok: true });
  response.cookies.set(ADMIN_UI_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}
