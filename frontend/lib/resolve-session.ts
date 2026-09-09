import { jwtVerify } from "jose";
import type { Role } from "@/app/generated/prisma/client";
import type { Session } from "next-auth";
import { NextResponse } from "next/server";

import { auth } from "@/auth";

/**
 * Resolves the caller's identity for API routes that must be reachable from
 * both the web app (Auth.js's cookie-based session) and the Expo mobile app
 * added in Task 22, which has no cookie jar and instead sends the
 * short-lived backend token minted by `POST /api/auth/mobile-token` as
 * `Authorization: Bearer <token>`.
 *
 * `auth()` is tried first — this is the only path exercised by the web app
 * and by every existing test for the routes that adopt this helper (`GET`/
 * `POST /api/kundli`, `GET`/`PATCH`/`DELETE /api/kundli/[id]`), so their
 * behavior is unchanged. Only when there is no cookie session does this
 * fall back to verifying the Authorization header as the same short-lived
 * HS256 JWT `getBackendToken`/`mintBackendTokenForUser` mint for FastAPI
 * calls (see `lib/backend-token.ts`) — reusing that token here too avoids a
 * second, mobile-only token format.
 *
 * Returns a minimal `Session`-shaped object (only `user.id`/`user.role` are
 * read by these routes) or `null` if neither path authenticates.
 */
const JWT_ALGORITHM = "HS256";

export async function resolveSession(
  request?: Request | null,
): Promise<Session | null> {
  const cookieSession = await auth();
  if (cookieSession?.user?.id) {
    return cookieSession;
  }

  if (!request) {
    return null;
  }

  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) {
    return null;
  }
  const token = header.slice("Bearer ".length).trim();
  if (!token) {
    return null;
  }

  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    return null;
  }

  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
      algorithms: [JWT_ALGORITHM],
    });

    const userId = typeof payload.sub === "string" ? payload.sub : undefined;
    const role = typeof payload.role === "string" ? (payload.role as Role) : undefined;
    if (!userId || !role) {
      return null;
    }

    return {
      user: { id: userId, role },
      expires: new Date(Date.now() + 60_000).toISOString(),
    } as Session;
  } catch {
    return null;
  }
}
