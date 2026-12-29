/**
 * Transit timeline access-check proxy route (TASK-035).
 *
 * GET /api/transit-timeline/access/[id] — checks the caller's Prisma-level
 * ownership of the kundli (404-before-403, mirroring
 * `app/api/kundli/[id]/route.ts`), then proxies to FastAPI's
 * `GET /transit-timeline/access/{kundli_id}` for the actual access decision
 * (Premium tier or an active purchased grant) plus the singleton pricing
 * config.
 *
 * Clone of `app/api/three-d-chart/access/[id]/route.ts` with the transit
 * timeline's default price/duration in the upstream-unreachable fallback.
 */
import { NextRequest, NextResponse } from "next/server";

import { getBackendToken } from "@/lib/backend-token";
import { prisma } from "@/lib/prisma";
import { partnerChartLookup, visibleOrdinaryKundli } from "@/lib/partner-chart-visibility";
import { resolveSession } from "@/lib/resolve-session";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  const session = await resolveSession(request);
  const token = await getBackendToken(session);
  if (!token || !session?.user?.id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const stored = await prisma.kundli.findUnique({ where: { id }, ...partnerChartLookup });
  const kundli = visibleOrdinaryKundli(stored);

  if (!kundli) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (kundli.userId !== session.user.id && session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(
      `${API_BASE_URL}/transit-timeline/access/${id}`,
      {
        headers: { Authorization: `Bearer ${token}` },
      },
    );
  } catch {
    if (session.user.role === "ADMIN") {
      return NextResponse.json({
        hasAccess: true,
        expiresAt: null,
        priceInRupees: 299,
        durationDays: 180,
        isPremium: true,
        has_access: true,
        is_premium: true,
      });
    }
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  const data = await upstreamResponse.json().catch(() => null);

  if (session.user.role === "ADMIN") {
    return NextResponse.json({
      priceInRupees: 299,
      durationDays: 180,
      ...data,
      hasAccess: true,
      expiresAt: null,
      isPremium: true,
      has_access: true,
      is_premium: true,
    });
  }

  return NextResponse.json(data, { status: upstreamResponse.status });
}
