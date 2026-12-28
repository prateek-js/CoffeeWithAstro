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
const URL = "http://localhost:3000/api/sky/overhead";
const REQUEST_AS_OF = "2026-12-28T12:00:00+05:30";
const SENSITIVE_SENTINEL = "observer-provider-secret";
const BODY_NAMES = [
  "Sun",
  "Moon",
  "Mercury",
  "Venus",
  "Mars",
  "Jupiter",
  "Saturn",
] as const;

function validRequest() {
  return { asOf: REQUEST_AS_OF, latitude: 12.9716, longitude: 77.5946 };
}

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

function trackedResponse(chunks: Uint8Array[], status = 200) {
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
  return { response: new Response(stream, { status }), cancel, enqueued };
}

function backendOverhead() {
  return {
    as_of: "2026-12-28T01:30:00-05:00",
    time_zone_name: "Asia/Kolkata",
    time_display_basis: "selected-place",
    altitude_model: "geometric-sea-level",
    bodies: BODY_NAMES.map((body, index) => ({
      body,
      true_altitude_deg: index - 3,
      azimuth_deg: index * 30,
      above_horizon: index > 3,
    })),
  };
}

function upstreamJson(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

describe("POST /api/sky/overhead", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedSameOrigin.mockReturnValue(null);
    global.fetch = jest.fn();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("rejects cross-origin requests before reading the body or calling upstream", async () => {
    const incoming = request(validRequest());
    const text = jest.spyOn(incoming, "text");
    mockedSameOrigin.mockReturnValue(
      NextResponse.json({ error: "cross_origin_rejected" }, { status: 403 }),
    );

    const response = await POST(incoming);

    expect(response.status).toBe(403);
    expect(text).not.toHaveBeenCalled();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("maps the exact anonymous request and validates offset-equivalent backend output", async () => {
    (global.fetch as jest.Mock).mockResolvedValue(upstreamJson(backendOverhead()));

    const response = await POST(request(validRequest()));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      asOf: "2026-12-28T06:30:00.000Z",
      timeZoneName: "Asia/Kolkata",
      timeDisplayBasis: "selected-place",
      altitudeModel: "geometric-sea-level",
      bodies: BODY_NAMES.map((body, index) => ({
        body,
        trueAltitudeDeg: index - 3,
        azimuthDeg: index * 30,
        aboveHorizon: index > 3,
      })),
    });
    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [upstreamUrl, init] = (global.fetch as jest.Mock).mock.calls[0] as [string, RequestInit];
    expect(upstreamUrl).toBe("http://localhost:8000/sky/overhead");
    expect(init).toMatchObject({
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ as_of: REQUEST_AS_OF, latitude: 12.9716, longitude: 77.5946 }),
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
    { ...validRequest(), asOf: "2026-12-28T12:00:00" },
    { ...validRequest(), asOf: "2026-02-30T12:00:00Z" },
    { ...validRequest(), latitude: true },
    { ...validRequest(), longitude: "77.5" },
    { ...validRequest(), target: "https://evil.example" },
  ])("returns a bounded validation error for malformed input: %p", async (body) => {
    const response = await POST(request(body));
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: "invalid_overhead_request" });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("rejects a missing field rather than supplying a default coordinate", async () => {
    const { longitude: _missing, ...body } = validRequest();
    const response = await POST(request(body));
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: "invalid_overhead_request" });
  });

  it("rejects non-JSON content types", async () => {
    const response = await POST(request(validRequest(), { "Content-Type": "text/plain" }));
    expect(response.status).toBe(415);
    expect(await response.json()).toEqual({ error: "unsupported_media_type" });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("rejects an oversized raw body before JSON parsing", async () => {
    const response = await POST(request({ ...validRequest(), padding: "a".repeat(5000) }));
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ error: "request_too_large" });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("cancels an undeclared upstream stream before data beyond 32 KiB", async () => {
    const upstream = trackedResponse([
      new Uint8Array(32769),
      Uint8Array.from([0x7b, 0x7d]),
      Uint8Array.from([0x7b, 0x7d]),
    ]);
    expect(upstream.response.headers.get("Content-Length")).toBeNull();
    (global.fetch as jest.Mock).mockResolvedValue(upstream.response);

    const response = await POST(request(validRequest()));

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "invalid_sky_upstream_response" });
    expect(upstream.enqueued).toEqual([32769]);
    expect(upstream.cancel).toHaveBeenCalledTimes(1);
    expect(upstream.response.body?.locked).toBe(false);
  });

  it.each([
    [422, "invalid_overhead_request"],
    [500, "overhead_calculation_failed"],
    [503, "overhead_storage_unavailable"],
  ])("preserves only the allow-listed upstream %s error", async (status, error) => {
    (global.fetch as jest.Mock).mockResolvedValue(upstreamJson({ error }, status));
    const response = await POST(request(validRequest()));
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error });
  });

  it.each([
    ["9", "9"],
    ["301", "301"],
    ["450", "450"],
    ["600", "600"],
    ["601", "60"],
    ["9999", "60"],
    ["1.5", "60"],
    ["secret", "60"],
  ])("bounds the numeric retry header for throttling: %s", async (retryAfter, expected) => {
    (global.fetch as jest.Mock).mockResolvedValue(
      upstreamJson({ error: "public_sky_rate_limited" }, 429, { "Retry-After": retryAfter }),
    );
    const response = await POST(request(validRequest()));
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: "public_sky_rate_limited" });
    expect(response.headers.get("Retry-After")).toBe(expected);
  });

  it("preserves provider_busy with a numeric fallback", async () => {
    (global.fetch as jest.Mock).mockResolvedValue(
      upstreamJson({ error: "provider_busy" }, 429),
    );
    const response = await POST(request(validRequest()));
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: "provider_busy" });
    expect(response.headers.get("Retry-After")).toBe("60");
  });

  it("maps thrown network failures to a safe 502 without query, coordinate, or stack logs", async () => {
    (global.fetch as jest.Mock).mockRejectedValue(new Error(SENSITIVE_SENTINEL));
    const errorLog = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await POST(request(validRequest()));
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "sky_upstream_unavailable" });
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain(SENSITIVE_SENTINEL);
    expect(JSON.stringify(errorLog.mock.calls)).not.toContain("12.9716");
    errorLog.mockRestore();
  });

  it("aborts a pending upstream request at a bounded deadline", async () => {
    jest.useFakeTimers();
    (global.fetch as jest.Mock).mockImplementation((_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => {
          reject(new DOMException(SENSITIVE_SENTINEL, "AbortError"));
        });
      }),
    );

    const pending = POST(request(validRequest()));
    await jest.advanceTimersByTimeAsync(10_000);
    const response = await pending;

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "sky_upstream_unavailable" });
  });

  it("rejects malformed upstream JSON without returning its text", async () => {
    (global.fetch as jest.Mock).mockResolvedValue(
      new Response(`{"as_of":"${SENSITIVE_SENTINEL}"`, { status: 200 }),
    );
    const response = await POST(request(validRequest()));
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "invalid_sky_upstream_response" });
  });

  it("rejects a valid response belonging to a different instant", async () => {
    (global.fetch as jest.Mock).mockResolvedValue(
      upstreamJson({ ...backendOverhead(), as_of: "2026-12-28T06:30:01Z" }),
    );
    const response = await POST(request(validRequest()));
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "invalid_sky_upstream_response" });
  });

  it("rejects duplicate and wrong-order backend bodies", async () => {
    const duplicate = backendOverhead();
    duplicate.bodies[1] = { ...duplicate.bodies[1], body: "Sun" };
    const reordered = backendOverhead();
    [reordered.bodies[0], reordered.bodies[1]] = [reordered.bodies[1], reordered.bodies[0]];

    for (const body of [duplicate, reordered]) {
      (global.fetch as jest.Mock).mockResolvedValueOnce(upstreamJson(body));
      const response = await POST(request(validRequest()));
      expect(response.status).toBe(502);
      expect(await response.json()).toEqual({ error: "invalid_sky_upstream_response" });
    }
  });

  it("rejects unknown successful response fields and sensitive error extras", async () => {
    const cases = [
      { ...backendOverhead(), recipient: SENSITIVE_SENTINEL },
      { error: "overhead_storage_unavailable", recipient: SENSITIVE_SENTINEL },
    ];
    for (const [index, body] of cases.entries()) {
      (global.fetch as jest.Mock).mockResolvedValueOnce(upstreamJson(body, index === 0 ? 200 : 503));
      const response = await POST(request(validRequest()));
      expect(response.status).toBe(502);
      expect(await response.json()).toEqual({
        error: index === 0 ? "invalid_sky_upstream_response" : "sky_upstream_unavailable",
      });
    }
  });

  it("does not treat an unexpected upstream status as an allow-listed result", async () => {
    (global.fetch as jest.Mock).mockResolvedValue(
      upstreamJson({ error: "overhead_calculation_failed" }, 200),
    );
    const response = await POST(request(validRequest()));
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "invalid_sky_upstream_response" });
  });
});
