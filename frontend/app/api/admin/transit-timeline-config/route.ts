/**
 * Admin transit timeline pricing config proxy route (TASK-035).
 *
 * GET   /api/admin/transit-timeline-config — proxies to FastAPI's
 *                                             `GET /admin/transit-timeline-config`
 *                                             (view the singleton pricing
 *                                             config).
 * PATCH /api/admin/transit-timeline-config — proxies to FastAPI's
 *                                             `PATCH /admin/transit-timeline-config`
 *                                             (partial update of
 *                                             priceInRupees/durationDays;
 *                                             FastAPI's own `require_admin`
 *                                             dependency also enforces ADMIN
 *                                             role there).
 *
 * The config stays dual-mirrored (Prisma + SQLAlchemy) since FastAPI reads
 * it server-side for payment pricing and the access-check endpoint — this
 * route never talks to Prisma directly.
 *
 * Clone of `app/api/admin/three-d-chart-config/route.ts`.
 */
import { NextRequest, NextResponse } from "next/server";

import { requireAdminBackendToken } from "@/lib/admin-guard";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export async function GET() {
  const guard = await requireAdminBackendToken();
  if ("error" in guard) return guard.error;

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${API_BASE_URL}/admin/transit-timeline-config`, {
      headers: { Authorization: `Bearer ${guard.token}` },
    });
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  const data = await upstreamResponse.json().catch(() => null);
  return NextResponse.json(data, { status: upstreamResponse.status });
}

export async function PATCH(request: NextRequest) {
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
    upstreamResponse = await fetch(`${API_BASE_URL}/admin/transit-timeline-config`, {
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
