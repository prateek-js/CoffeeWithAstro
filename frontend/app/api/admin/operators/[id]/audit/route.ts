import type { NextRequest } from "next/server";

import { listOperatorAudit } from "@/lib/operator-accounts";
import { requireOperatorAdministrator } from "@/lib/operator-guard";
import { operatorErrorResponse, operatorJson } from "@/lib/operator-route";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: RouteContext) {
  const guard = await requireOperatorAdministrator();
  if ("error" in guard) return guard.error;
  try {
    const { id } = await params;
    const events = await listOperatorAudit(id, {});
    return operatorJson({
      events: events.map((event) => ({
        ...event,
        createdAt: event.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    return operatorErrorResponse(error);
  }
}
