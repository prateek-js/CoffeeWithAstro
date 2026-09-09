/**
 * Rule item proxy route.
 *
 * GET    /api/rules/[id] — proxies to FastAPI's `GET /rules/{id}`
 * PATCH  /api/rules/[id] — proxies to FastAPI's `PATCH /rules/{id}`
 * DELETE /api/rules/[id] — proxies to FastAPI's `DELETE /rules/{id}`
 *
 * Deviation note (Task 15, see task-15-summary.md): this route was not in
 * Task 15's own Files list — it was listed under Task 16 (plan.md line
 * 421) — but Task 15's acceptance criteria require it (loading an existing
 * rule for the edit canvas via GET, saving edits via PATCH), so it's
 * created here as an in-scope auto-fix. DELETE is included too, even
 * though Task 15's UI doesn't call it, since it's trivial to add alongside
 * GET/PATCH and Task 16's rule list page will otherwise have to duplicate
 * this exact file. Task 16, when implemented, should check whether this
 * file already exists before recreating it.
 *
 * Auth.js's own session cookie is never forwarded to FastAPI (per Amendment
 * 2 / Task 11) — see `app/api/rules/route.ts`'s docstring for the full
 * rationale; the same `getBackendToken(session)` pattern is used here.
 *
 * Rule ownership/visibility scoping (own rules + all admin rules visible;
 * 403 — not 404 — for a rule that exists but isn't visible to the caller,
 * per Task 13's "Existence-leak design decision") is FastAPI's business
 * logic via `rule_service.py`, not re-implemented here: every handler below
 * is a thin pass-through of both the response body and status code, so
 * FastAPI's 401/403/404/422/etc. reach the client unchanged — this is what
 * the dispatch's Critical Context #2 means by "surface it correctly, not
 * swallow it into some other status."
 */
import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/auth";
import { getBackendToken } from "@/lib/backend-token";
import { assertSameOrigin } from "@/lib/same-origin";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, { params }: RouteParams) {
  const session = await auth();
  const token = await getBackendToken(session);
  if (!token) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${API_BASE_URL}/rules/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  const data = await upstreamResponse.json().catch(() => null);
  return NextResponse.json(data, { status: upstreamResponse.status });
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;

  const session = await auth();
  const token = await getBackendToken(session);
  if (!token) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${API_BASE_URL}/rules/${id}`, {
      method: "PATCH",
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

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;

  const session = await auth();
  const token = await getBackendToken(session);
  if (!token) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${API_BASE_URL}/rules/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  if (upstreamResponse.status === 204) {
    return new NextResponse(null, { status: 204 });
  }

  const data = await upstreamResponse.json().catch(() => null);
  return NextResponse.json(data, { status: upstreamResponse.status });
}
