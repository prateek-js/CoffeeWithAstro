import { metric } from "@vercel/functions";

/** Bounded operation metrics for Vercel functions; local runtimes keep metric() a no-op. */
export async function measureServerOperation<T extends Response>(
  prefix: string,
  operation: string,
  handler: () => Promise<T>,
): Promise<T> {
  const startedAt = performance.now();
  let outcome: "success" | "error" = "error";
  try {
    const response = await handler();
    outcome = response.ok ? "success" : "error";
    return response;
  } finally {
    const tags = { operation, outcome };
    metric(`${prefix}.requests`, 1, tags);
    metric(`${prefix}.duration_ms`, performance.now() - startedAt, tags);
  }
}
