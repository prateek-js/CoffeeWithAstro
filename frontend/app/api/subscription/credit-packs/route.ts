/**
 * Public credit-pack list proxy route (Task G).
 *
 * GET /api/subscription/credit-packs — proxies to FastAPI's
 * `GET /subscription/credit-packs` (active packs only). Deliberately
 * unauthenticated — this backs the token-purchase modal, which renders for
 * logged-out visitors too (they're redirected to /signin only when they
 * click Buy). Straight passthrough.
 */
import { NextResponse } from "next/server";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export async function GET() {
  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${API_BASE_URL}/subscription/credit-packs`);
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  const data = await upstreamResponse.json().catch(() => null);
  return NextResponse.json(data, { status: upstreamResponse.status });
}
