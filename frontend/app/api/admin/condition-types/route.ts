/**
 * Admin condition-type collection proxy route (Task 17).
 *
 * GET  /api/admin/condition-types — proxies to FastAPI's
 *                                    `GET /condition-types` (list all
 *                                    condition types).
 * POST /api/admin/condition-types — proxies to FastAPI's
 *                                    `POST /condition-types` (create a new
 *                                    condition type; FastAPI's own
 *                                    `require_admin` dependency also
 *                                    enforces ADMIN role there, 403
 *                                    otherwise).
 *
 * Does not add new FastAPI endpoints — reuses the existing
 * `GET/POST /condition-types` built in Task 13, per plan.md's own scope
 * note for this task. This is a distinct route from
 * `app/api/condition-types/route.ts` (Task 15's auto-fix, GET-only, used
 * by the rule builder's condition-type dropdown for any authenticated
 * user): that route is intentionally left untouched, since non-admin users
 * still need it. This route gives the admin control panel its own
 * self-contained, admin-only namespace with the POST it's allowed to call.
 *
 * Auth/role guard: see `lib/admin-guard.ts`'s docstring for why this route
 * enforces its own 401/403 rather than relying only on `middleware.ts`
 * (whose `/admin/:path*` matcher does not cover `/api/admin/*`).
 *
 * Auth.js's own session cookie is never forwarded to FastAPI (per Amendment
 * 2 / Task 11) — the bearer token is minted via `getBackendToken` inside
 * `requireAdminBackendToken()`.
 */
import { NextRequest, NextResponse } from "next/server";

import { requireAdminBackendToken } from "@/lib/admin-guard";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export async function GET() {
  const guard = await requireAdminBackendToken();
  if ("error" in guard) return guard.error;

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${API_BASE_URL}/condition-types`, {
      headers: { Authorization: `Bearer ${guard.token}` },
    });
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  const data = await upstreamResponse.json().catch(() => null);
  return NextResponse.json(data, { status: upstreamResponse.status });
}

export async function POST(request: NextRequest) {
  const guard = await requireAdminBackendToken(request);
  if ("error" in guard) return guard.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${API_BASE_URL}/condition-types`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${guard.token}`,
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
