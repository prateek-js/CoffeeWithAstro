/**
 * Admin page-audience override routes (TASK-055 follow-up).
 *
 * GET /api/admin/profile-pages — every registered classification target
 *   (PROFILE_PAGE_ENTRIES) with its effective audience: the admin override
 *   when a row exists, else the registry default. Feeds /admin/users' live
 *   editable legend.
 *
 * PATCH /api/admin/profile-pages — upsert one override:
 *   { "key": "/dashboard/chart", "audience": "both" }. The key must be a
 *   registered overrideKey and the audience a valid ProfileAudience
 *   (400 invalid_key / invalid_profile otherwise); Prisma-direct upsert,
 *   so the change applies on the user's next navigation (the gate re-reads
 *   per render).
 *
 * DELETE /api/admin/profile-pages?key=... — removes an override row,
 *   restoring the registry default (the legend's "reset to default").
 *
 * Guard: the same layering as every /api/admin/* route via
 * requireAdminBackendToken (same-origin CSRF → Auth.js session → ADMIN
 * role → admin-UI password session; 401 before 403). The backend bearer
 * token it mints is unused (no FastAPI call — `users`-adjacent page
 * classification is Prisma-owned) but keeps the guard ordering uniform.
 */
import { NextRequest, NextResponse } from "next/server";

import { requireAdminBackendToken } from "@/lib/admin-guard";
import { prisma } from "@/lib/prisma";
import {
  PROFILE_PAGE_ENTRIES,
  defaultAudienceForKey,
  isProfileAudience,
  resolveAudienceOverrides,
} from "@/lib/user-profile";

export async function GET() {
  const guard = await requireAdminBackendToken();
  if ("error" in guard) return guard.error;

  const rows = await prisma.profilePageOverride.findMany();
  const overrides = resolveAudienceOverrides(
    Object.fromEntries(rows.map((row) => [row.key, row.audience])),
  );

  return NextResponse.json(
    {
      pages: PROFILE_PAGE_ENTRIES.map((entry) => ({
        key: entry.overrideKey,
        href: entry.href,
        label: entry.label,
        description: entry.description,
        defaultAudience: entry.audience,
        audience: overrides[entry.overrideKey] ?? entry.audience,
        overridden: entry.overrideKey in overrides,
      })),
    },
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

  const key = (body as Record<string, unknown> | null)?.key;
  const audience = (body as Record<string, unknown> | null)?.audience;

  if (typeof key !== "string" || defaultAudienceForKey(key) === null) {
    return NextResponse.json(
      { error: "invalid_key" },
      { status: 400 },
    );
  }
  if (!isProfileAudience(audience)) {
    return NextResponse.json(
      { error: "invalid_profile", allowed: ["astrologer", "general", "both"] },
      { status: 400 },
    );
  }

  const row = await prisma.profilePageOverride.upsert({
    where: { key },
    create: { key, audience },
    update: { audience },
  });

  return NextResponse.json(row, { status: 200 });
}

export async function DELETE(request: NextRequest) {
  const guard = await requireAdminBackendToken(request);
  if ("error" in guard) return guard.error;

  const key = new URL(request.url).searchParams.get("key");
  if (typeof key !== "string" || defaultAudienceForKey(key) === null) {
    return NextResponse.json({ error: "invalid_key" }, { status: 400 });
  }

  // Idempotent: resetting an override that no longer exists is a no-op.
  await prisma.profilePageOverride.deleteMany({ where: { key } });

  return NextResponse.json({ key, reset: true }, { status: 200 });
}
