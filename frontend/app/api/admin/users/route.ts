/**
 * Admin user-list route (Task 24; profileType added in TASK-055).
 *
 * GET /api/admin/users — not in plan.md's literal Task 24 file list (which
 * only lists the page, the `[id]/subscription` PATCH proxy, and the FastAPI
 * side), but the page needs some way to list users + their current tier
 * before an admin can change one, and every other `/admin/*` page in this
 * codebase fetches its list from its own `/api/admin/*` route rather than
 * reading Prisma directly in a server component (see
 * `app/admin/rules/page.tsx`, `app/admin/categories/page.tsx`) — added here
 * for consistency with that established convention rather than diverging
 * to a server-component-direct-Prisma pattern for just this one page.
 *
 * TASK-055: the summary now also carries `profileType` (the user's
 * experience profile) and the page's per-row switcher PATCHes it via
 * `PATCH /api/admin/users/[id]/profile` — Prisma-direct, same as this
 * listing.
 *
 * Queries Prisma directly (not FastAPI) for the listing itself: there is no
 * backend `User` model to ask (see `backend/app/routers/admin.py`'s
 * docstring — `users` is a Next.js/Prisma-owned table), and `Subscription`
 * is a table both sides already read/write directly against, so there is
 * no new architectural layer here — this is the same read-only-Prisma-join
 * precedent already used by `app/api/admin/rules/route.ts` (enriching with
 * `user_email`) and `app/api/chart/[id]/route.ts` (ownership checks).
 *
 * Auth/role guard: see `lib/admin-guard.ts`'s docstring — `/api/admin/*` is
 * not covered by `middleware.ts`'s matcher, so this route enforces its own
 * 401/403. The backend bearer token isn't actually needed for this
 * particular route (it never calls FastAPI), but `requireAdminBackendToken`
 * is still used for the guard check itself, to keep the same 401-before-403
 * ordering every other `/api/admin/*` route uses.
 */
import { NextResponse } from "next/server";

import { requireAdminBackendToken } from "@/lib/admin-guard";
import { prisma } from "@/lib/prisma";
import type { AdminUserSummary } from "@/types/admin";

export async function GET() {
  const guard = await requireAdminBackendToken();
  if ("error" in guard) return guard.error;

  const users = await prisma.user.findMany({
    select: {
      id: true,
      email: true,
      role: true,
      profileType: true,
      subscription: { select: { tier: true } },
    },
    orderBy: { email: "asc" },
  });

  const summaries: AdminUserSummary[] = users.map((user) => ({
    id: user.id,
    email: user.email,
    role: user.role,
    profileType: user.profileType,
    tier: user.role === "ADMIN" ? "PREMIUM" : (user.subscription?.tier ?? "FREE"),
  }));

  return NextResponse.json(summaries, { status: 200 });
}
