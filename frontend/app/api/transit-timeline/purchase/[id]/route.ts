/**
 * Transit timeline purchase proxy route (TASK-035).
 *
 * POST /api/transit-timeline/purchase/[id] — checks Prisma-level ownership
 * of the kundli (404-before-403), then forwards to FastAPI's
 * `POST /payments/initiate` with a fixed `kind: "transit_timeline"` and
 * `reference_id` set to the kundli id from the URL (never the request
 * body — this is what makes the ownership check meaningful; the generic
 * `/api/payments/initiate` route has no such check because it doesn't know
 * a `reference_id`'s kind ahead of time).
 *
 * Clone of `app/api/three-d-chart/purchase/[id]/route.ts`.
 */
import { NextRequest, NextResponse } from "next/server";

import { getBackendToken } from "@/lib/backend-token";
import { prisma } from "@/lib/prisma";
import { legacyMutableKundli, partnerChartLookup } from "@/lib/partner-chart-visibility";
import { assertSameOrigin } from "@/lib/same-origin";
import { resolveSession } from "@/lib/resolve-session";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

interface RouteParams {
  params: Promise<{ id: string }>;
}

interface PurchaseRequestBody {
  simulate_outcome?: unknown;
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;

  const session = await resolveSession(request);
  const token = await getBackendToken(session);
  if (!token || !session?.user?.id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const stored = await prisma.kundli.findUnique({ where: { id }, ...partnerChartLookup });
  const kundli = legacyMutableKundli(stored);

  if (!kundli) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (kundli.userId !== session.user.id && session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  let body: PurchaseRequestBody;
  try {
    body = (await request.json()) as PurchaseRequestBody;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const simulateOutcome = body.simulate_outcome === "fail" ? "fail" : "succeed";

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${API_BASE_URL}/payments/initiate`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        kind: "transit_timeline",
        reference_id: id,
        simulate_outcome: simulateOutcome,
      }),
    });
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  const data = await upstreamResponse.json().catch(() => null);
  return NextResponse.json(data, { status: upstreamResponse.status });
}
