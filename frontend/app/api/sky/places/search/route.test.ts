/**
 * @license
 * Copyright (c) 2026 CoffeeWithAstro
 * SPDX-License-Identifier: BUSL-1.1
 */
import { NextResponse } from "next/server";

import { assertSameOrigin } from "@/lib/same-origin";

import { POST } from "./route";

jest.mock("@/lib/same-origin", () => ({ assertSameOrigin: jest.fn() }));

const mockedSameOrigin = assertSameOrigin as jest.Mock;
const URL = "http://localhost:3000/api/sky/places/search";
const SENSITIVE_SENTINEL = "provider-recipient-secret";

function request(body: unknown, headers: Record<string, string> = {}) {
  return new Request(URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "http://localhost:3000",
      Authorization: "Bearer browser-secret",
      Cookie: "session=browser-secret",
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function chunkedRequest(chunks: Uint8Array[]) {
  let index = 0;
  const enqueued: number[] = [];
  const cancel = jest.fn(() => Promise.resolve());
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      const chunk = chunks[index];
      index += 1;
      if (chunk) {
        enqueued.push(chunk.byteLength);
        controller.enqueue(chunk);
      } else {
        controller.close();
      }
    },
    cancel,
  }, { highWaterMark: 0 });
  const init: RequestInit & { duplex: "half" } = {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
    body: stream,
    duplex: "half",
  };
  return { request: new Request(URL, init), cancel, enqueued };
}

function backendCandidates() {
  return {
    candidates: [
      {
        label: "Bengaluru, Karnataka, India",
        lat: 12.9716,
        lng: 77.5946,
        place_kind: "locality",
      },
    ],
  };
}

