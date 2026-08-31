/**
 * Barista Chat proxy route (plan.md Task 32).
 *
 * POST /api/ai/chat — proxies to FastAPI's `POST /ai/chat`.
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

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

interface ChatRequestBody {
  kundli_id?: unknown;
  message?: unknown;
  conversation_history?: unknown;
}

export async function POST(request: NextRequest) {
  const session = await auth();
  const token = await getBackendToken(session);
  if (!token) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: ChatRequestBody;
  try {
    body = (await request.json()) as ChatRequestBody;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  if (
    typeof body.kundli_id !== "string" ||
    body.kundli_id.length === 0 ||
    typeof body.message !== "string" ||
    body.message.trim().length === 0
  ) {
    return NextResponse.json(
      { error: "kundli_id and a non-empty message are required" },
      { status: 422 },
    );
  }

  // Only forward the fields the backend schema accepts; conversation_history
  // (if present) must be an array of {role, content} — validated loosely here
  // and strictly by FastAPI's Pydantic schema.
  const payload: Record<string, unknown> = {
    kundli_id: body.kundli_id,
    message: body.message,
  };
  if (Array.isArray(body.conversation_history)) {
    payload.conversation_history = body.conversation_history;
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${API_BASE_URL}/ai/chat`, {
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
