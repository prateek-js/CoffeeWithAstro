/**
 * Public subscription-plan list proxy route (Task D).
 *
 * GET /api/subscription/plans — proxies to FastAPI's
 * `GET /subscription/plans` (active plans only). Deliberately unauthenticated
 * — this backs the public `/pricing` marketing page, which must render for
 * logged-out visitors. No guard, no bearer token: straight passthrough.
 */
import { NextResponse } from "next/server";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export async function GET() {
  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${API_BASE_URL}/subscription/plans`);
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  const data = await upstreamResponse.json().catch(() => null);
  return NextResponse.json(data, { status: upstreamResponse.status });
}
