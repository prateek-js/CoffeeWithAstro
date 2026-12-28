/**
 * @license
 * Copyright (c) 2026 CoffeeWithAstro
 * SPDX-License-Identifier: BUSL-1.1
 */
import { readBoundedJson } from "../bounded-json";

function trackedStream(chunks: Uint8Array[]) {
  let index = 0;
  const enqueued: number[] = [];
  const pull = jest.fn((controller: ReadableStreamDefaultController<Uint8Array>) => {
    const chunk = chunks[index];
    index += 1;
    if (chunk) {
      enqueued.push(chunk.byteLength);
      controller.enqueue(chunk);
    } else {
      controller.close();
    }
  });
  const cancel = jest.fn(() => Promise.resolve());
  const body = new ReadableStream<Uint8Array>({ pull, cancel }, { highWaterMark: 0 });
  const reader = body.getReader();
  const readerCancel = jest.spyOn(reader, "cancel");
  jest.spyOn(body, "getReader").mockReturnValue(reader);
  return { body, pull, cancel, readerCancel, enqueued };
}

describe("readBoundedJson", () => {
  it("null_body_is_invalid_json", async () => {
    await expect(readBoundedJson(null, 4096)).resolves.toEqual({
      ok: false,
      error: "invalid_json",
    });
  });

  it("cancels_at_the_declared_byte_boundary_without_reading_later_chunks", async () => {
    const { body, cancel, readerCancel, enqueued } = trackedStream([
      new Uint8Array(4097),
      Uint8Array.from([0x7b, 0x7d]),
      Uint8Array.from([0x7b, 0x7d]),
    ]);

    await expect(readBoundedJson(body, 4096)).resolves.toEqual({
      ok: false,
      error: "body_too_large",
    });
    expect(enqueued).toEqual([4097]);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(readerCancel).toHaveBeenCalledTimes(1);
    expect(body.locked).toBe(false);
  });

  it("decodes_a_valid_multibyte_character_split_across_reader_chunks", async () => {
    const { body, readerCancel } = trackedStream([
      Uint8Array.from([0x7b, 0x22, 0x71, 0x22, 0x3a, 0x22, 0xc3]),
      Uint8Array.from([0xa9, 0x22, 0x7d]),
    ]);

    await expect(readBoundedJson(body, 4096)).resolves.toEqual({
      ok: true,
      value: { q: "é" },
    });
    expect(readerCancel).toHaveBeenCalledTimes(1);
    expect(body.locked).toBe(false);
  });

  it.each([
    [[0x7b, 0x22, 0x71, 0x22, 0x3a, 0x22, 0xc3, 0x28, 0x22, 0x7d]],
    [[0x7b, 0x22, 0x71, 0x22, 0x3a, 0x22, 0xe2, 0x82]],
  ])("rejects_invalid_or_terminal_partial_utf8_without_echoing_payload", async (bytes) => {
    const { body, readerCancel } = trackedStream([Uint8Array.from(bytes)]);
    const errorLog = jest.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(readBoundedJson(body, 4096)).resolves.toEqual({
      ok: false,
      error: "invalid_json",
    });
    expect(readerCancel).toHaveBeenCalledTimes(1);
    expect(body.locked).toBe(false);
    expect(errorLog).not.toHaveBeenCalled();
    errorLog.mockRestore();
  });

  it("releases_the_reader_and_classifies_read_failure_not_as_overflow", async () => {
    const cancel = jest.fn(() => Promise.resolve());
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.error(new Error("private provider stream failure"));
      },
      cancel,
    });
    const reader = body.getReader();
    const readerCancel = jest.spyOn(reader, "cancel");
    jest.spyOn(body, "getReader").mockReturnValue(reader);

    await expect(readBoundedJson(body, 4096)).resolves.toEqual({
      ok: false,
      error: "body_read_failed",
    });
    expect(readerCancel).toHaveBeenCalledTimes(1);
    expect(body.locked).toBe(false);
  });

  it("still_cancels_and_releases_an_errored_reader_when_cancel_also_fails", async () => {
    const cancel = jest.fn(() => Promise.reject(new Error("cancel failed")));
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.error(new Error("read failed"));
      },
      cancel,
    });
    const reader = body.getReader();
    const readerCancel = jest.spyOn(reader, "cancel");
    jest.spyOn(body, "getReader").mockReturnValue(reader);

    await expect(readBoundedJson(body, 4096)).resolves.toEqual({
      ok: false,
      error: "body_read_failed",
    });
    expect(readerCancel).toHaveBeenCalledTimes(1);
    expect(body.locked).toBe(false);
  });
});
