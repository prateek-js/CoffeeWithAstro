import { NextResponse } from "next/server";
import { metric } from "@vercel/functions";

import {
  ADMIN_UI_COOKIE_NAME,
  ADMIN_UI_SESSION_TTL_SECONDS,
  adminUiCookieOptions,
  createAdminUiSessionToken,
  verifyAdminCredentials,
} from "@/lib/admin-auth";
import {
  credentialLoginLockoutSeconds,
  isReservedLegacyOperatorLogin,
  normalizeOperatorLogin,
} from "@/lib/credential-login-throttle";
import {
  OperatorManagementError,
} from "@/lib/operator-accounts";
import { verifyOperatorCredentials } from "@/lib/operator-auth";
import { trustedIntegrationNetworkKey } from "@/lib/integration-login-throttle";
import { assertSameOrigin } from "@/lib/same-origin";
import { resolveSession } from "@/lib/resolve-session";

const MAX_LOGIN_BODY_BYTES = 4096;

type DecodeResult =
  | { ok: true; username: string; password: string }
  | { ok: false; response: NextResponse };

async function decodeLogin(request: Request): Promise<DecodeResult> {
  const contentLength = request.headers.get("content-length");
  if (contentLength && Number(contentLength) > MAX_LOGIN_BODY_BYTES) {
    return { ok: false, response: NextResponse.json({ error: "payload_too_large" }, { status: 413 }) };
  }
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return { ok: false, response: NextResponse.json({ error: "invalid_body" }, { status: 400 }) };
  }
  if (new TextEncoder().encode(raw).byteLength > MAX_LOGIN_BODY_BYTES) {
    return { ok: false, response: NextResponse.json({ error: "payload_too_large" }, { status: 413 }) };
  }
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { ok: false, response: NextResponse.json({ error: "invalid_body" }, { status: 400 }) };
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, response: NextResponse.json({ error: "invalid_body" }, { status: 400 }) };
  }
  const body = value as Record<string, unknown>;
  if (Object.keys(body).some((key) => key !== "username" && key !== "password")) {
    return { ok: false, response: NextResponse.json({ error: "invalid_body" }, { status: 422 }) };
  }
  if (typeof body.username !== "string" || typeof body.password !== "string" || !body.username || !body.password) {
    return { ok: false, response: NextResponse.json({ error: "missing_credentials" }, { status: 400 }) };
  }
  return { ok: true, username: body.username, password: body.password };
}

async function loginManagedOperator(username: string, password: string, networkKey?: string) {
  const startedAt = performance.now();
  let outcome = "invalid_credentials";
  try {
    const principal = await verifyOperatorCredentials(username, password, { networkKey });
    if (!principal) {
      return NextResponse.json({ error: outcome }, { status: 401 });
    }
    const token = await createAdminUiSessionToken(principal);
    const response = NextResponse.json({ ok: true });
    response.cookies.set(
      ADMIN_UI_COOKIE_NAME,
      token,
      adminUiCookieOptions(ADMIN_UI_SESSION_TTL_SECONDS),
    );
    outcome = "success";
    return response;
  } catch (error) {
    if (error instanceof OperatorManagementError && error.code === "throttled") {
      outcome = "throttled";
      return NextResponse.json({ error: "locked" }, {
        status: 429,
        headers: { "Retry-After": credentialLoginLockoutSeconds().toString() },
      });
    }
    outcome = "operator_unavailable";
    return NextResponse.json({ error: outcome }, { status: 503 });
  } finally {
    try {
      metric("admin.operator.login", 1, { outcome });
      metric("admin.operator.login.duration_ms", Math.max(0, performance.now() - startedAt), { outcome });
    } catch {
      // Metrics are a no-op outside supported Vercel runtimes and never decide
      // whether credentials are valid or an actor is enabled.
    }
  }
}

export async function POST(request: Request) {
  const crossOrigin = assertSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const decoded = await decodeLogin(request);
  if (!decoded.ok) return decoded.response;

  const normalized = normalizeOperatorLogin(decoded.username);
  const legacyName = normalized ?? decoded.username.trim().toLowerCase().slice(0, 256);
  if (!isReservedLegacyOperatorLogin(legacyName)) {
    return loginManagedOperator(
      decoded.username,
      decoded.password,
      trustedIntegrationNetworkKey(request),
    );
  }

  // Legacy bootstrap is deliberately isolated from managed authentication:
  // preserve the existing ADMIN session + shared credential contract.
  const session = await resolveSession(request);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const result = await verifyAdminCredentials(decoded.username, decoded.password);
  if (!result.ok) {
    if (result.reason === "locked") {
      return NextResponse.json({ error: "locked" }, { status: 429 });
    }
    return NextResponse.json({ error: result.reason }, { status: 401 });
  }
  const token = await createAdminUiSessionToken();
  const response = NextResponse.json({ ok: true });
  response.cookies.set(
    ADMIN_UI_COOKIE_NAME,
    token,
    adminUiCookieOptions(ADMIN_UI_SESSION_TTL_SECONDS),
  );
  return response;
}
