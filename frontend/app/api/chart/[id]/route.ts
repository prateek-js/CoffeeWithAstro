/**
 * Chart proxy route.
 *
 * GET /api/chart/[id] — proxies to FastAPI's `GET /chart/{kundli_id}`.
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
  const kundli = await prisma.kundli.findUnique({ where: { id } });

  if (!kundli) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (kundli.userId !== session?.user?.id) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const houseSystemParam = request.nextUrl.searchParams.get("house_system");
  const houseSystem = houseSystemParam === "W" ? "W" : "P";

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(
      `${API_BASE_URL}/chart/${id}?house_system=${houseSystem}`,
      {
        headers: { Authorization: `Bearer ${token}` },
      },
    );
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  const data = await upstreamResponse.json().catch(() => null);
  return NextResponse.json(data, { status: upstreamResponse.status });
}
