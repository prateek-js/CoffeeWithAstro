/**
 * Admin discount-code collection proxy route (Task D).
 *
 * GET  /api/admin/discount-codes — proxies to FastAPI's
 *                                    `GET /admin/discount-codes`
 *                                    (list every code).
 * POST /api/admin/discount-codes — proxies to FastAPI's
 *                                    `POST /admin/discount-codes`
 *                                    (create a new code; FastAPI's own
 *                                    `require_admin` dependency also
 *                                    enforces ADMIN role there).
 *
 * Clone of `app/api/admin/categories/route.ts`'s GET/POST pattern.
 */
import { NextRequest, NextResponse } from "next/server";

import { requireAdminBackendToken } from "@/lib/admin-guard";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export async function GET() {
  const guard = await requireAdminBackendToken();
  if ("error" in guard) return guard.error;

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${API_BASE_URL}/admin/discount-codes`, {
      headers: { Authorization: `Bearer ${guard.token}` },
    });
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  const data = await upstreamResponse.json().catch(() => null);
  return NextResponse.json(data, { status: upstreamResponse.status });
}

export async function POST(request: NextRequest) {
  const guard = await requireAdminBackendToken(request);
  if ("error" in guard) return guard.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${API_BASE_URL}/admin/discount-codes`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${guard.token}`,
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
