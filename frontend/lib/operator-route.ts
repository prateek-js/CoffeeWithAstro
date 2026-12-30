import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { OperatorManagementError } from "./operator-accounts";

export const MAX_OPERATOR_BODY_BYTES = 4096;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function hasExactKeys(body: Record<string, unknown>, expected: string[]): boolean {
  const keys = Object.keys(body);
  return keys.length === expected.length && keys.every((key) => expected.includes(key));
}

export function operatorJson<T>(data: T, init?: { status?: number }): NextResponse {
  return NextResponse.json(data, {
    status: init?.status ?? 200,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function readOperatorJson(
  request: NextRequest,
): Promise<{ ok: true; value: unknown } | { ok: false; response: NextResponse }> {
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return { ok: false, response: operatorJson({ error: "invalid_json" }, { status: 400 }) };
  }
  if (Buffer.byteLength(raw, "utf8") > MAX_OPERATOR_BODY_BYTES) {
    return { ok: false, response: operatorJson({ error: "body_too_large" }, { status: 413 }) };
  }
  try {
    return { ok: true, value: JSON.parse(raw) as unknown };
  } catch {
    return { ok: false, response: operatorJson({ error: "invalid_json" }, { status: 400 }) };
  }
}

const ERROR_COPY: Record<string, string> = {
  invalid_input: "Provide a valid operator login and optional display name.",
  login_taken: "That operator login is unavailable. Choose another one.",
  operator_not_found: "Operator not found.",
  self_disable: "You cannot disable the operator you are currently signed in as.",
  environment_managed: "The environment administrator must be managed through environment credentials.",
  actor_forbidden: "Administrator access is required.",
  operator_unavailable: "Operator service is temporarily unavailable. Try again shortly.",
  throttled: "Too many failed attempts. Try again later.",
};

export function operatorErrorResponse(error: unknown): NextResponse {
  if (error instanceof OperatorManagementError) {
    return operatorJson({
      error: error.code === "invalid_input" ? "validation_error" : error.code,
      message: ERROR_COPY[error.code] ?? ERROR_COPY.operator_unavailable,
    }, { status: error.status });
  }
  return operatorJson({
    error: "operator_unavailable",
    message: ERROR_COPY.operator_unavailable,
  }, { status: 503 });
}
