import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { GlassCard } from "@/components/ui/GlassCard";
import {
  parseAuthorizeQuery,
  registeredRedirectUris,
  validateAuthorizeQuery,
} from "@/lib/oauth-authorize";
import { SCOPE_DESCRIPTIONS } from "@/lib/oauth";
import { scopesAllowedForAccount } from "@/lib/integration-oauth";
import { prisma } from "@/lib/prisma";
import { AuthorizeConsentForm } from "./AuthorizeConsentForm";

/**
 * Consent page for the OAuth 2.1 authorization endpoint (TASK-053, Phase
 * 2). The MCP client sends the user here (via /oauth/authorize) with the
 * standard query; the page validates the request (lib/oauth-authorize.ts
 * owns the rules), then — for a signed-in user — shows who is asking, what
 * each scope means in plain words, and that a daily credit limit applies
 * (the backend enforces the default; users cannot change it yet, so the
 * copy must not promise that they can).
 *
 * Errors per RFC 6749 §4.1.2.1:
 *  - `fatal` (unknown client, redirect_uri mismatch) render a 400 page and
 *    MUST NOT redirect — redirecting would hand a crafted link control of
 *    the user's browser.
 *  - `client` errors (bad scope, missing PKCE, unsupported response_type)
 *    redirect back to the validated redirect_uri with error=...&state=...
 *    so the connecting client can show its own error UI.
 *
 * Unsigned-in visitors are sent through the existing Google sign-in with a
 * callbackUrl that preserves the full authorize query, so consent resumes
 * where it left off.
 */

export const dynamic = "force-dynamic";

function ErrorCard({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="relative z-10 flex min-h-screen items-center justify-center p-4 sm:p-8">
      <GlassCard glow className="w-full max-w-md p-8 text-center">
        <span className="text-4xl" aria-hidden="true">
          ⚠️
        </span>
        <h1 className="mt-4 font-serif text-2xl font-semibold text-foreground">{title}</h1>
        <p className="mt-2 text-sm text-foreground/70">{detail}</p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          Back to CoffeeWithAstro <span aria-hidden="true">→</span>
        </Link>
      </GlassCard>
    </div>
  );
}

export default async function AuthorizePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const flat = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    const single = Array.isArray(value) ? value[0] : value;
    if (typeof single === "string") flat.set(key, single);
  }

  const query = parseAuthorizeQuery(flat);
  const client = query.clientId
    ? await prisma.oauthClient.findUnique({ where: { id: query.clientId } })
    : null;
  const validation = validateAuthorizeQuery(query, client);

  if (validation.kind === "fatal") {
    return (
      <ErrorCard
        title="Connection request blocked"
        detail={`${validation.errorDescription} (${validation.error})`}
      />
    );
  }

  if (validation.kind === "client") {
    const target = new URL(validation.redirectUri);
    target.searchParams.set("error", validation.error);
    if (query.state) target.searchParams.set("state", query.state);
    return redirect(target.toString());
  }

  const session = await auth();
  if (!session?.user?.id) {
    // Derive this deployment's origin the same way lib/same-origin.ts does
    // (Host + x-forwarded-proto) so the callback survives proxies.
    const headerList = await headers();
    const host = headerList.get("host") ?? "localhost:3000";
    const proto = headerList.get("x-forwarded-proto")?.split(",")[0]?.trim() ?? "https";
    const signInUrl = new URL("/signin", `${proto}://${host}`);
    signInUrl.searchParams.set("callbackUrl", `/oauth/authorize?${flat.toString()}`);
    return redirect(signInUrl.toString());
  }

  // Integration sessions are re-read by the Auth.js JWT callback; disabled,
  // reset, deleted, and wrong-kind sessions never reach this point. Personal
  // sessions from before accountKind existed retain their read-only behavior.
  const accountKind = session.user.accountKind ?? "PERSONAL";
  if (!scopesAllowedForAccount(validation.scopes, accountKind, null)) {
    const target = new URL(validation.redirectUri);
    target.searchParams.set("error", "invalid_scope");
    target.searchParams.set(
      "error_description",
      "Requested scopes are not allowed for this account.",
    );
    if (query.state) target.searchParams.set("state", query.state);
    return redirect(target.toString());
  }

  const clientName = client?.name ?? "Unknown app";
  const scopeDescriptions = validation.scopes.map((scope) => ({
    scope,
    description: SCOPE_DESCRIPTIONS[scope],
  }));
  // Where the approval actually sends the user. The client name is
  // self-declared (RFC 7591 metadata) and spoofable — this host is not: it
  // comes from the exact-match, scheme-checked registered redirect URI.
  const redirectHost = new URL(validation.redirectUri).host;

  return (
    <div className="relative z-10 flex min-h-screen items-center justify-center p-4 sm:p-8">
      <GlassCard glow className="w-full max-w-lg p-8">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-1.5 text-center">
            <span className="text-3xl" aria-hidden="true">
              🔗
            </span>
            <h1 className="font-serif text-2xl font-semibold tracking-tight text-foreground">
              Connect {clientName}
            </h1>
            <p className="text-sm text-foreground/70">
              {clientName} wants to connect to your CoffeeWithAstro account as{" "}
              {session.user.name ?? session.user.email}.
            </p>
            {/* The client name is self-declared at registration and therefore
                spoofable; the redirect destination is the thing the approval
                actually sends you to, so it is shown prominently. It is
                pinned to the registered, scheme-checked redirect URI — it
                cannot be influenced by the request. */}
            <p className="text-sm font-medium text-foreground" data-testid="consent-redirect-host">
              After approving you will be sent to{" "}
              <span className="font-semibold text-primary">{redirectHost}</span>
            </p>
            <p className="font-mono text-[11px] break-all text-foreground/50" data-testid="consent-redirect-uri">
              {validation.redirectUri}
            </p>
          </div>

          <div className="rounded-xl border border-border bg-surface/60 p-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-foreground/60">
              It will be able to
            </h2>
            <ul className="mt-3 flex flex-col gap-2.5">
              {scopeDescriptions.map(({ scope, description }) => (
                <li key={scope} className="flex items-start gap-2.5 text-sm">
                  <span className="mt-0.5 text-accent" aria-hidden="true">
                    ✦
                  </span>
                  <span className="text-foreground/85">
                    {description}
                    <span className="ml-1.5 rounded bg-foreground/5 px-1.5 py-0.5 font-mono text-[11px] text-foreground/50">
                      {scope}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-border bg-surface/60 p-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-foreground/60">
              Usage limit
            </h2>
            <p className="mt-2 text-sm text-foreground/75">
              AI questions this app asks count against your credits, and each
              connection has a daily credit limit that resets at 00:00 UTC.
              You can revoke access at any time from the Connected apps page.
            </p>
          </div>

          <AuthorizeConsentForm
            clientId={query.clientId}
            redirectUri={validation.redirectUri}
            scope={validation.scopes.join(" ")}
            state={query.state}
            codeChallenge={query.codeChallenge ?? ""}
            codeChallengeMethod={query.codeChallengeMethod ?? "S256"}
          />

          <p className="text-center text-xs text-foreground/50">
            You can revoke this access any time from{" "}
            <Link href="/dashboard/connected-apps" className="text-primary hover:underline">
              Connected apps
            </Link>
            .
          </p>
        </div>
      </GlassCard>
    </div>
  );
}
