/**
 * Public page-audience read route (TASK-055 follow-up).
 *
 * GET /api/profile-pages — the effective audience of every registered
 * page/tool plus the raw override map (`{ overrides: { ... } }`), so the
 * client chrome (ProfileProvider) can filter nav/palette entries with the
 * same decision the server gate enforces. Deliberately unauthenticated and
 * read-only, exactly like `/api/feature-flags`: both the web app and the
 * mobile app poll it, and a page→audience classification is not sensitive
 * (it is already observable from which routes redirect). Never cached —
 * admin changes must reach clients on their next poll. Admin edits go
 * through `/api/admin/profile-pages`.
 */
import { NextResponse } from "next/server";

import { loadAudienceOverrides } from "@/lib/profile-overrides-server";

export const dynamic = "force-dynamic";

export async function GET() {
  const overrides = await loadAudienceOverrides();
  return NextResponse.json(
    { overrides },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
