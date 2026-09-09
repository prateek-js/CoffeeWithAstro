/**
 * Coffee Cup Reader proxy route (plan.md Task 35).
 *
 * POST /api/coffee-reading — proxies the multipart upload to FastAPI's
 * `POST /coffee-reading`. The request body is a multipart form containing
 * `kundli_id` and the image `file`; this route streams the form data
 * straight through as multipart (via Request's built-in FormData parsing
 * and re-serialization) — the image is NEVER unpacked into a JSON payload
 * or buffered into a base64 string.
 *
 * Auth.js's own session cookie is never forwarded to FastAPI (per Amendment
 * 2 / Task 11). Instead, this route resolves the current session once and
 * passes it into `getBackendToken(session)`, which mints a separate,
 * short-lived HS256 JWT for the `Authorization: Bearer` header on the
 * outbound FastAPI call. If there is no session, `getBackendToken` returns
 * `null` and this route returns 401 without minting a token or calling
 * FastAPI at all.
 *
 * Upstream status codes (404 unknown kundli, 403 not-owner, 402
 * quota_exhausted, 422 file validation) are passed through verbatim so the
 * client can react to each — most importantly the 402, which opens the
 * token-purchase flow.
 */
import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/auth";
import { getBackendToken } from "@/lib/backend-token";
import { assertSameOrigin } from "@/lib/same-origin";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export async function POST(request: NextRequest) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;

  const session = await auth();
  const token = await getBackendToken(session);
  if (!token) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  // Parse the incoming multipart request. FastAPI's endpoint declares
  // `kundli_id` as a Form field and `image` as a File field, so the
  // browser's FormData (which names the file part "image") passes through
  // as-is. If the body isn't parseable multipart, FastAPI will 422 the
  // re-forwarded request — we surface a 422 locally only when the form
  // itself is unreadable.
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "multipart form data with kundli_id and image is required" },
      { status: 422 },
    );
  }

  if (
    typeof formData.get("kundli_id") !== "string" ||
    !(formData.get("image") instanceof File)
  ) {
    return NextResponse.json(
      { error: "kundli_id and an image file are required" },
      { status: 422 },
    );
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(`${API_BASE_URL}/coffee-reading`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      // Pass the multipart body through as multipart — no JSON buffering.
      body: formData,
    });
  } catch {
    return NextResponse.json({ error: "upstream_unreachable" }, { status: 502 });
  }

  const data = await upstreamResponse.json().catch(() => null);
  return NextResponse.json(data, { status: upstreamResponse.status });
}
