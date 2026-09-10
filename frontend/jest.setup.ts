/**
 * Jest global setup, run once per test file before it executes (see
 * `jest.config.ts`'s `setupFiles`).
 *
 * `jest-environment-jsdom`'s sandboxed global object does not include
 * Node's built-in `structuredClone` (available globally in Node 17+, but
 * not part of the DOM API jsdom emulates). `@dagrejs/dagre` v3 uses
 * `structuredClone` internally, so any test that exercises
 * `lib/dagre-layout.ts` under the `jsdom` test environment (e.g.
 * `hooks/useRuleBuilder.test.ts`, which needs jsdom for
 * `@testing-library/react`'s `renderHook`) fails with
 * "ReferenceError: structuredClone is not defined" without this polyfill.
 *
 * Uses V8's serialize/deserialize (Node's `node:v8` module) rather than a
 * naive `JSON.parse(JSON.stringify(...))` round-trip, since the latter
 * would silently corrupt values `JSON` can't represent (e.g. `Infinity`,
 * which dagre's internal graphlib layout math can produce as an edge
 * weight/rank).
 */
if (typeof globalThis.structuredClone === "undefined") {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const v8 = require("node:v8");
  globalThis.structuredClone = (value: unknown) => v8.deserialize(v8.serialize(value));
}

/**
 * Same gap as above, for `TextEncoder`/`TextDecoder`: jsdom's sandboxed
 * global object omits them even though they're globally available in Node.
 * Tests that mock crypto/decode boundaries with real byte encoding (e.g.
 * `hooks/useTransitAlerts.test.tsx`, which fakes `decryptChartPayload` via a
 * UTF-8 JSON decode) need these under `@jest-environment jsdom`.
 */
if (typeof globalThis.TextEncoder === "undefined") {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { TextEncoder, TextDecoder } = require("node:util");
  globalThis.TextEncoder = TextEncoder;
  globalThis.TextDecoder = TextDecoder;
}
