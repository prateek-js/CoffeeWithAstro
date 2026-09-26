/**
 * Subscription-plan purchase proxy route (TASK-029).
 *
 * POST /api/subscription/purchase-plan — proxies to FastAPI's
 * `POST /subscription/purchase-plan`, promoting the caller to PREMIUM and
 * crediting the requested plan's included Astro Credits. This is mobile's
 * SIMULATED instant-buy path (mirroring `purchase-pack`'s route below) —
 * no payment provider is contacted; the web app buys plans through the
 * real checkout flow (`POST /api/payments/initiate` + `/checkout/[id]`
 * polling) instead.
 *
 * Same auth pattern as `app/api/subscription/purchase-pack/route.ts`:
 * `resolveSession(request)` + `getBackendToken`, so the route accepts both
 * the web cookie session and the Expo mobile app's `Authorization: Bearer`
 * header.
 *
 * Upstream status codes are passed through verbatim — most importantly
 * 422 `unknown_plan` for a slug the backend catalog doesn't recognize and
 * 402 for a row-less (fail-closed) caller.
 */
import { NextRequest, NextResponse } from "next/server";

import { getBackendToken } from "@/lib/backend-token";
import { assertSameOrigin } from "@/lib/same-origin";
import { resolveSession } from "@/lib/resolve-session";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

interface PurchasePlanRequestBody {
  slug?: unknown;
}

export async function POST(request: NextRequest) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;

  const session = await resolveSession(request);
  const token = await getBackendToken(session);
  if (!token) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: PurchasePlanRequestBody;
  try {
    body = (await request.json()) as PurchasePlanRequestBody;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  if (typeof body.slug !== "string" || body.slug.length === 0) {
    return NextResponse.json(
      { error: "slug is required" },
      { status: 422 },
    );
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(
      `${API_BASE_URL}/subscription/purchase-plan`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ slug: body.slug }),
      },
    );
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  const data = await upstreamResponse.json().catch(() => null);
  return NextResponse.json(data, { status: upstreamResponse.status });
}
