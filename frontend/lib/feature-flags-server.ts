/**
 * Server-side feature-flag reads (TASK-039). Route handlers that need to
 * enforce a flag server-side should call `loadFeatureModes()` rather than
 * touching the table directly.
 */
import { defaultFeatureModes, resolveFeatureModes, type FeatureModes } from "@/lib/feature-flags";
import { prisma } from "@/lib/prisma";

/**
 * Current mode of every flag. Fails safe: a database error returns the
 * registry defaults rather than throwing, so a DB hiccup can never take down
 * the public flags endpoint that both clients poll.
 */
export async function loadFeatureModes(): Promise<FeatureModes> {
  try {
    const rows = await prisma.featureFlag.findMany();
    return resolveFeatureModes(Object.fromEntries(rows.map((row) => [row.key, row.mode])));
  } catch {
    return defaultFeatureModes();
  }
}
