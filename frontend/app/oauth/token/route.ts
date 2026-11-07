import { NextRequest, NextResponse } from "next/server";

import {
  exchangeAuthorizationCode,
  rotateRefreshToken,
  TokenError,
} from "@/lib/oauth-token";

/**
 * OAuth 2.1 token endpoint (TASK-053, Phase 2).
 *
 * POST /oauth/token supports exactly two grants:
 *   - authorization_code (PKCE S256 required; see lib/oauth-token.ts for
 *     the single-use/replay-revokes-grant rules)
 *   - refresh_token (single-use rotation; reuse revokes the whole grant)
 *
 * Accepts both application/json and application/x-www-form-urlencoded
 * bodies (RFC 6749 §4.1.3 says form-encoded; MCP client SDKs and most
 * OAuth libraries use form, while a few HTTP-only MCP clients send JSON —
 * accepting both costs one branch and spares those clients a custom
 * serializer).
 *
 * Error responses follow RFC 6749 §5.2: { error, error_description } JSON
 * with the right status (400 for protocol errors, 401 for invalid_client,
 * 500 only for internal mint failures) and Cache-Control: no-store on
 * every response, including the success one.
 */

async function parseTokenRequestBody(
  request: NextRequest,
): Promise<Record<string, string> | null> {
  const contentType = request.headers.get("content-type")?.split(";")[0]?.trim();
  if (contentType === "application/x-www-form-urlencoded") {
    const form = await request.formData();
    const body: Record<string, string> = {};
    for (const [key, value] of form.entries()) {
      if (typeof value === "string") body[key] = value;
    }
    return body;
  }
  try {
    const json = (await request.json()) as unknown;
    if (!json || typeof json !== "object" || Array.isArray(json)) return null;
    const result: Record<string, string> = {};
    for (const [key, value] of Object.entries(json as Record<string, unknown>)) {
      if (typeof value === "string") result[key] = value;
    }
    return result;
  } catch {
    return null;
  }
}

function errorResponse(error: TokenError): NextResponse {
  return NextResponse.json(
    { error: error.code, error_description: error.description },
    { status: error.status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  const body = await parseTokenRequestBody(request);
  if (!body) {
    return NextResponse.json(
      { error: "invalid_request", error_description: "Request body must be JSON or form-encoded." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const grantType = body.grant_type ?? "";

  if (grantType === "authorization_code") {
    const result = await exchangeAuthorizationCode({
      grantType,
      code: body.code,
      redirectUri: body.redirect_uri,
      clientId: body.client_id,
      codeVerifier: body.code_verifier,
    });
    if (!result.ok) return errorResponse(result.error);
    return NextResponse.json(result.issuance, {
      headers: { "Cache-Control": "no-store" },
    });
  }

  if (grantType === "refresh_token") {
    const result = await rotateRefreshToken({
      grantType,
      refreshToken: body.refresh_token,
      clientId: body.client_id,
    });
    if (!result.ok) return errorResponse(result.error);
    return NextResponse.json(result.issuance, {
      headers: { "Cache-Control": "no-store" },
    });
  }

  return NextResponse.json(
    {
      error: "unsupported_grant_type",
      error_description: "Only authorization_code and refresh_token grants are supported.",
    },
    { status: 400, headers: { "Cache-Control": "no-store" } },
  );
}
