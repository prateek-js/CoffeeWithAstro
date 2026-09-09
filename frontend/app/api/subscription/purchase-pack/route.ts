/**
 * Credit-pack purchase proxy route (plan.md Task 42).
 *
 * POST /api/subscription/purchase-pack — proxies to FastAPI's
 * `POST /subscription/purchase-pack`, crediting the requested pack's
 * base amount + bonus to the caller's `tokenBalance`. This is a SIMULATED
 * checkout end to end — no payment provider is contacted; real payment
 * integration is Task 43.
 *
 * Auth.js's own session cookie is never forwarded to FastAPI (per Amendment
 * 2 / Task 11) — the same `resolveSession(request)` + `getBackendToken`
 * pattern as `app/api/subscription/route.ts`, so the route accepts both the
 * web cookie session and the Expo mobile app's `Authorization: Bearer`
 * header.
 *
 * Upstream status codes are passed through verbatim — most importantly
 * 422 `unknown_pack` for a pack id the backend catalog doesn't recognize
 * and 402 for a row-less (fail-closed) caller.
 */
import { NextRequest, NextResponse } from "next/server";

import { getBackendToken } from "@/lib/backend-token";
import { assertSameOrigin } from "@/lib/same-origin";
import { resolveSession } from "@/lib/resolve-session";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

interface PurchasePackRequestBody {
  pack_id?: unknown;
}

export async function POST(request: NextRequest) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;

  const session = await resolveSession(request);
  const token = await getBackendToken(session);
  if (!token) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: PurchasePackRequestBody;
  try {
    body = (await request.json()) as PurchasePackRequestBody;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  if (typeof body.pack_id !== "string" || body.pack_id.length === 0) {
    return NextResponse.json(
      { error: "pack_id is required" },
      { status: 422 },
    );
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(
      `${API_BASE_URL}/subscription/purchase-pack`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ pack_id: body.pack_id }),
      },
    );
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  const data = await upstreamResponse.json().catch(() => null);
  return NextResponse.json(data, { status: upstreamResponse.status });
}
