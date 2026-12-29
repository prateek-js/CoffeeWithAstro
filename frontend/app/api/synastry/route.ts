/**
 * Synastry (Ashta Koota) proxy route.
 *
 * POST /api/synastry — proxies to FastAPI's `POST /synastry`.
 *
 * Auth.js's own session cookie is never forwarded to FastAPI (per Amendment
 * 2 / Task 11). Instead, this route resolves the current session once and
 * passes it into `getBackendToken(session)`, which mints a separate,
 * short-lived HS256 JWT for the `Authorization: Bearer` header on the
 * outbound FastAPI call. If there is no session, `getBackendToken` returns
 * `null` and this route returns 401 without minting a token or calling
 * FastAPI at all.
 *
 * Both kundli IDs in the request body are checked for ownership here too
 * (mirroring `app/api/chart/[id]/route.ts`), so a caller can never even
 * reach FastAPI with a kundli they do not own — FastAPI's own 404/403
 * handling remains as the authoritative backstop.
 */
import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/auth";
import { getBackendToken } from "@/lib/backend-token";
import { prisma } from "@/lib/prisma";
import { visibleOrdinaryKundli } from "@/lib/partner-chart-visibility";
import { assertSameOrigin } from "@/lib/same-origin";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

interface SynastryProxyBody {
  kundli_id_a?: unknown;
  kundli_id_b?: unknown;
}

export async function POST(request: NextRequest) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;

  const session = await auth();
  const token = await getBackendToken(session);
  if (!token) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: SynastryProxyBody;
  try {
    body = (await request.json()) as SynastryProxyBody;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const kundliIdA = typeof body.kundli_id_a === "string" ? body.kundli_id_a : null;
  const kundliIdB = typeof body.kundli_id_b === "string" ? body.kundli_id_b : null;
  if (!kundliIdA || !kundliIdB) {
    return NextResponse.json(
      { error: "validation_error", detail: "kundli_id_a and kundli_id_b are required" },
      { status: 422 },
    );
  }

  // Ownership check for both kundlis before proxying (FastAPI enforces the
  // same rules authoritatively; this keeps wrong-owner traffic off the
  // upstream and yields consistent 403/404 semantics).
  const kundlis = await prisma.kundli.findMany({
    where: { id: { in: [kundliIdA, kundliIdB] } },
    select: { id: true, userId: true, partnerChart: { select: { status: true } } },
  });
  for (const kundliId of [kundliIdA, kundliIdB]) {
    const stored = kundlis.find((k) => k.id === kundliId) ?? null;
    const kundli = visibleOrdinaryKundli(stored);
    if (!kundli) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    if (kundli.userId !== session?.user?.id && session?.user?.role !== "ADMIN") {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${API_BASE_URL}/synastry`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ kundli_id_a: kundliIdA, kundli_id_b: kundliIdB }),
    });
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  const data = await upstreamResponse.json().catch(() => null);
  return NextResponse.json(data, { status: upstreamResponse.status });
}
