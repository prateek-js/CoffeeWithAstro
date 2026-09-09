import { NextResponse } from "next/server";

/**
 * CSRF defense-in-depth for cookie-authenticated mutations (review 2026-
 * 09-09). Session cookies are SameSite=Lax, which already keeps them off
 * cross-site POSTs in current browsers; this Origin check additionally
 * rejects any mutating request whose browser explicitly self-identifies as
 * cross-site — covering same-site sibling-subdomain attacks and any future
 * cookie-policy drift. It is NOT a substitute for SameSite, and it must
 * never block non-browser clients (the Expo app, server-to-server calls):
 *
 *  - GET/HEAD/OPTIONS are safe methods and are never rejected.
 *  - No `Origin` header (native fetch, curl, server-to-server): allowed
 *    unless `Sec-Fetch-Site: cross-site` is asserted (old browsers never
 *    send Sec-Fetch-*; browsers that do always send Origin on POSTs).
 *  - `Origin` present: must match this deployment's own origin, derived
 *    from the request URL and the Host/x-forwarded-proto proxy headers
 *    (both, because request.url can be normalized differently behind
 *    Vercel/Cloud Run proxies).
 *
 * Returns a 403 `cross_origin_rejected` response when the caller should be
 * rejected, or `null` when the request may proceed.
 *
 * Deliberately dependency-free (no `@/auth`, no Prisma) so any route can
 * import it without dragging the Auth.js stack into its module graph —
 * which matters for route tests that mock auth but not this guard.
 */
export function assertSameOrigin(request: Request): NextResponse | null {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return null;
  }

  const origin = request.headers.get("origin");
  const secFetchSite = request.headers.get("sec-fetch-site");

  if (!origin) {
    if (secFetchSite === "cross-site") {
      return NextResponse.json({ error: "cross_origin_rejected" }, { status: 403 });
    }
    return null;
  }

  const allowed = new Set<string>();
  try {
    allowed.add(new URL(request.url).origin);
  } catch {
    // Unparseable request.url — the Host-derived candidate below still applies.
  }
  const host = request.headers.get("host");
  if (host) {
    const proto =
      request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ?? "https";
    allowed.add(`${proto}://${host}`);
  }

  if (allowed.has(origin)) {
    return null;
  }
  return NextResponse.json({ error: "cross_origin_rejected" }, { status: 403 });
}
