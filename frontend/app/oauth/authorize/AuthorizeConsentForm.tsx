"use client";

import { useState } from "react";

import { Button } from "@/components/ui/Button";

/**
 * The consent page's approve/deny form (TASK-053, Phase 2).
 *
 * Both buttons POST the full authorize context to /api/oauth/authorize
 * (same-origin, session-cookie authenticated): "Approve" issues the
 * single-use authorization code and redirects to the client's registered
 * redirect_uri with code + state; "Deny" redirects back with
 * error=access_denied per RFC 6749 §4.1.2.1. A server action cannot be
 * used here because the redirect target is the *client's* URL, not a route
 * of this app — Next.js server action redirects only navigate within the
 * app, so the route handler sets the Location header itself.
 */
export function AuthorizeConsentForm(params: {
  clientId: string;
  redirectUri: string;
  scope: string;
  state: string | null;
  codeChallenge: string;
  codeChallengeMethod: string;
}) {
  const [submitting, setSubmitting] = useState<"approve" | "deny" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(decision: "approve" | "deny") {
    setSubmitting(decision);
    setError(null);
    try {
      const response = await fetch("/api/oauth/authorize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_id: params.clientId,
          redirect_uri: params.redirectUri,
          code_challenge: params.codeChallenge,
          code_challenge_method: params.codeChallengeMethod,
          scope: params.scope,
          state: params.state,
          decision,
          response_type: "code",
        }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        setError(body?.error ?? "Something went wrong. Please try again.");
        setSubmitting(null);
        return;
      }
      const body = (await response.json()) as { redirect_to: string };
      window.location.assign(body.redirect_to);
    } catch {
      setError("Something went wrong. Please try again.");
      setSubmitting(null);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          variant="primary"
          size="md"
          className="flex-1"
          disabled={submitting !== null}
          onClick={() => void decide("approve")}
        >
          {submitting === "approve" ? "Connecting…" : "Allow access"}
        </Button>
        <Button
          variant="outline"
          size="md"
          className="flex-1"
          disabled={submitting !== null}
          onClick={() => void decide("deny")}
        >
          Deny
        </Button>
      </div>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
