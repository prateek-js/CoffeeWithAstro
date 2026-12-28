/**
 * @license
 * Copyright (c) 2026 CoffeeWithAstro
 * SPDX-License-Identifier: BUSL-1.1
 */

export type BoundedJsonFailure = "invalid_json" | "body_too_large" | "body_read_failed";

export type BoundedJsonResult =
  | { ok: true; value: unknown }
  | { ok: false; error: BoundedJsonFailure };

/**
 * Incrementally decode one UTF-8 JSON body without retaining bytes over the
 * limit. Overflow is canceled before the offending chunk is copied or decoded.
 */
export async function readBoundedJson(
  body: ReadableStream<Uint8Array> | null,
  limitBytes: number,
): Promise<BoundedJsonResult> {
  if (!body) return { ok: false, error: "invalid_json" };

  const reader = body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const textParts: string[] = [];
  let consumedBytes = 0;

  try {
    while (true) {
      let readResult: ReadableStreamReadResult<Uint8Array>;
      try {
        readResult = await reader.read();
      } catch {
        return { ok: false, error: "body_read_failed" };
      }
      if (readResult.done) break;

      const chunk = readResult.value;
      if (consumedBytes + chunk.byteLength > limitBytes) {
        return { ok: false, error: "body_too_large" };
      }
      consumedBytes += chunk.byteLength;

      // Copy only accepted bytes so a small view cannot retain a larger buffer.
      const boundedChunk = chunk.slice();
      try {
        textParts.push(decoder.decode(boundedChunk, { stream: true }));
      } catch {
        return { ok: false, error: "invalid_json" };
      }
    }

    try {
      textParts.push(decoder.decode());
      return { ok: true, value: JSON.parse(textParts.join("")) as unknown };
    } catch {
      return { ok: false, error: "invalid_json" };
    }
  } finally {
    try {
      await reader.cancel();
    } catch {
      // Preserve the bounded result even if the underlying source also fails.
    } finally {
      reader.releaseLock();
    }
  }
}
