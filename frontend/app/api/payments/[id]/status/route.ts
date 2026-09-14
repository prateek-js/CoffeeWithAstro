/**
 * Payment-status proxy route (Task C).
 *
 * GET /api/payments/[id]/status — proxies to FastAPI's
 * `GET /payments/{id}/status`, which lazily resolves the payment (flips
 * PENDING -> SUCCEEDED/FAILED and applies the kind's effect exactly once)
 * if its simulated delay has elapsed, then returns its current status.
 * The simulated checkout page polls this route while status is PENDING.
 *
 * Auth.js's own session cookie is never forwarded to FastAPI (per Amendment
 * 2 / Task 11) — the same `resolveSession(request)` + `getBackendToken`
 * pattern as `app/api/chart/[id]/route.ts`, so the route accepts both the
 * web cookie session and the Expo mobile app's `Authorization: Bearer`
 * header.
 *
 * Ownership is enforced entirely by the backend, which returns 404 (not
 * 403) for a payment_id that doesn't exist OR belongs to a different user
 * — the same response either way, so this route just passes that status
 * through rather than re-checking ownership itself.
 */
import { NextRequest, NextResponse } from "next/server";

import { getBackendToken } from "@/lib/backend-token";
import { resolveSession } from "@/lib/resolve-session";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  const session = await resolveSession(request);
  const token = await getBackendToken(session);
  if (!token) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${API_BASE_URL}/payments/${id}/status`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  const data = await upstreamResponse.json().catch(() => null);
  return NextResponse.json(data, { status: upstreamResponse.status });
}
