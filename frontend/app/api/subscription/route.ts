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
 */
import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { getBackendToken } from "@/lib/backend-token";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export async function GET() {
  const session = await auth();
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
