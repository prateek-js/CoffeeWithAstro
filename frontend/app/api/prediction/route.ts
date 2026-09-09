/**
 * Prediction Engine proxy route (plan.md Task 33).
 *
 * POST /api/prediction — proxies to FastAPI's `POST /prediction`.
 *
 * Auth.js's own session cookie is never forwarded to FastAPI (per Amendment
 * 2 / Task 11). Instead, this route resolves the current session once and
 * passes it into `getBackendToken(session)`, which mints a separate,
 * short-lived HS256 JWT for the `Authorization: Bearer` header on the
 * outbound FastAPI call. If there is no session, `getBackendToken` returns
 * `null` and this route returns 401 without minting a token or calling
 * FastAPI at all.
 *
 * Upstream status codes (404 unknown kundli, 403 not-owner, 402
 * quota_exhausted, 422 validation) are passed through verbatim so the
 * client can react to each — most importantly the 402, which opens the
 * token-purchase flow.
 */
import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/auth";
import { getBackendToken } from "@/lib/backend-token";
import { assertSameOrigin } from "@/lib/same-origin";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

interface PredictionRequestBody {
  kundli_id?: unknown;
  category?: unknown;
  question?: unknown;
}

export async function POST(request: NextRequest) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;

  const session = await auth();
  const token = await getBackendToken(session);
  if (!token) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: PredictionRequestBody;
  try {
    body = (await request.json()) as PredictionRequestBody;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  if (
    typeof body.kundli_id !== "string" ||
    body.kundli_id.length === 0 ||
    typeof body.category !== "string" ||
    body.category.trim().length === 0
  ) {
    return NextResponse.json(
      { error: "kundli_id and a non-empty category are required" },
      { status: 422 },
    );
  }

  // Only forward the fields the backend schema accepts. `question` is
  // optional and capped at 2000 chars by the backend Pydantic schema;
  // passed through only when a non-empty string is provided.
  const payload: Record<string, unknown> = {
    kundli_id: body.kundli_id,
    category: body.category,
  };
  if (typeof body.question === "string" && body.question.trim().length > 0) {
    payload.question = body.question;
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${API_BASE_URL}/prediction`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  const data = await upstreamResponse.json().catch(() => null);
  return NextResponse.json(data, { status: upstreamResponse.status });
}
