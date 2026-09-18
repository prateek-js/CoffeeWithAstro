/**
 * 3D chart access-check proxy route (TASK-014).
 *
 * GET /api/three-d-chart/access/[id] — checks the caller's Prisma-level
 * ownership of the kundli (404-before-403, mirroring
 * `app/api/kundli/[id]/route.ts`), then proxies to FastAPI's
 * `GET /three-d-chart/access/{kundli_id}` for the actual access decision
 * (Premium tier or an active purchased grant) plus the singleton pricing
 * config.
 */
import { NextRequest, NextResponse } from "next/server";

import { getBackendToken } from "@/lib/backend-token";
import { prisma } from "@/lib/prisma";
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
  const kundli = await prisma.kundli.findUnique({ where: { id } });

  if (!kundli) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (kundli.userId !== session.user.id) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${API_BASE_URL}/three-d-chart/access/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  const data = await upstreamResponse.json().catch(() => null);
  return NextResponse.json(data, { status: upstreamResponse.status });
}
