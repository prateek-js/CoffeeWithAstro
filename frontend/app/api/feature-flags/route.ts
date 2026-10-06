/**
 * Public feature-flag read route (TASK-039).
 *
 * GET /api/feature-flags — the resolved mode of every registered flag
 * (`{ flags: { navatara_report: "FREE", ... } }`). Deliberately
 * unauthenticated and read-only, like `/api/settings`: both the web app and
 * the mobile app (no cookie session) poll it, and a flag's mode is not
 * sensitive. Never cached — admin changes must reach clients on their next
 * poll. Admin edits go through `/api/admin/feature-flags`.
 */
import { NextResponse } from "next/server";

import { loadFeatureModes } from "@/lib/feature-flags-server";

export const dynamic = "force-dynamic";

export async function GET() {
  const flags = await loadFeatureModes();
  return NextResponse.json({ flags }, { status: 200, headers: { "Cache-Control": "no-store" } });
}
