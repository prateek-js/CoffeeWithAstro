/**
 * Daily Brew proxy route.
 *
 * GET /api/daily-brew/[id] — proxies to FastAPI's `GET /daily-brew/{kundli_id}`.
 *
 * Auth.js's own session cookie is never forwarded to FastAPI (per Amendment
 * 2 / Task 11). Instead, this route resolves the current session once and
 * passes it into `getBackendToken(session)`, which mints a separate,
 * short-lived HS256 JWT for the `Authorization: Bearer` header on the
 * outbound FastAPI call. If there is no session, `getBackendToken` returns
 * `null` and this route returns 401 without minting a token or calling
 * FastAPI at all.
 *
 * Ownership is enforced here as well (mirroring `app/api/chart/[id]/route.ts`):
 * a kundli that exists but belongs to a different user returns 403.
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

export async function GET(_request: NextRequest, { params }: RouteParams) {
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

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${API_BASE_URL}/daily-brew/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  const data = await upstreamResponse.json().catch(() => null);
  return NextResponse.json(data, { status: upstreamResponse.status });
}
