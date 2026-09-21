/**
 * Moon Cycle proxy route (TASK-021).
 *
 * GET /api/moon-cycle — proxies to FastAPI's `GET /daily-brew/moon-cycle`.
 * Global and kundli-independent: no `[id]` segment, no ownership check.
 */
import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/auth";
import { getBackendToken } from "@/lib/backend-token";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export async function GET(request: NextRequest) {
  const session = await auth();
  const token = await getBackendToken(session);
  if (!token) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const date = searchParams.get("date");

  let upstreamUrl = `${API_BASE_URL}/daily-brew/moon-cycle`;
  if (date) {
    upstreamUrl += `?date=${encodeURIComponent(date)}`;
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(upstreamUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  const data = await upstreamResponse.json().catch(() => null);
  return NextResponse.json(data, {
    status: upstreamResponse.status,
    headers: { "Cache-Control": "private, max-age=1800" },
  });
}
