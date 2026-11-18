/**
 * Admin user-profile switcher route (TASK-055).
 *
 * PATCH /api/admin/users/[id]/profile — flips the target user's
 * `User.profileType` (ASTROLOGER | GENERAL) directly via Prisma, so the
 * change applies to the user's very next page render (the dashboard gate
 * re-reads the row per render; lib/profile-guard.ts). This is the same
 * Prisma-direct precedent `GET /api/admin/users` already established for
 * the user list: `users` is a Next.js/Prisma-owned table with no backend
 * `User` model to ask (see that route's docstring), and unlike the
 * subscription PATCH there is no FastAPI admin endpoint to proxy to —
 * adding one would mirror a table this codebase owns outright.
 *
 * Body: { "profile": "ASTROLOGER" | "GENERAL" } — validated against the
 * registry (lib/user-profile.ts) with 400 on anything else; a malformed
 * body is 400 invalid_json, mirroring the sibling subscription route.
 *
 * Guard: identical layering to every /api/admin/* route (Task 44) —
 * same-origin CSRF, Auth.js session, ADMIN role, admin-UI password
 * session — via requireAdminBackendToken, 401 before 403. The backend
 * bearer token it mints is unused here (no FastAPI call) but keeps the
 * guard ordering uniform.
 */
import { NextRequest, NextResponse } from "next/server";

import { requireAdminBackendToken } from "@/lib/admin-guard";
import { prisma } from "@/lib/prisma";
import { isUserProfile } from "@/lib/user-profile";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  const guard = await requireAdminBackendToken(request);
  if ("error" in guard) return guard.error;

  const { id } = await params;
  if (!id) {
    return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const profile = (body as Record<string, unknown> | null)?.profile;
  if (!isUserProfile(profile)) {
    return NextResponse.json(
      { error: "invalid_profile", allowed: ["ASTROLOGER", "GENERAL"] },
      { status: 400 },
    );
  }

  try {
    const user = await prisma.user.update({
      where: { id },
      data: { profileType: profile },
      select: { id: true, email: true, profileType: true },
    });
    return NextResponse.json(user, { status: 200 });
  } catch {
    // P2025 (no such user) and any other Prisma failure land here; the
    // admin panel surfaces it as a generic row error, mirroring the
    // subscription switcher's UX.
    return NextResponse.json({ error: "update_failed" }, { status: 400 });
  }
}
