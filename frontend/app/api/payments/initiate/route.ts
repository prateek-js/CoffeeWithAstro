/**
 * Payment-initiation proxy route (Task C).
 *
 * POST /api/payments/initiate — proxies to FastAPI's
 * `POST /payments/initiate`, which computes the price server-side from
 * `kind`/`reference_id` (never trusting a client-supplied amount) and
 * returns a PENDING payment plus a `redirect_url` for the client to
 * navigate to. Today that URL is always the simulated `/checkout/{id}`
 * page; when a real payment gateway is integrated later, only the backend
 * needs to change — `redirect_url` would instead be that gateway's
 * fully-qualified checkout URL, and this route and the checkout page are
 * unaffected either way.
 *
 * Auth.js's own session cookie is never forwarded to FastAPI (per Amendment
 * 2 / Task 11) — the same `resolveSession(request)` + `getBackendToken`
 * pattern as `app/api/subscription/purchase-pack/route.ts`, so the route
 * accepts both the web cookie session and the Expo mobile app's
 * `Authorization: Bearer` header.
 *
 * Upstream status codes are passed through verbatim — most importantly the
 * 422 `unknown_kind`/`unknown_reference` errors for a bad `kind` or
 * `reference_id`.
 */
import { NextRequest, NextResponse } from "next/server";

import { getBackendToken } from "@/lib/backend-token";
import { assertSameOrigin } from "@/lib/same-origin";
import { resolveSession } from "@/lib/resolve-session";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

interface InitiatePaymentRequestBody {
  kind?: unknown;
  reference_id?: unknown;
  simulate_outcome?: unknown;
  discount_code?: unknown;
}

export async function POST(request: NextRequest) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;

  const session = await resolveSession(request);
  const token = await getBackendToken(session);
  if (!token) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: InitiatePaymentRequestBody;
  try {
    body = (await request.json()) as InitiatePaymentRequestBody;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  if (typeof body.kind !== "string" || body.kind.length === 0) {
    return NextResponse.json({ error: "kind is required" }, { status: 422 });
  }
  if (typeof body.reference_id !== "string" || body.reference_id.length === 0) {
    return NextResponse.json({ error: "reference_id is required" }, { status: 422 });
  }
  const simulateOutcome = body.simulate_outcome === "fail" ? "fail" : "succeed";

  const discountCode =
    typeof body.discount_code === "string" && body.discount_code.length > 0
      ? body.discount_code
      : undefined;

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${API_BASE_URL}/payments/initiate`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        kind: body.kind,
        reference_id: body.reference_id,
        simulate_outcome: simulateOutcome,
        ...(discountCode ? { discount_code: discountCode } : {}),
      }),
    });
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  const data = await upstreamResponse.json().catch(() => null);
  return NextResponse.json(data, { status: upstreamResponse.status });
}
