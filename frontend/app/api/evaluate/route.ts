/**
 * Rule-evaluation proxy route.
 *
 * POST /api/evaluate — proxies to FastAPI's `POST /evaluate` (evaluate
 *                       every rule visible to the caller against a
 *                       kundli's chart, returning matched rules grouped by
 *                       category name and sorted by strength descending —
 *                       see backend/app/routers/evaluate.py).
 *
 * Auth.js's own session cookie is never forwarded to FastAPI (per Amendment
 * 2 / Task 11): this route resolves the current session once and passes it
 * into `getBackendToken(session)`, which mints a separate, short-lived
 * HS256 JWT for the `Authorization: Bearer` header on the outbound FastAPI
 * call. If there is no session, `getBackendToken` returns `null` and this
 * route returns 401 without minting a token or calling FastAPI at all —
 * mirroring the established convention in `app/api/rules/route.ts` and
 * `app/api/chart/[id]/route.ts`.
 *
 * The session itself is resolved via `resolveSession(request)` rather than
 * `auth()` directly, so this route is reachable from both the web app
 * (Auth.js cookie session) and the Expo mobile app (Task 22), which has no
 * cookie jar and instead sends an `Authorization: Bearer <token>` header —
 * see `frontend/lib/resolve-session.ts` and its existing use in
 * `app/api/kundli/route.ts`.
 *
 * Kundli ownership enforcement (design decision, not a Task 38 fix):
 * FastAPI's `/evaluate` endpoint resolves `kundli_id` via
 * `chart_service.generate_chart` with no ownership check of its own — the
 * same known, separately-tracked gap already flagged for
 * `backend/app/routers/chart.py` (memory/security_followups.md, scheduled
 * as plan.md Task 38, which is explicitly scoped to `chart.py` and
 * `rules.py` only — it does not mention `evaluate.py`). Since `kundli_id`
 * arrives in the POST body here rather than a path param, this route
 * applies the exact same local ownership check that
 * `app/api/chart/[id]/route.ts` (Task 12) already established for the
 * analogous case: a kundli that exists but belongs to a different user
 * returns 403, and a nonexistent kundli returns 404 — both resolved before
 * FastAPI is ever called. This is a new route being created by this task,
 * so applying the already-established pattern here is in-scope, not an
 * expansion of Task 38.
 */
import { NextRequest, NextResponse } from "next/server";

import { getBackendToken } from "@/lib/backend-token";
import { prisma } from "@/lib/prisma";
import { partnerChartLookup, visibleOrdinaryKundli } from "@/lib/partner-chart-visibility";
import { assertSameOrigin } from "@/lib/same-origin";
import { resolveSession } from "@/lib/resolve-session";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export async function POST(request: NextRequest) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;

  const session = await resolveSession(request);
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

  const kundliId =
    typeof body === "object" && body !== null && "kundli_id" in body
      ? (body as { kundli_id: unknown }).kundli_id
      : undefined;

  if (typeof kundliId !== "string" || kundliId.length === 0) {
    return NextResponse.json({ error: "kundli_id is required" }, { status: 400 });
  }

  const stored = await prisma.kundli.findUnique({ where: { id: kundliId }, ...partnerChartLookup });
  const kundli = visibleOrdinaryKundli(stored);
  if (!kundli) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (kundli.userId !== session?.user?.id && session?.user?.role !== "ADMIN") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${API_BASE_URL}/evaluate`, {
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
