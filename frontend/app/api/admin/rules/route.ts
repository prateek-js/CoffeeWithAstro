/**
 * Admin all-rules proxy route (Task 17).
 *
 * GET /api/admin/rules — proxies to FastAPI's `GET /rules`, called with an
 * ADMIN-role backend token so `rule_service.list_rules`'s admin branch
 * returns *every* rule in the system (see that module's docstring), then
 * enriches each rule with its owner's email (`user_email`) via a single
 * Prisma lookup — FastAPI's `RuleResponse` only has `user_id`, and Task 17
 * does not add a new FastAPI endpoint to join that (plan.md's own scope
 * line: "Does not add new FastAPI endpoints ... uses existing
 * ... GET /rules"). Using Prisma directly from a Next.js API route for this
 * kind of read-only enrichment already has precedent in this codebase
 * (e.g. `app/api/chart/[id]/route.ts` and `app/api/evaluate/route.ts` both
 * query `prisma.kundli` directly for an ownership check) — this route does
 * the same thing for a display-only join, not a new architectural layer.
 *
 * Response shape is deliberately narrowed to `AdminRuleSummary`
 * (id/name/category_id/sentiment/strength/is_admin_rule/user_id/
 * user_email) — `condition_tree` is stripped before the response is ever
 * built, not merely left unrendered by the page. This admin page only
 * needs name/category/sentiment/strength/owner-email for attribution per
 * the task's explicit scope; the known, separately-tracked backend
 * over-exposure of `condition_tree` on `GET /rules` (scheduled as Task 38)
 * is not fixed here, but this route also never forwards it to the client,
 * following the same discipline `RuleCardData`/`MatchedRule` already
 * established in Task 16 (see those types' docstrings).
 *
 * No edit/delete is exposed here or on the page that consumes this route —
 * per plan.md's acceptance criteria, the all-rules view is attribution-only
 * (admins delete admin rules from the existing rules-list page, Task 16).
 *
 * Auth/role guard: see `lib/admin-guard.ts`'s docstring — `/api/admin/*` is
 * not covered by `middleware.ts`'s matcher, so this route enforces its own
 * 401/403.
 */
import { NextResponse } from "next/server";

import { requireAdminBackendToken } from "@/lib/admin-guard";
import { prisma } from "@/lib/prisma";
import type { AdminRuleSummary } from "@/types/admin";
import type { RawRule } from "@/types/rule-builder";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export async function GET() {
  const guard = await requireAdminBackendToken();
  if ("error" in guard) return guard.error;

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${API_BASE_URL}/rules`, {
      headers: { Authorization: `Bearer ${guard.token}` },
    });
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  if (!upstreamResponse.ok) {
    const data = await upstreamResponse.json().catch(() => null);
    return NextResponse.json(data, { status: upstreamResponse.status });
  }

  const rules = (await upstreamResponse.json().catch(() => [])) as RawRule[];

  const userIds = Array.from(new Set(rules.map((rule) => rule.user_id)));
  const users = userIds.length
    ? await prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, email: true },
      })
    : [];
  const emailById = new Map(users.map((user) => [user.id, user.email]));

  const summaries: AdminRuleSummary[] = rules.map((rule) => ({
    id: rule.id,
    name: rule.name,
    category_id: rule.category_id,
    sentiment: rule.sentiment,
    strength: rule.strength,
    is_admin_rule: rule.is_admin_rule,
    user_id: rule.user_id,
    user_email: emailById.get(rule.user_id) ?? null,
  }));

  return NextResponse.json(summaries, { status: 200 });
}
