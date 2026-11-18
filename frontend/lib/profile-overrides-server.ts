/**
 * Server-side profile page-override reads (TASK-055 follow-up). Route
 * handlers and server components that enforce page audiences call
 * `loadAudienceOverrides()` rather than touching the table directly.
 */
import {
  resolveAudienceOverrides,
  type ProfileAudience,
} from "@/lib/user-profile";
import { prisma } from "@/lib/prisma";

/**
 * Current admin overrides for page audiences, keyed by overrideKey (a
 * PROFILE_PAGES href or a per-kundli tool segment). Fails safe: a
 * database error returns an empty map, so every page falls back to its
 * registry default and a DB hiccup can never take down the dashboard
 * gate the way a throwing read could.
 */
export async function loadAudienceOverrides(): Promise<Record<string, ProfileAudience>> {
  try {
    const rows = await prisma.profilePageOverride.findMany();
    return resolveAudienceOverrides(Object.fromEntries(rows.map((row) => [row.key, row.audience])));
  } catch {
    return {};
  }
}
