/**
 * Chart proxy route.
 *
 * GET /api/chart/[id] — proxies to FastAPI's `GET /chart/{kundli_id}`, or,
 * when a `transit_date` query param is present, to FastAPI's
 * `POST /chart` with that date in the body. The split exists because the
 * backend's GET endpoint never computes transits (it hardcodes
 * `transit_date=None`; see `backend/app/routers/chart.py`) — only POST
 * accepts `transit_date`, and the backend caches per (kundli, house_system,
 * cache_date), so a transit request lands in its own cache slot and cannot
 * pollute the natal cache that the plain GET path reads.
 *
 * Auth.js's own session cookie is never forwarded to FastAPI (per Amendment
 * 2 / Task 11: it stays in its default encrypted-JWE form). Instead, this
 * route resolves the current session once and passes it into
 * `getBackendToken(session)`, which mints a separate, short-lived HS256 JWT
 * for the `Authorization: Bearer` header on the outbound FastAPI call. If
 * there is no session, `getBackendToken` returns `null` and this route
 * returns 401 without minting a token or calling FastAPI at all.
 *
 * Ownership is enforced here (defense in depth) — FastAPI's chart
 * endpoints (GET and POST) also enforce kundli ownership themselves
 * (404-before-403; GET was closed in Task 38, POST in the pre-deployment
 * BOLA residual fix): a kundli that exists but belongs to a different user
 * returns 403, matching the convention already established by
 * `app/api/kundli/[id]/route.ts`.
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

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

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

  const houseSystemParam = request.nextUrl.searchParams.get("house_system");
  const houseSystem = houseSystemParam === "W" ? "W" : "P";

  const transitDateParam = request.nextUrl.searchParams.get("transit_date");
  const transitDate =
    transitDateParam && ISO_DATE_PATTERN.test(transitDateParam) ? transitDateParam : null;

  let upstreamResponse: Response;
  try {
    if (transitDate) {
      // Backend POST /chart computes transits; GET /chart/{id} cannot.
      upstreamResponse = await fetch(`${API_BASE_URL}/chart`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          kundli_id: id,
          house_system: houseSystem,
          transit_date: transitDate,
        }),
      });
    } else {
      upstreamResponse = await fetch(
        `${API_BASE_URL}/chart/${id}?house_system=${houseSystem}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );
    }
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  // Passed through byte-for-byte, not re-parsed/re-serialized: on success
  // this is an AES-256-GCM-encrypted binary blob (see
  // backend/app/services/payload_crypto.py), and re-encoding it as JSON
  // would corrupt it. Error bodies (404/403/422 HTTPExceptions) are plain
  // JSON from FastAPI, forwarded unchanged via the same passthrough.
  const buf = await upstreamResponse.arrayBuffer();
  return new NextResponse(buf, {
    status: upstreamResponse.status,
    headers: {
      "Content-Type":
        upstreamResponse.headers.get("content-type") ?? "application/octet-stream",
    },
  });
}
