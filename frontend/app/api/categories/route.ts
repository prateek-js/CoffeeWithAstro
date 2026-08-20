/**
 * Category collection proxy route.
 *
 * GET /api/categories — proxies to FastAPI's `GET /categories` (list all
 *                        rule categories). Used by the rules list page
 *                        (`RulesList`) to resolve each rule's
 *                        `category_id` into a display name for its badge.
 *
 * Not needed by the evaluation results page: `POST /evaluate`'s response
 * (backend/app/routers/evaluate.py) is already grouped by category *name*
 * server-side, so `ResultsView` never needs a categories fetch of its own.
 *
 * `POST /categories` (ADMIN only, category creation) is intentionally NOT
 * proxied here — Task 16's rules list/run-rules/results pages never create
 * categories; that's the admin control panel's job (plan.md Task 17).
 *
 * Auth.js's own session cookie is never forwarded to FastAPI (per Amendment
 * 2 / Task 11) — see `app/api/rules/route.ts`'s docstring for the full
 * rationale; the same `getBackendToken(session)` pattern is used here.
 */
import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { getBackendToken } from "@/lib/backend-token";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export async function GET() {
  const session = await auth();
  const token = await getBackendToken(session);
  if (!token) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${API_BASE_URL}/categories`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  const data = await upstreamResponse.json().catch(() => null);
  return NextResponse.json(data, { status: upstreamResponse.status });
}
