/**
 * App-wide singleton settings (`AppSettings` Prisma model, Task E).
 *
 * A single row with the fixed id "singleton" (seeded by migration 0007)
 * stores admin-configurable app settings, editable via `/admin/settings`.
 *
 * `getMaxFreeKundlis` replaces the old hardcoded
 * `FREE_TIER_KUNDLI_LIMIT = 5` constant in `app/api/kundli/route.ts`. It
 * creates the row on first read if missing (resilience: a database
 * provisioned without the migration seed, or a row deleted by accident,
 * still yields the same 5 the code hardcoded before this table existed)
 * so the limit never reads as undefined/NaN and blocks all saves.
 */
import { prisma } from "@/lib/prisma";

const APP_SETTINGS_ID = "singleton";

/** Matches the AppSettings.maxFreeKundlis column default (migration 0007). */
export const DEFAULT_MAX_FREE_KUNDLIS = 5;

export async function getMaxFreeKundlis(): Promise<number> {
  const settings = await prisma.appSettings.upsert({
    where: { id: APP_SETTINGS_ID },
    update: {},
    create: { id: APP_SETTINGS_ID },
  });
  return settings.maxFreeKundlis;
}
