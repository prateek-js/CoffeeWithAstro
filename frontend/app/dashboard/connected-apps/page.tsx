import { GlassCard } from "@/components/ui/GlassCard";
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { SCOPE_DESCRIPTIONS, isKnownScope } from "@/lib/oauth";
import { ConnectedAppsList } from "./ConnectedAppsList";

/**
 * Dashboard "Connected apps" page (TASK-053, Phase 2): every non-revoked
 * agent grant for the signed-in user, with the client name, the scopes it
 * holds in plain words, when it was connected, and a revoke control.
 *
 * The list is fetched server-side (session-authenticated, filtered by the
 * session's user id — other users' grants are unreachable by construction);
 * the revoke button is a client control posting to the same-origin-protected
 * DELETE /api/oauth/grants route (see lib/same-origin.ts for the CSRF
 * reasoning). "Last used" tracking is deferred: it needs a per-grant
 * column the backend updates per request, which is Phase 3 work alongside
 * the credit-cap enforcement — the list renders without it today.
 */
export default async function ConnectedAppsPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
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

  const rows = grants.map((grant) => ({
    id: grant.id,
    clientName: grant.oauthClient?.name ?? "Unknown app",
    scopes: grant.scopes
      .split(" ")
      .filter((scope) => scope.length > 0)
      .map((scope) => ({
        scope,
        description: isKnownScope(scope) ? SCOPE_DESCRIPTIONS[scope] : scope,
      })),
    dailyCreditCap: grant.dailyCreditCap,
    connectedAt: grant.createdAt.toISOString(),
  }));

  return (
    <div className="flex flex-col gap-6 pb-12">
      <div className="border-b border-border/50 pb-4">
        <h1 className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
          Connected apps
        </h1>
        <p className="mt-1 text-sm text-foreground/70">
          AI agents you have connected to your CoffeeWithAstro account. Each one
          can only do what you approved on its consent screen.
        </p>
      </div>

      <GlassCard className="p-6 sm:p-8">
        <ConnectedAppsList initialGrants={rows} />
      </GlassCard>
    </div>
  );
}
