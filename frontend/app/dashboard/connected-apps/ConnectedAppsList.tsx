"use client";

import { useState } from "react";

import { Button } from "@/components/ui/Button";

export interface ConnectedAppGrant {
  id: string;
  clientName: string;
  scopes: { scope: string; description: string }[];
  dailyCreditCap: number | null;
  connectedAt: string;
}

/**
 * The revoke-enabled list behind the Connected apps page (TASK-053,
 * Phase 2). Revoking calls DELETE /api/oauth/grants?id=... same-origin with
 * the session cookie; the route enforces ownership server-side. Optimistic
 * row removal keeps the interaction instant; router.refresh() reconciles
 * with the server state afterward.
 */
export function ConnectedAppsList({ initialGrants }: { initialGrants: ConnectedAppGrant[] }) {
  const [grants, setGrants] = useState(initialGrants);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function revoke(grantId: string) {
    if (
      !window.confirm(
        "Revoke this app's access? Its agent will immediately lose access to your account.",
      )
    ) {
      return;
    }
    setRevokingId(grantId);
    setError(null);
    try {
      const response = await fetch(`/api/oauth/grants?id=${encodeURIComponent(grantId)}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        setError("Couldn't revoke access. Please try again.");
        setRevokingId(null);
        return;
      }
      setGrants((current) => current.filter((grant) => grant.id !== grantId));
      setRevokingId(null);
    } catch {
      setError("Couldn't revoke access. Please try again.");
      setRevokingId(null);
    }
  }

  if (grants.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-10 text-center">
        <span className="text-4xl" aria-hidden="true">
          ☕🤖
        </span>
        <h2 className="font-serif text-xl font-semibold text-foreground">No connected apps yet</h2>
        <p className="max-w-sm text-sm text-foreground/70">
          When you connect an AI agent (like Claude or another MCP client) to your
          CoffeeWithAstro account, it will show up here with the access you granted.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {error && <p className="text-xs text-danger">{error}</p>}
      {grants.map((grant) => (
        <div
          key={grant.id}
          data-testid="connected-app-row"
          className="flex flex-col gap-3 rounded-xl border border-border bg-surface/60 p-4 sm:flex-row sm:items-start sm:justify-between"
        >
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <span className="text-lg" aria-hidden="true">
                🔗
              </span>
              <h3 className="font-serif text-base font-semibold text-foreground">
                {grant.clientName}
              </h3>
              <span className="rounded bg-foreground/5 px-1.5 py-0.5 text-[11px] text-foreground/50">
                Connected {new Date(grant.connectedAt).toLocaleDateString()}
              </span>
            </div>
            <ul className="flex flex-col gap-1 text-xs text-foreground/70">
              {grant.scopes.map(({ scope, description }) => (
                <li key={scope} className="flex items-center gap-1.5">
                  <span className="text-accent" aria-hidden="true">
                    ✦
                  </span>
                  {description}
                  <span className="rounded bg-foreground/5 px-1 py-0.5 font-mono text-[10px] text-foreground/50">
                    {scope}
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-[11px] text-foreground/50">
              Daily credit cap: {grant.dailyCreditCap !== null ? grant.dailyCreditCap : "standard limit applies"}
            </p>
          </div>
          <Button
            variant="dangerGhost"
            size="sm"
            disabled={revokingId !== null}
            onClick={() => void revoke(grant.id)}
          >
            {revokingId === grant.id ? "Revoking…" : "Revoke"}
          </Button>
        </div>
      ))}
    </div>
  );
}
