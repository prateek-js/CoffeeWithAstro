import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { auth } from "@/auth";
import { requireAdminBackendToken } from "@/lib/admin-guard";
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
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    if (body.action === "reset_password" && hasExactKeys(body, ["action"])) {
      const result = await resetIntegrationPassword(session.user.id, id);
      return NextResponse.json(result);
    }

    if (
      body.action === "set_disabled" &&
      hasExactKeys(body, ["action", "disabled"]) &&
      typeof body.disabled === "boolean"
    ) {
      await setIntegrationDisabled(session.user.id, id, body.disabled);
      return NextResponse.json({ status: "ok" });
    }

    if (
      body.action === "revoke_grant" &&
      hasExactKeys(body, ["action", "grantId"]) &&
      typeof body.grantId === "string" &&
      body.grantId.length > 0
    ) {
      await revokeIntegrationGrant(session.user.id, id, body.grantId);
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
