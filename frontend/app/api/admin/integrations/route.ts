import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { requireAdminBackendToken } from "@/lib/admin-guard";
import { provisionIntegration } from "@/lib/integration-accounts";
import { measureIntegrationManagement } from "@/lib/integration-metrics";
import { prisma } from "@/lib/prisma";

const MAX_BODY_BYTES = 16_384;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function GET() {
  const guard = await requireAdminBackendToken();
  if ("error" in guard) return guard.error;

  try {
    const integrations = await prisma.user.findMany({
      where: { accountKind: "INTEGRATION" },
      select: {
        id: true,
        integrationLogin: true,
        disabledAt: true,
        createdAt: true,
        subscription: { select: { tier: true } },
        agentGrants: {
          select: {
            id: true,
            clientId: true,
            scopes: true,
            createdAt: true,
            revokedAt: true,
          },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      integrations: integrations.map((integration) => ({
        id: integration.id,
        login: integration.integrationLogin ?? "",
        status: integration.disabledAt ? "DISABLED" : "ENABLED",
        tier: integration.subscription?.tier ?? "PREMIUM",
        createdAt: integration.createdAt,
        grants: integration.agentGrants.map((grant) => ({
          id: grant.id,
          clientId: grant.clientId,
          scopes: grant.scopes.split(/\s+/).filter(Boolean),
          createdAt: grant.createdAt,
          revokedAt: grant.revokedAt,
        })),
      })),
    });
  } catch {
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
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

  const keys = isRecord(body) ? Object.keys(body) : [];
  if (
    !isRecord(body) ||
    keys.length !== 2 ||
    !keys.every((key) => key === "login" || key === "displayName") ||
    typeof body.login !== "string" ||
    typeof body.displayName !== "string" ||
    body.login.trim().length === 0 ||
    body.displayName.trim().length === 0
  ) {
    return NextResponse.json({ error: "validation_error" }, { status: 422 });
  }

  const login = body.login;
  const displayName = body.displayName;

  try {
    const integration = await measureIntegrationManagement("provision", () =>
      provisionIntegration(guard.actorUserId, {
        login,
        displayName,
      }),
    );
    return NextResponse.json(integration, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "Integration login is already in use") {
      return NextResponse.json({ error: "login_taken" }, { status: 409 });
    }
    if (
      error instanceof Error &&
      (error.message === "Integration login must be 3-64 lowercase login characters" ||
        error.message === "Integration display name must be 1-120 characters")
    ) {
      return NextResponse.json({ error: "validation_error" }, { status: 422 });
    }
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
