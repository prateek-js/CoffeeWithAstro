import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin } from "@/lib/same-origin";

/**
 * Agent-grant management for the Connected apps dashboard page (TASK-053,
 * Phase 2).
 *
 * GET /api/oauth/grants — the signed-in user's non-revoked grants with the
 * client display name for each (the Connected apps list). Ownership is
 * implicit: the query filters on the session's user id, so another user's
 * grants are never even fetched, let alone returned.
 *
 * DELETE /api/oauth/grants?id=... — revoke: sets revokedAt on the grant
 * (killing its outstanding agent tokens at the backend's next request,
 * since get_agent_user re-reads the row) and revokes its live refresh
 * tokens so a stolen refresh token cannot mint new access tokens. Same-
 * origin checked (lib/same-origin.ts); ownership enforced by matching both
 * the grant id AND the session user id in the update's where-clause, so a
 * user revoking another user's grant id updates zero rows and gets 404 —
 * no information leak, no state change.
 */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const grants = await prisma.agentGrant.findMany({
    where: { userId: session.user.id, revokedAt: null },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      clientId: true,
      scopes: true,
      dailyCreditCap: true,
      createdAt: true,
      oauthClient: { select: { name: true } },
    },
  });

  return NextResponse.json({
    grants: grants.map((grant) => ({
      id: grant.id,
      clientName: grant.oauthClient?.name ?? grant.clientId,
      scopes: grant.scopes.split(" ").filter((scope) => scope.length > 0),
      dailyCreditCap: grant.dailyCreditCap,
      connectedAt: grant.createdAt.toISOString(),
    })),
  });
}

export async function DELETE(request: NextRequest) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;

  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const grantId = request.nextUrl.searchParams.get("id");
  if (!grantId) {
    return NextResponse.json({ error: "grant_id_required" }, { status: 400 });
  }

  const now = new Date();
  // Ownership in the WHERE clause: the update matches only this user's
  // grant. Another user's grant id yields count 0 → 404.
  const { count } = await prisma.agentGrant.updateMany({
    where: { id: grantId, userId: session.user.id, revokedAt: null },
    data: { revokedAt: now },
  });
  if (count === 0) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  // Kill the grant's refresh tokens too, so a revoked connection cannot be
  // silently revived by replaying a stored refresh token.
  await prisma.oauthRefreshToken.updateMany({
    where: { grantId, revokedAt: null },
    data: { revokedAt: now },
  });

  return NextResponse.json({ revoked: true }, { headers: { "Cache-Control": "no-store" } });
}
