import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { scopesAllowedForAccount } from "@/lib/integration-oauth";
import {
  generateToken,
  hashToken,
  oauthErrorResponse,
} from "@/lib/oauth";
import {
  parseAuthorizeQuery,
  validateAuthorizeQuery,
} from "@/lib/oauth-authorize";
import { AUTH_CODE_TTL_SECONDS } from "@/lib/oauth-token";
import { assertSameOrigin } from "@/lib/same-origin";

/**
 * Consent decision handler (TASK-053, Phase 2) — the POST side of the
 * /oauth/authorize page's form (see AuthorizeConsentForm.tsx for why this
 * is a route handler and not a server action).
 *
 * POST /api/oauth/authorize, JSON body: the full authorize context the
 * page rendered plus decision: "approve" | "deny". The context is NOT
 * trusted from the body: every field is re-validated against the stored
 * client exactly like the GET, so a tampered form cannot mint a code for
 * a redirect_uri or scope the user never saw.
 *
 * Approve: creates the single-use authorization code (only its SHA-256
 * hash is stored — the raw code exists solely in the redirect), bound to
 * client_id + redirect_uri + code_challenge + scope + user, with a ~60s
 * TTL. Redirects to the client with code + state.
 *
 * Deny: RFC 6749 §4.1.2.1 access_denied redirect, no database writes.
 *
 * Errors that reach the client use RFC 6749 JSON shape; the browser never
 * sees raw hashes or internal ids beyond the redirect itself.
 */
export async function POST(request: NextRequest) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;

  const session = await auth();
  if (!session?.user?.id) {
    return oauthErrorResponse(401, "access_denied", "Sign in before approving access.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return oauthErrorResponse(400, "invalid_request", "Request body must be JSON.");
  }
  const payload = (body ?? {}) as Record<string, unknown>;
  const decision = payload.decision;
  if (decision !== "approve" && decision !== "deny") {
    return oauthErrorResponse(400, "invalid_request", "decision must be approve or deny.");
  }

  // Re-validate the whole authorize context from the posted fields.
  const flat = new URLSearchParams();
  for (const [key, value] of Object.entries(payload)) {
    if (typeof value === "string") flat.set(key, value);
  }
  // decision is not an authorize parameter.
  flat.delete("decision");
  const query = parseAuthorizeQuery(flat);
  const client = query.clientId
    ? await prisma.oauthClient.findUnique({ where: { id: query.clientId } })
    : null;
  const validation = validateAuthorizeQuery(query, client);
  if (validation.kind !== "ok") {
    // The GET would never have rendered consent for an invalid context, so
    // a POST that fails validation is a tampered/ forged form: refuse
    // without redirecting anywhere.
    return oauthErrorResponse(400, "invalid_request", "Invalid authorization request context.");
  }

  const owner = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { accountKind: true, disabledAt: true },
  });
  if (
    !owner ||
    !scopesAllowedForAccount(validation.scopes, owner.accountKind, owner.disabledAt)
  ) {
    return oauthErrorResponse(400, "invalid_scope", "Requested scopes are not allowed for this account.");
  }

  if (decision === "deny") {
    const target = new URL(validation.redirectUri);
    target.searchParams.set("error", "access_denied");
    target.searchParams.set("error_description", "The user denied the connection request.");
    if (query.state) target.searchParams.set("state", query.state);
    return NextResponse.json(
      { redirect_to: target.toString() },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const code = generateToken();
  const now = new Date();

  await prisma.oauthAuthCode.create({
    data: {
      codeHash: hashToken(code),
      clientId: query.clientId,
      userId: session.user.id,
      redirectUri: validation.redirectUri,
      scope: validation.scopes.join(" "),
      codeChallenge: query.codeChallenge ?? "",
      expiresAt: new Date(now.getTime() + AUTH_CODE_TTL_SECONDS * 1000),
    },
  });

  const target = new URL(validation.redirectUri);
  target.searchParams.set("code", code);
  if (query.state) target.searchParams.set("state", query.state);

  return NextResponse.json(
    { redirect_to: target.toString() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
