/**
 * Unit tests for the CSRF defense-in-depth origin check in
 * `lib/same-origin.ts` (review 2026-09-09, recommendation #2).
 *
 * The module is dependency-free (no `@/auth`, no Prisma), so these tests
 * exercise the real implementation with no mocking at all.
 */
import { NextRequest, NextResponse } from "next/server";

import { assertSameOrigin } from "./same-origin";

describe("assertSameOrigin", () => {
  const BASE = "http://localhost:3000/api/kundli";

  function req(
    method: string,
    headers: Record<string, string> = {},
    url: string = BASE,
  ): Request {
    return new Request(url, { method, headers });
  }

  function rejectStatus(response: NextResponse | null): number | null {
    return response?.status ?? null;
  }

  it("never rejects safe methods (GET/HEAD/OPTIONS) even with a foreign Origin", () => {
    for (const method of ["GET", "HEAD", "OPTIONS"]) {
      expect(
        assertSameOrigin(req(method, { Origin: "https://evil.example" })),
      ).toBeNull();
    }
  });

  it("rejects a POST with a foreign Origin", () => {
    const response = assertSameOrigin(req("POST", { Origin: "https://evil.example" }));
    expect(rejectStatus(response)).toBe(403);
    response?.json().then((body) => expect(body.error).toBe("cross_origin_rejected"));
  });

  it("rejects a sibling-subdomain Origin (defense-in-depth against same-site attacks)", () => {
    const response = assertSameOrigin(
      req("POST", { Origin: "https://attacker.vercel.app" }, "https://app.vercel.app/api/kundli"),
    );
    expect(rejectStatus(response)).toBe(403);
  });

  it("accepts a POST whose Origin matches the request URL origin", () => {
    expect(assertSameOrigin(req("POST", { Origin: "http://localhost:3000" }))).toBeNull();
  });

  it("accepts a POST whose Origin matches the Host + x-forwarded-proto proxy origin", () => {
    // Behind Vercel/Cloud Run, request.url may be normalized to an internal
    // origin; the Host + forwarded-proto candidate must allow the real one.
    const response = assertSameOrigin(
      req(
        "POST",
        {
          Host: "coffeewithastro.com",
          "x-forwarded-proto": "https",
          Origin: "https://coffeewithastro.com",
        },
        "http://localhost:3000/api/kundli",
      ),
    );
    expect(response).toBeNull();
  });

  it("allows a POST with no Origin and no Sec-Fetch-Site (native fetch, curl, Expo)", () => {
    expect(assertSameOrigin(req("POST"))).toBeNull();
  });

  it("rejects a POST with no Origin but Sec-Fetch-Site: cross-site", () => {
    const response = assertSameOrigin(
      req("POST", { "sec-fetch-site": "cross-site" }),
    );
    expect(rejectStatus(response)).toBe(403);
  });

  it("allows a POST with no Origin and a same-site Sec-Fetch-Site value", () => {
    expect(
      assertSameOrigin(req("POST", { "sec-fetch-site": "same-origin" })),
    ).toBeNull();
    expect(
      assertSameOrigin(req("POST", { "sec-fetch-site": "same-site" })),
    ).toBeNull();
  });

  it("rejects a foreign Origin even when Sec-Fetch-Site is absent (old browsers always send Origin on POST)", () => {
    const response = assertSameOrigin(
      req("POST", { Origin: "https://evil.example", Host: "coffeewithastro.com" }),
    );
    expect(rejectStatus(response)).toBe(403);
  });

  it("does not match a lookalike origin by prefix (host must be exact)", () => {
    const response = assertSameOrigin(
      req("POST", { Origin: "http://localhost:3000.evil.example" }),
    );
    expect(rejectStatus(response)).toBe(403);
  });

  it("is case-insensitive on the method and header names", () => {
    expect(assertSameOrigin(req("get", { Origin: "https://evil.example" }))).toBeNull();
    const response = assertSameOrigin(req("POST", { ORIGIN: "https://evil.example" }));
    expect(rejectStatus(response)).toBe(403);
  });

  it("works with NextRequest the same as a plain Request", () => {
    const response = assertSameOrigin(
      new NextRequest(BASE, {
        method: "POST",
        headers: { Origin: "https://evil.example" },
      }),
    );
    expect(rejectStatus(response)).toBe(403);
  });
});
