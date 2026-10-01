/**
 * Public app-settings proxy route (TASK-030).
 *
 * GET /api/settings — exposes the admin-configurable `maxFreeKundlis` value
 * (`lib/app-settings.ts`) so free-tier limit UI can be proactive instead of
 * only reacting to the `kundli_limit_reached` 403. Deliberately unauthenticated
 * and read-only — the value is already indirectly public via that 403's
 * `limit` field, and this backs both the web dashboard and mobile (which has
 * no session cookie to send). Distinct from `/api/admin/settings`, which is
 * admin-guarded and also supports `PATCH`.
 */
import { NextResponse } from "next/server";

import { DEFAULT_MAX_FREE_KUNDLIS, getMaxFreeKundlis } from "@/lib/app-settings";

export async function GET() {
  // Fail safe (2026-10 review fix): a DB hiccup must degrade to the
  // migration default rather than surface as an unhandled 500 on a
  // public, unauthenticated route that the web dashboard and mobile both
  // poll for the free-tier limit UI.
  let maxFreeKundlis: number;
  try {
    maxFreeKundlis = await getMaxFreeKundlis();
  } catch {
    maxFreeKundlis = DEFAULT_MAX_FREE_KUNDLIS;
  }
  return NextResponse.json({ maxFreeKundlis }, { status: 200 });
}
