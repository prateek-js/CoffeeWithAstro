/**
 * @license
 * Copyright (c) 2026 CoffeeWithAstro
 * SPDX-License-Identifier: BUSL-1.1
 */
import { NextResponse } from "next/server";

import { readBoundedJson as readBoundedJsonStream } from "@/lib/bounded-json";
import {
  parseSkyOverheadBody,
  parseSkyOverheadResponse,
} from "@/lib/local-sky-contract";
import { assertSameOrigin } from "@/lib/same-origin";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
const UPSTREAM_URL = `${API_BASE_URL}/sky/overhead`;
const REQUEST_LIMIT_BYTES = 4096;
const UPSTREAM_LIMIT_BYTES = 32768;
const UPSTREAM_TIMEOUT_MS = 8000;

type JsonReadResult =
  | { ok: true; value: unknown }
  | { ok: false; response: NextResponse };

function jsonError(error: string, status: number, retryAfter?: string) {
  return NextResponse.json(
    { error },
    { status, headers: retryAfter === undefined ? undefined : { "Retry-After": retryAfter } },
  );
}

async function readBoundedJson(request: Request): Promise<JsonReadResult> {
  const contentType = request.headers.get("Content-Type");
  if (!contentType || !/^application\/json(?:\s*;|\s*$)/i.test(contentType)) {
    return { ok: false, response: jsonError("unsupported_media_type", 415) };
  }

  const declaredLength = request.headers.get("Content-Length");
  if (declaredLength && /^\d+$/.test(declaredLength)) {
    const contentLength = Number(declaredLength);
    if (Number.isFinite(contentLength) && contentLength > REQUEST_LIMIT_BYTES) {
      return { ok: false, response: jsonError("request_too_large", 413) };
    }
  }

  const result = await readBoundedJsonStream(request.body, REQUEST_LIMIT_BYTES);
  if (!result.ok) {
    return {
      ok: false,
      response: jsonError(
        result.error === "body_too_large" ? "request_too_large" : "invalid_overhead_request",
        result.error === "body_too_large" ? 413 : 422,
      ),
    };
  }
  return { ok: true, value: result.value };
}

function boundedRetryAfter(value: string | null): string {
  if (!value || !/^\d+$/.test(value)) return "60";
  const retryAfter = Number(value);
  if (!Number.isSafeInteger(retryAfter) || retryAfter < 1 || retryAfter > 600) return "60";
  return String(retryAfter);
}

function allowListedError(status: number): string | null {
  switch (status) {
    case 422:
      return "invalid_overhead_request";
    case 500:
      return "overhead_calculation_failed";
    case 503:
      return "overhead_storage_unavailable";
    default:
      return null;
  }
}

export async function POST(request: Request) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;

  const json = await readBoundedJson(request);
  if (!json.ok) return json.response;
  const body = parseSkyOverheadBody(json.value);
  if (!body) return jsonError("invalid_overhead_request", 422);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const upstream = await fetch(UPSTREAM_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        as_of: body.asOf,
        latitude: body.latitude,
        longitude: body.longitude,
      }),
      cache: "no-store",
      signal: controller.signal,
    });
    const upstreamJson = await readBoundedJsonStream(upstream.body, UPSTREAM_LIMIT_BYTES);
    if (!upstreamJson.ok) {
      const malformedSuccess =
        upstream.status === 200 && upstreamJson.error !== "body_read_failed";
      return jsonError(
        malformedSuccess ? "invalid_sky_upstream_response" : "sky_upstream_unavailable",
        502,
      );
    }
    const payload = upstreamJson.value;

    if (upstream.status === 200) {
      const result = parseSkyOverheadResponse(payload, body.asOf);
      if (!result) return jsonError("invalid_sky_upstream_response", 502);
      return NextResponse.json(result);
    }

    if (upstream.status === 429) {
      if (
        typeof payload !== "object" ||
        payload === null ||
        Array.isArray(payload) ||
        Object.keys(payload).length !== 1 ||
        !("error" in payload) ||
        (payload.error !== "public_sky_rate_limited" && payload.error !== "provider_busy")
      ) {
        return jsonError("sky_upstream_unavailable", 502);
      }
      return jsonError(payload.error, 429, boundedRetryAfter(upstream.headers.get("Retry-After")));
    }

    const error = allowListedError(upstream.status);
    if (
      !error ||
      typeof payload !== "object" ||
      payload === null ||
      Array.isArray(payload) ||
      Object.keys(payload).length !== 1 ||
      !("error" in payload) ||
      payload.error !== error
    ) {
      return jsonError("sky_upstream_unavailable", 502);
    }
    return jsonError(error, upstream.status);
  } catch {
    return jsonError("sky_upstream_unavailable", 502);
  } finally {
    clearTimeout(timeout);
  }
}
