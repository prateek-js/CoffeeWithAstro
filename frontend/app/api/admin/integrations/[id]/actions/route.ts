import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { requireAdminBackendToken } from "@/lib/admin-guard";
import { measureIntegrationManagement } from "@/lib/integration-metrics";
import {
  resetIntegrationPassword,
  revokeIntegrationGrant,
  setIntegrationDisabled,
} from "@/lib/integration-accounts";

const MAX_BODY_BYTES = 16_384;

type RouteContext = { params: Promise<{ id: string }> };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(body: Record<string, unknown>, expected: string[]) {
  const keys = Object.keys(body);
  return keys.length === expected.length && keys.every((key) => expected.includes(key));
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  const guard = await requireAdminBackendToken(request);
  if ("error" in guard) return guard.error;

  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, "utf8") > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "body_too_large" }, { status: 413 });
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  if (!isRecord(body) || typeof body.action !== "string") {
    return NextResponse.json({ error: "validation_error" }, { status: 422 });
  }

  const { id } = await params;

  try {
    if (body.action === "reset_password" && hasExactKeys(body, ["action"])) {
      const result = await measureIntegrationManagement("reset_password", () =>
        resetIntegrationPassword(guard.actorUserId, id),
      );
      return NextResponse.json(result);
    }

    if (
      body.action === "set_disabled" &&
      hasExactKeys(body, ["action", "disabled"]) &&
      typeof body.disabled === "boolean"
    ) {
      const disabled = body.disabled;
      await measureIntegrationManagement(disabled ? "disable" : "enable", () =>
        setIntegrationDisabled(guard.actorUserId, id, disabled),
      );
      return NextResponse.json({ status: "ok" });
    }

    if (
      body.action === "revoke_grant" &&
      hasExactKeys(body, ["action", "grantId"]) &&
      typeof body.grantId === "string" &&
      body.grantId.length > 0
    ) {
      const grantId = body.grantId;
      await measureIntegrationManagement("revoke_grant", () =>
        revokeIntegrationGrant(guard.actorUserId, id, grantId),
      );
      return NextResponse.json({ status: "ok" });
    }

    return NextResponse.json({ error: "validation_error" }, { status: 422 });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === "Integration account not found" ||
        error.message === "Integration grant not found")
    ) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
