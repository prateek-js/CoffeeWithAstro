import { NextRequest, NextResponse } from "next/server";

import { OAUTH_SCOPES } from "@/lib/oauth";

/**
 * OAuth 2.0 Authorization Server Metadata (RFC 8414), the discovery
 * document MCP clients fetch before starting the connect flow (TASK-053,
 * Phase 2). The protected-resource document (RFC 9728) lives at the
 * sibling `.well-known/oauth-protected-resource` route.
 *
 * Paths must stay byte-stable: clients read them programmatically. New
 * capabilities (e.g. a revocation endpoint in a later phase) get added to
 * the document here without changing existing fields.
 */

function issuerFrom(request: NextRequest): string {
  // Behind Vercel/Cloud Run request.url can normalize to an internal
  // origin; the proxy headers carry what the client actually used (the
  // same derivation lib/same-origin.ts makes for origin checks).
  const host = request.headers.get("host");
  if (!host) return new URL(request.url).origin;
  const proto =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ?? "https";
  return `${proto}://${host}`;
}

function metadataDocument(issuer: string) {
  return {
    issuer,
    authorization_endpoint: `${issuer}/oauth/authorize`,
    token_endpoint: `${issuer}/oauth/token`,
    registration_endpoint: `${issuer}/oauth/register`,
    scopes_supported: [...OAUTH_SCOPES],
    response_types_supported: ["code"],
    response_modes_supported: ["query"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    service_documentation: `${issuer}/dashboard/connected-apps`,
  };
}

export async function GET(request: NextRequest) {
  const issuer = issuerFrom(request);
  return NextResponse.json(metadataDocument(issuer), {
    headers: {
      "Cache-Control": "public, max-age=3600",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
