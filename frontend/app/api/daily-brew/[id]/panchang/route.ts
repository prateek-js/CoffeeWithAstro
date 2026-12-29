/**
 * Daily Brew Panchang proxy route.
 *
 * GET /api/daily-brew/[id]/panchang — proxies to FastAPI's `GET /daily-brew/panchang?kundli_id={id}`.
 */
import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/auth";
import { getBackendToken } from "@/lib/backend-token";
import { prisma } from "@/lib/prisma";
import { partnerChartLookup, visibleOrdinaryKundli } from "@/lib/partner-chart-visibility";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  const session = await auth();
  const token = await getBackendToken(session);
  if (!token) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const stored = await prisma.kundli.findUnique({ where: { id }, ...partnerChartLookup });
  const kundli = visibleOrdinaryKundli(stored);

  if (!kundli) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (kundli.userId !== session?.user?.id && session?.user?.role !== "ADMIN") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  // Extract optional query parameters (e.g. date) from the request URL
  const { searchParams } = new URL(request.url);
  const date = searchParams.get("date");

  let upstreamUrl = `${API_BASE_URL}/daily-brew/panchang?kundli_id=${id}`;
  if (date) {
    upstreamUrl += `&date=${encodeURIComponent(date)}`;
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
  return NextResponse.json(data, { status: upstreamResponse.status });
}
