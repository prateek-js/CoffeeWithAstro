/**
 * Admin rule-verification proxy route (Task 41).
 *
 * GET  /api/admin/verify — lists every saved kundli in the system (id,
 *                          name, owner email) via a direct Prisma query,
 *                          so the Rule Verification tab can offer the
 *                          admin a cross-user kundli picker. There is no
 *                          FastAPI admin-kundli-list endpoint, and Task
 *                          41's scope is frontend-only, so — following the
 *                          Prisma-enrichment precedent already established
 *                          by `app/api/admin/rules/route.ts` and
 *                          `app/api/admin/users/route.ts` — this read-only
 *                          list is served straight from Prisma.
 *
 * POST /api/admin/verify — proxies a single-kundli rule evaluation to
 *                          FastAPI's real `POST /evaluate` pipeline (Task
 *                          16) with an ADMIN-role backend token, then
 *                          filters the grouped-match response down to the
 *                          one rule the admin is verifying. The admin's
 *                          backend token makes `rule_service.list_rules`
 *                          return every rule in the system, so any rule —
 *                          admin-authored or a private user rule — can be
 *                          verified. Matched rules keep their
 *                          `condition_tree` (the caller is an ADMIN, so
 *                          `evaluate.py`'s redaction does not apply); the
 *                          client uses it only for display.
 *
 * The client loops kundlis itself, calling this route once per selected
 * kundli — no batch endpoint is invented (per the task's scope note).
 *
 * Auth/role guard: see `lib/admin-guard.ts` — `/api/admin/*` is not covered
 * by `middleware.ts`'s matcher, so this route enforces its own 401/403.
 */
import { NextRequest, NextResponse } from "next/server";

import { requireAdminBackendToken } from "@/lib/admin-guard";
import { prisma } from "@/lib/prisma";
import { ordinaryKundliVisibility, partnerChartLookup, visibleOrdinaryKundli } from "@/lib/partner-chart-visibility";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export async function GET() {
  const guard = await requireAdminBackendToken();
  if ("error" in guard) return guard.error;

  const kundlis = await prisma.kundli.findMany({
    where: ordinaryKundliVisibility,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      placeOfBirth: true,
      user: { select: { email: true } },
    },
  });

  return NextResponse.json(
    kundlis.map((kundli) => ({
      id: kundli.id,
      name: kundli.name,
      place_of_birth: kundli.placeOfBirth,
      user_email: kundli.user?.email ?? null,
    })),
    { status: 200 },
  );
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

  const payload = (body ?? {}) as Record<string, unknown>;
  const kundliId = payload.kundli_id;
  const ruleId = payload.rule_id;

  if (typeof kundliId !== "string" || kundliId.length === 0) {
    return NextResponse.json({ error: "kundli_id is required" }, { status: 400 });
  }
  if (typeof ruleId !== "string" || ruleId.length === 0) {
    return NextResponse.json({ error: "rule_id is required" }, { status: 400 });
  }

  // Admins may verify against any saved kundli, but a stale/removed
  // kundli id should surface as a clean 404 before FastAPI is called.
  const stored = await prisma.kundli.findUnique({ where: { id: kundliId }, ...partnerChartLookup });
  const kundli = visibleOrdinaryKundli(stored);
  if (!kundli) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${API_BASE_URL}/evaluate`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${guard.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ kundli_id: kundliId }),
    });
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  if (!upstreamResponse.ok) {
    const data = await upstreamResponse.json().catch(() => null);
    return NextResponse.json(data, { status: upstreamResponse.status });
  }

  // `POST /evaluate` returns matched rules grouped by category name
  // (strength-descending within each group). Flatten and find the rule
  // under verification; its absence means "not matched" against this
  // kundli's chart.
  const grouped = (await upstreamResponse.json().catch(() => null)) as
    | Record<string, Array<Record<string, unknown>>>
    | null;

  if (!grouped) {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  for (const [categoryName, rules] of Object.entries(grouped)) {
    const match = rules.find((rule) => rule.id === ruleId);
    if (match) {
      return NextResponse.json(
        {
          kundli_id: kundliId,
          matched: true,
          category: categoryName,
          rule: match,
        },
        { status: 200 },
      );
    }
  }

  return NextResponse.json({ kundli_id: kundliId, matched: false }, { status: 200 });
}
