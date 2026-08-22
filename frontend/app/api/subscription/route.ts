/**
 * Subscription proxy route.
 *
 * GET /api/subscription — proxies to FastAPI's `GET /subscription/me`,
 *                          returning the authenticated caller's
 *                          subscription tier, token balance, and
 *                          free-question usage.
 *
 * Auth.js's own session cookie is never forwarded to FastAPI (per Amendment
 * 2 / Task 11) — see `app/api/rules/route.ts`'s docstring for the full
 * rationale; the same `getBackendToken(session)` pattern is used here.
 *
 * The session itself is resolved via `resolveSession(request)` rather than
 * `auth()` directly, so this route is reachable from both the web app
 * (Auth.js cookie session) and the Expo mobile app (Task 22), which has no
 * cookie jar and instead sends an `Authorization: Bearer <token>` header —
 * see `frontend/lib/resolve-session.ts` and its existing use in
 * `app/api/kundli/route.ts`.
 */
import { NextRequest, NextResponse } from "next/server";

import { getBackendToken } from "@/lib/backend-token";
import { resolveSession } from "@/lib/resolve-session";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

// `request` defaults to a request with no `Authorization` header (rather
// than being typed as optional) so this handler's exported type still
// satisfies Next.js's generated route-handler signature check, which
// requires a plain `NextRequest` parameter, not `NextRequest | undefined`.
// Next.js's runtime always calls this with a real request; the default only
// matters for this route's own tests, which call `GET()` with no arguments —
// see `app/api/kundli/route.ts` for the same convention.
export async function GET(
  request: NextRequest = new NextRequest("http://localhost/api/subscription"),
) {
  const session = await resolveSession(request);
  const token = await getBackendToken(session);
  if (!token) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${API_BASE_URL}/subscription/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  const data = await upstreamResponse.json().catch(() => null);
  return NextResponse.json(data, { status: upstreamResponse.status });
}
