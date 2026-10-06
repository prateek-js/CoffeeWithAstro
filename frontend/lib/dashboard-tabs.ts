/**
 * Single source of truth for the dashboard's navigation tabs (TASK-011).
 *
 * `DashboardNav` renders this list and `PATCH
 * /api/preferences/dashboard-tab` validates against it — one array so a
 * tab rename/add automatically flows to both the UI and the preference
 * validation without a second hand-maintained copy. The hrefs are plain
 * route pathnames (no query/hash) so `defaultDashboardTab` can be fed
 * straight to `signIn`'s `redirectTo`.
 */
import type { FeatureKey } from "@/lib/feature-flags";

export interface DashboardTab {
  name: string;
  href: string;
  /** When set, the tab is governed by that runtime feature flag (TASK-039). */
  feature?: FeatureKey;
}

export const DASHBOARD_TABS: DashboardTab[] = [
  { name: "Daily Brew", href: "/dashboard" },
  { name: "Birth Chart", href: "/dashboard/chart" },
  { name: "Saved Charts", href: "/dashboard/kundlis" },
  { name: "Dream Oracle", href: "/dashboard/dream", feature: "dream_oracle" },
  { name: "Upgrade & Credits", href: "/dashboard/upgrade" },
];

/** The sign-in landing when no preference is stored. */
export const DEFAULT_DASHBOARD_HREF = "/dashboard";

/**
 * TASK-011: the bare `/dashboard` route redirects to the signed-in user's
 * stored `defaultDashboardTab` (server-side, in `app/dashboard/page.tsx`),
 * so the nav's "Daily Brew" tab must link to the `?stay=1` variant to
 * keep Daily Brew reachable when another tab is the preference. The
 * preference itself always stores the bare `/dashboard` href.
 */
export const DAILY_BREW_STAY_HREF = "/dashboard?stay=1";

export function isDashboardTabHref(value: unknown): value is string {
  return (
    typeof value === "string" && DASHBOARD_TABS.some((tab) => tab.href === value)
  );
}
