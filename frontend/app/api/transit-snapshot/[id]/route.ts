/**
 * Transit snapshot proxy route.
 *
 * GET /api/transit-snapshot/[id]?timestamp=<unix seconds>&house_system=P|W
 * proxies to FastAPI's `GET /transit-snapshot/{kundli_id}`: the Swiss
 * Ephemeris positions of the nine grahas at that instant, expressed in both
 * the Lagna and Moon lenses with Ashtakavarga, Vedha and Dasha annotations.
 *
 * Auth, ownership and passthrough follow `app/api/chart/[id]/route.ts`
 * exactly: the Auth.js session is resolved once and exchanged for a
 * short-lived backend JWT (no session -> 401, FastAPI never called); a kundli
 * owned by someone else returns 403 (admins excepted); and the upstream body
 * is forwarded byte-for-byte because on success it is an AES-256-GCM
 * encrypted blob that must not be re-parsed as JSON.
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

const UNIX_SECONDS_PATTERN = /^\d{1,12}$/;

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

  const timestampParam = request.nextUrl.searchParams.get("timestamp");
  if (!timestampParam || !UNIX_SECONDS_PATTERN.test(timestampParam)) {
    return NextResponse.json({ error: "invalid_timestamp" }, { status: 400 });
  }

  const houseSystemParam = request.nextUrl.searchParams.get("house_system");
  const houseSystem = houseSystemParam === "W" ? "W" : "P";

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(
      `${API_BASE_URL}/transit-snapshot/${id}?timestamp=${timestampParam}&house_system=${houseSystem}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  const buf = await upstreamResponse.arrayBuffer();
  return new NextResponse(buf, {
    status: upstreamResponse.status,
    headers: {
      "Content-Type":
        upstreamResponse.headers.get("content-type") ?? "application/octet-stream",
    },
  });
}
