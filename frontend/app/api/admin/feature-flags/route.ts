/**
 * Admin feature-flag route (TASK-039).
 *
 * GET   /api/admin/feature-flags — every registered flag with its metadata,
 *                                  current mode and whether it is overridden.
 * PATCH /api/admin/feature-flags — `{ key, mode }` sets an override;
 *                                  `{ key, mode: null }` resets the flag to
 *                                  its registry default (deletes the row).
 *
 * Prisma-direct rather than a FastAPI proxy — same precedent as
 * `/api/admin/settings`; `requireAdminBackendToken` is used for its guard
 * alone (CSRF check, 401-before-403, admin-UI password session).
 */
import { NextRequest, NextResponse } from "next/server";

import { requireAdminBackendToken } from "@/lib/admin-guard";
import {
  FEATURE_FLAGS,
  FEATURE_KEYS,
  FEATURE_MODES,
  isFeatureKey,
  isFeatureMode,
  type FeatureKey,
} from "@/lib/feature-flags";
import { loadFeatureModes } from "@/lib/feature-flags-server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

async function listFlags() {
  const [modes, rows] = await Promise.all([loadFeatureModes(), prisma.featureFlag.findMany()]);
  const updatedAtByKey = new Map(rows.map((row) => [row.key, row.updatedAt]));
  const overridden = new Set(rows.map((row) => row.key));

  return FEATURE_KEYS.map((key: FeatureKey) => ({
    key,
    label: FEATURE_FLAGS[key].label,
    description: FEATURE_FLAGS[key].description,
    defaultMode: FEATURE_FLAGS[key].defaultMode,
    mode: modes[key],
    // A stored row with an unrecognised mode is ignored by the resolver, so
    // only count it as an override when it actually changes behaviour.
    overridden: overridden.has(key) && modes[key] !== FEATURE_FLAGS[key].defaultMode,
    updatedAt: updatedAtByKey.get(key) ?? null,
  }));
}

export async function GET() {
  const guard = await requireAdminBackendToken();
  if ("error" in guard) return guard.error;

  return NextResponse.json({ flags: await listFlags(), modes: FEATURE_MODES }, { status: 200 });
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

  const { key, mode } = (body ?? {}) as Record<string, unknown>;

  if (!isFeatureKey(key)) {
    return NextResponse.json(
      { error: "validation_error", fields: { key: "Unknown feature flag." } },
      { status: 422 },
    );
  }
  if (mode !== null && !isFeatureMode(mode)) {
    return NextResponse.json(
      {
        error: "validation_error",
        fields: { mode: `Must be one of ${FEATURE_MODES.join(", ")}, or null to reset.` },
      },
      { status: 422 },
    );
  }

  if (mode === null) {
    await prisma.featureFlag.deleteMany({ where: { key } });
  } else {
    await prisma.featureFlag.upsert({
      where: { key },
      update: { mode },
      create: { key, mode },
    });
  }

  return NextResponse.json({ flags: await listFlags(), modes: FEATURE_MODES }, { status: 200 });
}
