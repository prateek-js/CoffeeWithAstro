/**
 * Rule collection proxy route.
 *
 * GET  /api/rules — proxies to FastAPI's `GET /rules` (list rules visible
 *                    to the authenticated user: own rules + all admin
 *                    rules, per `backend/app/services/rule_service.py`)
 * POST /api/rules — proxies to FastAPI's `POST /rules` (create a rule
 *                    owned by the authenticated user)
 *
 * Deviation note (Task 15, see task-15-summary.md): this route was not in
 * Task 15's own Files list — it was listed under Task 16 (plan.md line
 * 421) — but Task 15's acceptance criteria require saving the rule builder
 * canvas via `POST /api/rules` and loading an existing rule via
 * `GET /api/rules/{id}`, so it's created here as an in-scope auto-fix.
 * Task 16, when implemented, should check whether this file already exists
 * before recreating it (only `/api/chart/[id]`, `/api/evaluate`, and
 * `/api/categories` remain unbuilt from its own Files list).
 *
 * Auth.js's own session cookie is never forwarded to FastAPI (per Amendment
 * 2 / Task 11): this route resolves the current session once and passes it
 * into `getBackendToken(session)`, which mints a separate, short-lived
 * HS256 JWT for the `Authorization: Bearer` header on the outbound FastAPI
 * call. If there is no session, `getBackendToken` returns `null` and this
 * route returns 401 without minting a token or calling FastAPI at all —
 * mirroring `app/api/chart/[id]/route.ts`'s established convention.
 *
 * Rule ownership/visibility scoping is FastAPI's business logic (via
 * `rule_service.py`), not re-implemented here: this route is a thin
 * pass-through of both the response body and status code, so FastAPI's
 * 401/403/422/etc. reach the client unchanged (see Task 13's
 * "Existence-leak design decision" for why `GET /rules/{id}` uses 403, not
 * 404, for a rule that exists but isn't visible to the caller).
 *
 * Known, tracked, out-of-scope issue (do not fix here): FastAPI's
 * `GET /rules` currently includes admin rules' full `condition_tree` in the
 * response to non-admin end users, when only name/sentiment/strength/
 * summary should be visible for those rules. This route does not need to
 * (and does not) make that leak any worse — it passes through exactly what
 * FastAPI returns.
 */
import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/auth";
import { getBackendToken } from "@/lib/backend-token";
import { assertSameOrigin } from "@/lib/same-origin";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export async function GET() {
  const session = await auth();
  const token = await getBackendToken(session);
  if (!token) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${API_BASE_URL}/rules`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  const data = await upstreamResponse.json().catch(() => null);
  return NextResponse.json(data, { status: upstreamResponse.status });
}

export async function POST(request: NextRequest) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;

  const session = await auth();
  const token = await getBackendToken(session);
  if (!token) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${API_BASE_URL}/rules`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  const data = await upstreamResponse.json().catch(() => null);
  return NextResponse.json(data, { status: upstreamResponse.status });
}
