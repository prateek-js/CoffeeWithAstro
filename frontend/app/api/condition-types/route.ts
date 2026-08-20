/**
 * Condition-type collection proxy route.
 *
 * GET /api/condition-types — proxies to FastAPI's `GET /condition-types`
 *                             (list all condition types, including
 *                             admin-defined custom types, sorted by name).
 *
 * Deviation note (Task 15, see task-15-summary.md): not in Task 15's own
 * Files list — condition-type routes are listed under Task 16 (plan.md
 * line 421 area) — but Task 15's `ConditionForm` (rendered inside
 * `LeafConditionNode`) must fetch the condition-type dropdown's options
 * from `/api/condition-types` per its own acceptance criteria, so GET is
 * created here as an in-scope auto-fix. `POST /condition-types` (ADMIN
 * only, requirements.md #21) is intentionally NOT proxied here — creating
 * new condition types is the admin control panel's job (plan.md Task 17),
 * not the rule builder's, and Task 15 never calls it.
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
    upstreamResponse = await fetch(`${API_BASE_URL}/condition-types`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  const data = await upstreamResponse.json().catch(() => null);
  return NextResponse.json(data, { status: upstreamResponse.status });
}
