/**
 * Admin subscription-tier proxy route (Task 24).
 *
 * PATCH /api/admin/users/[id]/subscription — proxies to FastAPI's
 * `PATCH /admin/users/{id}/subscription` (`backend/app/routers/admin.py`),
 * which upserts the target user's `Subscription` row and enforces the
 * ADMIN-only check itself server-side. This route's own guard
 * (`requireAdminBackendToken`) additionally blocks non-admin callers before
 * a request ever reaches FastAPI, same as every other `/api/admin/*` route
 * — see `lib/admin-guard.ts`'s docstring for why `/api/admin/*` needs this
 * (it isn't covered by `middleware.ts`'s `/admin/:path*` matcher).
 *
 * Body/status pass-through follows `app/api/rules/[id]/route.ts`'s PATCH
 * handler exactly: the request body is forwarded as-is (FastAPI's own
 * `SubscriptionTierUpdate` Pydantic model validates `tier`, returning 422
 * on an invalid value), and the upstream response body/status are returned
 * unchanged.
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
    upstreamResponse = await fetch(`${API_BASE_URL}/admin/users/${id}/subscription`, {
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
