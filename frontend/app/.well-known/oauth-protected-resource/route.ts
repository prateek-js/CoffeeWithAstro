import { NextRequest, NextResponse } from "next/server";

/**
 * Protected Resource Metadata (RFC 9728) for the agent-facing surface
 * (TASK-053, Phase 2): today the FastAPI backend's future /agent/v1/* and
 * /mcp mounts; the resource server accepts this authorization server's
 * tokens. MCP clients use it to discover where to send the user to sign
 * in and where tokens come from.
 *
 * The resource is served by the backend on a different origin, so
 * `resource` points at the configured backend URL (NEXT_PUBLIC_API_URL)
 * rather than this app — clients validate that the resource they are
 * connecting to appears here.
 */

function backendOrigin(): string | null {
  const url = process.env.NEXT_PUBLIC_API_URL;
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  const host = request.headers.get("host");
  const proto =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ?? "https";
  const authorizationServer = host ? `${proto}://${host}` : new URL(request.url).origin;
  const resource = backendOrigin();

  const document: Record<string, unknown> = {
    resource: resource ?? authorizationServer,
    authorization_servers: [authorizationServer],
    scopes_supported: ["chat", "charts:read", "readings:read"],
    bearer_methods_supported: ["header"],
  };
  if (resource) {
    document.resource_documentation = `${authorizationServer}/dashboard/connected-apps`;
  }

  return NextResponse.json(document, {
    headers: {
      "Cache-Control": "public, max-age=3600",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