function upstreamJson(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

describe("POST /api/sky/places/search", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedSameOrigin.mockReturnValue(null);
    global.fetch = jest.fn();
  });

  it("rejects cross-origin requests before reading the body or calling upstream", async () => {
    const incoming = request({ query: "Bengaluru" });
    const text = jest.spyOn(incoming, "text");
    mockedSameOrigin.mockReturnValue(
      NextResponse.json({ error: "cross_origin_rejected" }, { status: 403 }),
    );

    const response = await POST(incoming);

    expect(response.status).toBe(403);
    expect(text).not.toHaveBeenCalled();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("sends only the exact anonymous backend request and maps validated candidates", async () => {
    (global.fetch as jest.Mock).mockResolvedValue(upstreamJson(backendCandidates()));

    const response = await POST(request({ query: "  Ｆｕｌｌ width München  " }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      candidates: [
        {
          label: "Bengaluru, Karnataka, India",
          lat: 12.9716,
          lng: 77.5946,
          placeKind: "locality",
        },
      ],
    });
    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [upstreamUrl, init] = (global.fetch as jest.Mock).mock.calls[0] as [string, RequestInit];
    expect(upstreamUrl).toBe("http://localhost:8000/sky/places/search");
    expect(init).toMatchObject({
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query: "  Ｆｕｌｌ width München  " }),
      cache: "no-store",
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init.headers).not.toHaveProperty("Authorization");
    expect(init.headers).not.toHaveProperty("Cookie");
  });

  it.each([
    "{not-json",
    null,
    [],
    "text",
    { query: "x" },
    { query: "ok", extra: true },
    { query: 2 },
  ])("returns a bounded validation error for malformed input: %p", async (body) => {
    const response = await POST(request(body));
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: "invalid_place_search_request" });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("rejects non-JSON content types", async () => {
    const response = await POST(request({ query: "Bengaluru" }, { "Content-Type": "text/plain" }));
    expect(response.status).toBe(415);
    expect(await response.json()).toEqual({ error: "unsupported_media_type" });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("cancels an undeclared oversized request stream before later chunks", async () => {
    const streamed = chunkedRequest([
      new Uint8Array(4097),
      Uint8Array.from([0x7b, 0x7d]),
      Uint8Array.from([0x7b, 0x7d]),
    ]);
    expect(streamed.request.headers.get("Content-Length")).toBeNull();

    const response = await POST(streamed.request);

    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: "request_too_large" });
    expect(streamed.enqueued).toEqual([4097]);
    expect(streamed.cancel).toHaveBeenCalledTimes(1);
    expect(streamed.request.body?.locked).toBe(false);
  });

  it("rejects an oversized raw body before JSON parsing", async () => {
    const response = await POST(request({ query: "a".repeat(5000) }));
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: "request_too_large" });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it.each([
    [422, "invalid_place_search_request"],
    [502, "place_provider_unavailable"],
    [503, "place_lookup_unavailable"],
  ])("preserves only the allow-listed upstream %s error", async (status, error) => {
    (global.fetch as jest.Mock).mockResolvedValue(upstreamJson({ error }, status));
    const response = await POST(request({ query: "Bengaluru" }));
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error });
  });

  it.each([
    ["17", "17"],
    ["301", "301"],
    ["450", "450"],
    ["600", "600"],
    ["601", "60"],
    ["10000", "60"],
    ["not-a-number", "60"],
    ["", "60"],
  ])("bounds the numeric retry header for throttling: %s", async (retryAfter, expected) => {
    (global.fetch as jest.Mock).mockResolvedValue(
      upstreamJson({ error: "public_sky_rate_limited" }, 429, { "Retry-After": retryAfter }),
    );
    const response = await POST(request({ query: "Bengaluru" }));
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: "public_sky_rate_limited" });
    expect(response.headers.get("Retry-After")).toBe(expected);
  });

  it("preserves provider_busy with a safe numeric fallback", async () => {
    (global.fetch as jest.Mock).mockResolvedValue(
      upstreamJson({ error: "provider_busy" }, 429, { "Retry-After": "3.5" }),
    );
    const response = await POST(request({ query: "Bengaluru" }));
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: "provider_busy" });
    expect(response.headers.get("Retry-After")).toBe("60");
  });

  it("does not forward an untrusted upstream status, error body, or extra fields", async () => {
    (global.fetch as jest.Mock).mockResolvedValue(
      upstreamJson({ error: "place_lookup_unavailable", recipient: SENSITIVE_SENTINEL }, 503),
    );
    const response = await POST(request({ query: "Bengaluru" }));
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "sky_upstream_unavailable" });
  });

  it.each([
    ["throws a network error", () => Promise.reject(new Error(SENSITIVE_SENTINEL))],
    ["throws an abort", () => Promise.reject(new DOMException(SENSITIVE_SENTINEL, "AbortError"))],
  ])("returns a safe 502 when fetch %s", async (_description, implementation) => {
    (global.fetch as jest.Mock).mockImplementation(implementation);
    const errorLog = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await POST(request({ query: SENSITIVE_SENTINEL }));
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "sky_upstream_unavailable" });
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain(SENSITIVE_SENTINEL);
    errorLog.mockRestore();
  });

  it("rejects malformed or sensitive successful upstream JSON without logging it", async () => {
    (global.fetch as jest.Mock).mockResolvedValue(
      new Response(`{"candidates":[{"label":"${SENSITIVE_SENTINEL}"}`, { status: 200 }),
    );
    const errorLog = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await POST(request({ query: "Bengaluru" }));
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "invalid_sky_upstream_response" });
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain(SENSITIVE_SENTINEL);
    errorLog.mockRestore();
  });

  it("validates successful backend data instead of forwarding raw provider fields", async () => {
    (global.fetch as jest.Mock).mockResolvedValue(
      upstreamJson({ ...backendCandidates(), recipient: SENSITIVE_SENTINEL }),
    );
    const response = await POST(request({ query: "Bengaluru" }));
    expect(response.status).toBe(502);
    const responseBody = await response.json();
    expect(responseBody).toEqual({ error: "invalid_sky_upstream_response" });
    expect(JSON.stringify(responseBody)).not.toContain(SENSITIVE_SENTINEL);
  });
});
