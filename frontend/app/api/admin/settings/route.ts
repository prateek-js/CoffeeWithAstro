/**
 * Admin app-settings route (Task E).
 *
 * GET   /api/admin/settings — the singleton AppSettings row.
 * PATCH /api/admin/settings — update `maxFreeKundlis`.
 *
 * Unlike most `/api/admin/*` routes this is NOT a FastAPI proxy: kundli
 * limits are a frontend/Prisma concern (the `kundlis` table is
 * Next.js-owned; the backend has no settings model), so this route talks
 * to Prisma directly — the same precedent as `/api/admin/users`, which
 * also exists because the backend has no `User` model.
 *
 * `requireAdminBackendToken` is still used for its guard alone (CSRF check,
 * 401-before-403 session/role ordering, admin-UI password session); the
 * minted backend token it returns is discarded since FastAPI is never
 * called here.
 */
import { NextRequest, NextResponse } from "next/server";

import { requireAdminBackendToken } from "@/lib/admin-guard";
import { prisma } from "@/lib/prisma";

const APP_SETTINGS_ID = "singleton";

function clampMaxFreeKundlis(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    return null;
  }
  if (value < 1 || value > 1000) {
    return null;
  }
  return value;
}

export async function GET() {
  const guard = await requireAdminBackendToken();
  if ("error" in guard) return guard.error;

  const settings = await prisma.appSettings.upsert({
    where: { id: APP_SETTINGS_ID },
    update: {},
    create: { id: APP_SETTINGS_ID },
  });

  return NextResponse.json(
    { maxFreeKundlis: settings.maxFreeKundlis, updatedAt: settings.updatedAt },
    { status: 200 },
  );
}

export async function PATCH(request: NextRequest) {
  const guard = await requireAdminBackendToken(request);
  if ("error" in guard) return guard.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const maxFreeKundlis = clampMaxFreeKundlis(
    (body as Record<string, unknown>)?.maxFreeKundlis,
  );
  if (maxFreeKundlis === null) {
    return NextResponse.json(
      { error: "validation_error", fields: { maxFreeKundlis: "Must be a whole number between 1 and 1000." } },
      { status: 422 },
    );
  }

  const settings = await prisma.appSettings.upsert({
    where: { id: APP_SETTINGS_ID },
    update: { maxFreeKundlis },
    create: { id: APP_SETTINGS_ID, maxFreeKundlis },
  });

  return NextResponse.json(
    { maxFreeKundlis: settings.maxFreeKundlis, updatedAt: settings.updatedAt },
    { status: 200 },
  );
}
