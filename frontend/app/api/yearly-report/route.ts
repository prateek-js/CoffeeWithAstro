/**
 * Yearly report proxy route.
 *
 * POST /api/yearly-report — proxies the JSON body ({ kundli_id, year }) to
 * FastAPI's `POST /yearly-report`. Auth.js's own session cookie is never
 * forwarded to FastAPI: the route resolves the current session once and
 * passes it into `getBackendToken(session)`, which mints a separate,
 * short-lived HS256 JWT for the outbound call. No session -> 401 without
 * touching FastAPI.
 *
 * Upstream status codes (402 quota_exhausted, 403 not-owner, 404 unknown
 * kundli, 422 bad year / unusable chart) are passed through verbatim so
 * the client can react to each - most importantly the 402, which opens the
 * token-purchase flow, and the 422, which the hook maps to a friendly
 * out-of-range message.
 */
import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/auth";
import { getBackendToken } from "@/lib/backend-token";
import { assertSameOrigin } from "@/lib/same-origin";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export async function POST(request: NextRequest) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;

  const session = await auth();
  const token = await getBackendToken(session);
  if (!token) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "a JSON body is required" }, { status: 422 });
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${API_BASE_URL}/yearly-report`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  const data = await upstreamResponse.json().catch(() => null);
  return NextResponse.json(data, { status: upstreamResponse.status });
}
