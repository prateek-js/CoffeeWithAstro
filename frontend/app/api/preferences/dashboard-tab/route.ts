/**
 * Default-dashboard-tab preference route (TASK-011).
 *
 * PATCH /api/preferences/dashboard-tab — persists the authenticated
 * caller's preferred landing tab on `User.defaultDashboardTab` (the
 * dashboard pathname, e.g. "/dashboard/dream"), so the sign-in server
 * action can redirect them to their preferred tool instead of always
 * landing on `/dashboard`. Read side: `app/(auth)/signin/page.tsx`'s
 * server action; write side: `DashboardNav`'s per-tab "Set as default"
 * affordance (mirrors how `ThemeSwitcher` writes `themePreference`).
 *
 * Follows `app/api/preferences/theme/route.ts`'s whole pattern — auth()
 * directly (no FastAPI endpoint exists for preferences, so there is
 * nothing to proxy to and no bearer token to mint), same 401/400/JSON
 * error shapes, same "validate before touching Prisma" discipline. The
 * value is validated against `DashboardNav`'s TABS hrefs (re-exported
 * from `lib/dashboard-tabs.ts` so both sides share one source of truth)
 * and stored as the tab's pathname — an unrecognized value is rejected
 * with 400 rather than written.
 */
import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/auth";
import { isDashboardTabHref } from "@/lib/dashboard-tabs";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin } from "@/lib/same-origin";

export async function PATCH(request: NextRequest) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;

  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const tab = (body as Record<string, unknown> | null)?.tab;
  if (typeof tab !== "string" || !isDashboardTabHref(tab)) {
    return NextResponse.json({ error: "invalid_tab" }, { status: 400 });
  }

  await prisma.user.update({
    where: { id: session.user.id },
    data: { defaultDashboardTab: tab },
  });

  return NextResponse.json({ tab }, { status: 200 });
}
