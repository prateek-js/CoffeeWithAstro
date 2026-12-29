/**
 * Route tests for the two discovery documents (TASK-053 Phase 2):
 * /.well-known/oauth-authorization-server (RFC 8414) and
 * /.well-known/oauth-protected-resource (RFC 9728).
 *
 * Real implementations, no mocks. The documents' shape is what MCP clients
 * parse programmatically, so the assertions pin the fields clients depend
 * on (endpoints, S256-only, scope list, CORS).
 */
import { NextRequest } from "next/server";

import { GET as authorizationServerMetadata } from "@/app/.well-known/oauth-authorization-server/route";
import { GET as protectedResourceMetadata } from "@/app/.well-known/oauth-protected-resource/route";

const ORIGINAL_ENV = process.env;

function request(path: string, headers: Record<string, string> = {}) {
  return new NextRequest(`http://localhost:3000${path}`, { headers });
}

describe("GET /.well-known/oauth-authorization-server", () => {
  afterEach(() => {
    process.env = ORIGINAL_ENV;
  });

  it("serves RFC 8414 metadata with the OAuth 2.1 endpoint set", async () => {
    const response = await authorizationServerMetadata(request("/.well-known/oauth-authorization-server"));

    expect(response.status).toBe(200);
    const doc = await response.json();
    expect(doc.issuer).toBe("http://localhost:3000");
    expect(doc.authorization_endpoint).toBe("http://localhost:3000/oauth/authorize");
    expect(doc.token_endpoint).toBe("http://localhost:3000/oauth/token");
    expect(doc.registration_endpoint).toBe("http://localhost:3000/oauth/register");
    expect(doc.response_types_supported).toEqual(["code"]);
    expect(doc.grant_types_supported).toEqual(["authorization_code", "refresh_token"]);
    expect(doc.code_challenge_methods_supported).toEqual(["S256"]);
    expect(doc.scopes_supported).toEqual([
      "chat",
      "charts:read",
      "readings:read",
      "charts:write",
      "questions:write",
      "charts:delete",
    ]);
    expect(doc.token_endpoint_auth_methods_supported).toEqual(["none"]);
  });

  it("derives the issuer from proxy headers behind a forwarded host", async () => {
    const response = await authorizationServerMetadata(
      request("/.well-known/oauth-authorization-server", {
        Host: "coffeewithastro.com",
        "x-forwarded-proto": "https",
      }),
    );
    const doc = await response.json();
    expect(doc.issuer).toBe("https://coffeewithastro.com");
    expect(doc.token_endpoint).toBe("https://coffeewithastro.com/oauth/token");
  });

  it("is publicly readable (CORS *) and cacheable", async () => {
    const response = await authorizationServerMetadata(request("/.well-known/oauth-authorization-server"));
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(response.headers.get("cache-control")).toContain("max-age");
  });
});

describe("GET /.well-known/oauth-protected-resource", () => {
  beforeEach(() => {
    process.env = { ...ORIGINAL_ENV, NEXT_PUBLIC_API_URL: "https://api.example.com" };
  });

  afterEach(() => {
    process.env = ORIGINAL_ENV;
  });

  it("serves RFC 9728 metadata pointing at the backend resource and this AS", async () => {
    const response = await protectedResourceMetadata(request("/.well-known/oauth-protected-resource"));

    expect(response.status).toBe(200);
    const doc = await response.json();
    expect(doc.resource).toBe("https://api.example.com");
    expect(doc.authorization_servers).toEqual(["http://localhost:3000"]);
    expect(doc.scopes_supported).toEqual(["chat", "charts:read", "readings:read"]);
    expect(doc.bearer_methods_supported).toEqual(["header"]);
  });

  it("falls back to this origin as the resource when NEXT_PUBLIC_API_URL is unset", async () => {
    delete process.env.NEXT_PUBLIC_API_URL;
    const response = await protectedResourceMetadata(request("/.well-known/oauth-protected-resource"));
    const doc = await response.json();
    expect(doc.resource).toBe("http://localhost:3000");
    expect(doc.authorization_servers).toEqual(["http://localhost:3000"]);
  });

  it("is publicly readable (CORS *)", async () => {
    const response = await protectedResourceMetadata(request("/.well-known/oauth-protected-resource"));
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
  });
});
