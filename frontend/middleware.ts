import NextAuth from "next-auth";
import { NextResponse } from "next/server";

import { authConfig } from "@/auth.config";

const { auth } = NextAuth(authConfig);

/**
 * Route guard for `/dashboard/*` and `/admin/*`.
 *
 * - Unauthenticated requests to either are redirected to `/signin`.
 * - Authenticated requests to `/admin/*` from a non-ADMIN user get a 403.
 */
export default auth((req) => {
  const { nextUrl } = req;
  const isLoggedIn = !!req.auth;
  const role = req.auth?.user?.role;

  const isAdminRoute = nextUrl.pathname.startsWith("/admin");
  const isDashboardRoute = nextUrl.pathname.startsWith("/dashboard");

  if ((isAdminRoute || isDashboardRoute) && !isLoggedIn) {
    const signInUrl = new URL("/signin", nextUrl.origin);
    return NextResponse.redirect(signInUrl);
  }

  if (isAdminRoute && role !== "ADMIN") {
    return new NextResponse("Forbidden", { status: 403 });
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/dashboard/:path*", "/admin/:path*"],
};
