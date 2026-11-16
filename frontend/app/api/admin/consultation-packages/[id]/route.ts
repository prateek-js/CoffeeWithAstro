/**
 * Admin consultation-package item proxy route.
 *
 * PATCH  /api/admin/consultation-packages/[id] — proxies FastAPI `PATCH /admin/consultation-packages/{id}`
 * DELETE /api/admin/consultation-packages/[id] — proxies FastAPI `DELETE /admin/consultation-packages/{id}`
 */
import { NextRequest, NextResponse } from "next/server";

import { requireAdminBackendToken } from "@/lib/admin-guard";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  const guard = await requireAdminBackendToken(request);
  if ("error" in guard) return guard.error;

  const { id } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(
      `${API_BASE_URL}/admin/consultation-packages/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${guard.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      },
    );
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  const data = await upstreamResponse.json().catch(() => null);
  return NextResponse.json(data, { status: upstreamResponse.status });
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  const guard = await requireAdminBackendToken(request);
  if ("error" in guard) return guard.error;

  const { id } = await params;

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(
      `${API_BASE_URL}/admin/consultation-packages/${encodeURIComponent(id)}`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${guard.token}` },
      },
    );
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  // A 204 has no body; NextResponse.json cannot emit one.
  if (upstreamResponse.status === 204) {
    return new NextResponse(null, { status: 204 });
  }

  const data = await upstreamResponse.json().catch(() => null);
  return NextResponse.json(data, { status: upstreamResponse.status });
}
