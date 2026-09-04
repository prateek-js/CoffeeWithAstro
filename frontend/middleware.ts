import NextAuth from "next-auth";
import { NextResponse } from "next/server";

import { authConfig } from "@/auth.config";
import {
  ADMIN_UI_COOKIE_NAME,
  isAdminUiSessionValid,
} from "@/lib/admin-ui-session";

const { auth } = NextAuth(authConfig);

/**
 * Route guard for `/dashboard/*` and `/admin/*`.
 *
 * - Unauthenticated requests to either are redirected to `/signin`.
 * - Authenticated requests to `/admin/*` from a non-ADMIN user get a 403.
 * - (Task 44) Authenticated ADMIN requests to `/admin/*` — except
 *   `/admin/login` itself — additionally require a valid short-lived
 *   admin-UI password session (`admin-ui-session` cookie, issued by
 *   `POST /api/admin/login`). A valid ADMIN-role Google session WITHOUT
 *   that password login is redirected to `/admin/login`, so the password
 *   layer can never be bypassed by the role gate alone.
 */
export default auth(async (req) => {
  const { nextUrl } = req;
  const isLoggedIn = !!req.auth;
  const role = req.auth?.user?.role;

  const isAdminRoute = nextUrl.pathname.startsWith("/admin");
  const isDashboardRoute = nextUrl.pathname.startsWith("/dashboard");
  const isAdminLoginPage = nextUrl.pathname === "/admin/login";

  if ((isAdminRoute || isDashboardRoute) && !isLoggedIn) {
    const signInUrl = new URL("/signin", nextUrl.origin);
    return NextResponse.redirect(signInUrl);
  }

  if (isAdminRoute && role !== "ADMIN") {
    return new NextResponse("Forbidden", { status: 403 });
  }

  if (isAdminRoute && !isAdminLoginPage) {
    const hasAdminUiSession = await isAdminUiSessionValid(
      req.cookies.get(ADMIN_UI_COOKIE_NAME)?.value,
    );
    if (!hasAdminUiSession) {
      const loginUrl = new URL("/admin/login", nextUrl.origin);
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/dashboard/:path*", "/admin/:path*"],
  // Node runtime (stable in 15.5): Vercel's Edge validator rejects every
  // 15.5 edge middleware bundle over Next.js-internal node:buffer /
  // node:async_hooks externals, so the guard runs on Node instead.
  runtime: "nodejs",
};
