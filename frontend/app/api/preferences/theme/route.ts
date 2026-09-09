/**
 * Theme preference route (plan.md Task 25).
 *
 * PATCH /api/preferences/theme — persists the authenticated caller's theme
 * choice on `User.themePreference`, so it follows them across sessions and
 * devices (an unauthenticated visitor's choice never reaches this route —
 * see `lib/theme-provider.tsx`'s and `components/chrome/ThemeSwitcher.tsx`'s
 * docstrings for the `localStorage`-only fallback path).
 *
 * Uses `auth()` directly rather than `resolveSession`/`getBackendToken`:
 * unlike the FastAPI-proxy routes (`app/api/rules/route.ts`,
 * `app/api/subscription/route.ts`, etc.), this route only ever touches
 * Prisma directly — there is no equivalent FastAPI endpoint to forward to,
 * so there is nothing to mint a backend bearer token for. This mirrors
 * `lib/admin-guard.ts`'s `auth()`-first pattern for the 401 check, minus
 * the role check (any authenticated user, not just ADMIN, may set their
 * own theme).
 *
 * Also does not go through `resolveSession` (which additionally accepts
 * the Expo mobile app's `Authorization: Bearer` header) — the mobile app
 * has no theme-switcher UI yet (out of this task's scope per plan.md), so
 * there's no caller today that needs the bearer-token path. If mobile
 * theming is added in a future task, switching this route (and its guard)
 * to `resolveSession` is a small, isolated change.
 *
 * Body: `{ theme: string }` — validated against `isThemeName` from
 * `lib/design-tokens.ts` (the same typed source of truth the provider and
 * switcher use), so an unrecognized value is rejected with 400 rather than
 * silently written to the database.
 */
import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/auth";
import { isThemeName } from "@/lib/design-tokens";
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

  const theme = (body as Record<string, unknown> | null)?.theme;
  if (!isThemeName(theme)) {
    return NextResponse.json({ error: "invalid_theme" }, { status: 400 });
  }

  await prisma.user.update({
    where: { id: session.user.id },
    data: { themePreference: theme },
  });

  return NextResponse.json({ theme }, { status: 200 });
}
