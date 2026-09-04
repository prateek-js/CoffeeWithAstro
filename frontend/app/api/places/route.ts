/**
 * Place suggestion API for the kundli form's location autocomplete.
 *
 * GET /api/places?q=<query> — proxies to OpenStreetMap Nominatim's search
 * endpoint, returning up to 5 labelled candidates with coordinates.
 *
 * Server-side (not browser-direct) so the client never talks to Nominatim
 * itself — this keeps the app's User-Agent policy in one place and avoids
 * the browser sending third-party requests with user credentials attached.
 * The route still requires a session so an anonymous crawler can't use the
 * deployment as a free Nominatim proxy.
 */
import { NextRequest, NextResponse } from "next/server";

import { suggestPlaces } from "@/lib/api";
import { auth } from "@/auth";

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const query = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (query.length < 2) {
    return NextResponse.json([]);
  }

  const suggestions = await suggestPlaces(query);
  return NextResponse.json(suggestions);
}
