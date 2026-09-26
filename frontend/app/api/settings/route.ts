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

import { getMaxFreeKundlis } from "@/lib/app-settings";

export async function GET() {
  const maxFreeKundlis = await getMaxFreeKundlis();
  return NextResponse.json({ maxFreeKundlis }, { status: 200 });
}
