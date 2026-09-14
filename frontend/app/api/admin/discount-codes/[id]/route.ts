/**
 * Admin discount-code item proxy route (Task D).
 *
 * PATCH /api/admin/discount-codes/[id] — proxies to FastAPI's
 * `PATCH /admin/discount-codes/{code_id}` (partial update of
 * max_redemptions/active/expires_at; FastAPI's own `require_admin`
 * dependency also enforces ADMIN role there).
 *
 * Clone of `app/api/admin/users/[id]/subscription/route.ts`'s PATCH pattern.
 */
import { NextRequest, NextResponse } from "next/server";

import { requireAdminBackendToken } from "@/lib/admin-guard";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  const guard = await requireAdminBackendToken(request);
  if ("error" in guard) return guard.error;

  const { id } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${API_BASE_URL}/admin/discount-codes/${id}`, {
      method: "PATCH",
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
