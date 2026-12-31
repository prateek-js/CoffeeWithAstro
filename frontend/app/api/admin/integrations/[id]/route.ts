import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { requireAdminBackendToken } from "@/lib/admin-guard";
import { deleteIntegrationAccount } from "@/lib/integration-accounts";
import { measureIntegrationManagement } from "@/lib/integration-metrics";

type RouteContext = { params: Promise<{ id: string }> };

export async function DELETE(_request: NextRequest, { params }: RouteContext) {
  const guard = await requireAdminBackendToken(_request);
  if ("error" in guard) return guard.error;

  const { id } = await params;

  try {
    await measureIntegrationManagement("delete_account", () =>
      deleteIntegrationAccount(guard.actorUserId, id),
    );
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    if (error instanceof Error && error.message === "Integration account not found") {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
