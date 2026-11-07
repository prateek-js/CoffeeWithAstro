import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import {
  oauthErrorResponse,
  rateLimit,
  validateRegistrationBody,
} from "@/lib/oauth";

/**
 * OAuth 2.0 Dynamic Client Registration (RFC 7591) for MCP clients
 * (TASK-053, Phase 2).
 *
 * POST /oauth/register — body: { client_name, redirect_uris: string[] }
 * Returns the RFC 7591 response: { client_id, client_name, redirect_uris,
 * ... }. No client_secret: only public clients with PKCE are supported, so
 * `token_endpoint_auth_method` is "none" and there is no secret to leak.
 *
 * Registration is OPEN (anonymous) by design: MCP clients such as Claude
 * Desktop and ChatGPT register themselves programmatically before any user
 * is involved, so they cannot hold a browser session. A registered client is
 * inert until a signed-in user approves it on /oauth/authorize, which shows
 * the redirect host. RFC 7592 (management) is not implemented. Abuse bounds:
 * strict metadata validation (lib/oauth.ts) and a per-IP rate limit
 * (10 registrations/minute). The limiter is in-memory and per-instance
 * (Cloud Run may run several), so it is a speed bump, not a guarantee.
 */

const RATE_LIMIT_PER_WINDOW = 10;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;

// Right-most x-forwarded-for entry: the one appended by the trusted proxy.
// The left-most is caller-controlled and would let a script dodge the limit.
// (Assumes exactly one trusted proxy appends to the header.)
function callerKey(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded.split(",").map((p) => p.trim()).filter(Boolean);
    const last = parts[parts.length - 1];
    if (last) return last;
  }
  return request.headers.get("x-real-ip") ?? "unknown";
}

export async function POST(request: NextRequest) {
  const window = rateLimit(
    `oauth-register:${callerKey(request)}`,
    RATE_LIMIT_PER_WINDOW,
    RATE_LIMIT_WINDOW_MS,
  );
  if (!window.ok) {
    return NextResponse.json(
      { error: "rate_limited", retry_after_seconds: window.retryAfterSeconds },
      { status: 429, headers: { "Retry-After": String(window.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return oauthErrorResponse(400, "invalid_client_metadata", "Request body must be JSON.");
  }
  const payload = (body ?? {}) as { client_name?: unknown; redirect_uris?: unknown };
  const validated = validateRegistrationBody(payload);
  if (!validated.ok) {
    return oauthErrorResponse(400, "invalid_redirect_uri", validated.error);
  }

  const client = await prisma.oauthClient.create({
    data: {
      name: validated.name,
      redirectUris: validated.redirectUris,
    },
  });

  return NextResponse.json(
    {
      client_id: client.id,
      client_id_issued_at: Math.floor(client.createdAt.getTime() / 1000),
      client_name: client.name,
      redirect_uris: validated.redirectUris,
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      scope: "chat charts:read readings:read",
    },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
