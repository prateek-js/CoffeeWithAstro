/**
 * Single source of truth for the dashboard's pages (TASK-011).
 *
 * The command palette lists these and `PATCH
 * /api/preferences/dashboard-tab` validates against it — one array so a
 * tab rename/add automatically flows to both the UI and the preference
 * validation without a second hand-maintained copy. The hrefs are plain
 * route pathnames (no query/hash) so `defaultDashboardTab` can be fed
 * straight to `signIn`'s `redirectTo`.
 */
import type { FeatureAccess, FeatureKey } from "@/lib/feature-flags";

export interface DashboardTab {
  name: string;
  href: string;
  /** When set, the tab is governed by that runtime feature flag (TASK-039). */
  feature?: FeatureKey;
}

export const DASHBOARD_TABS: DashboardTab[] = [
  { name: "Daily Brew", href: "/dashboard" },
  { name: "Birth Chart", href: "/dashboard/chart" },
  { name: "Chart Lab", href: "/dashboard/chart-lab", feature: "chart_lab" },
  { name: "Research Lab", href: "/dashboard/research-lab", feature: "research_lab" },
  { name: "Saved Charts", href: "/dashboard/kundlis" },
  { name: "Family", href: "/dashboard/family", feature: "family_charts" },
  { name: "Dream Oracle", href: "/dashboard/dream", feature: "dream_oracle" },
  { name: "Upgrade & Credits", href: "/dashboard/upgrade", feature: "upgrade_premium" },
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

/**
 * Where the "Daily Brew" tab actually links: a server route that resolves
 * the active (or latest) kundli and redirects to its Daily Brew page. The
 * tab's stored/validated href stays the bare `/dashboard`.
 */
export const DAILY_BREW_HREF = "/dashboard/daily-brew";

// Per-kundli tool pages live under /dashboard/kundlis/[id]/<tool>, so a
// plain prefix match would light up "Saved Charts" for all of them. These
// are reached from the Birth Chart page (or are the Daily Brew itself).
const KUNDLI_TOOL_TAB: Record<string, string> = {
  "daily-brew": "/dashboard",
  chart: "/dashboard/chart",
  "coffee-reader": "/dashboard/chart",
  synastry: "/dashboard/chart",
  "run-rules": "/dashboard/chart",
  "yearly-report": "/dashboard/chart",
};

/** Where a page's palette entry actually navigates (the stored href for Daily Brew is the bare route). */
export function dashboardNavHref(href: string): string {
  return href === "/dashboard" ? DAILY_BREW_HREF : href;
}

/** Pages behind a hidden (or still-loading) feature flag are dropped; locked and disabled ones stay. */
export function visibleDashboardTabs(
  access: Partial<Record<FeatureKey, FeatureAccess>>,
): DashboardTab[] {
  return DASHBOARD_TABS.filter(
    (tab) => !tab.feature || (access[tab.feature] !== "hidden" && access[tab.feature] !== "pending"),
  );
}

export function resolveActiveTabHref(
  pathname: string,
  tabs: DashboardTab[],
): string {
  const tool = pathname.match(/^\/dashboard\/kundlis\/[^/]+\/([^/]+)/)?.[1];
  const owner = tool ? KUNDLI_TOOL_TAB[tool] : undefined;
  if (owner && tabs.some((tab) => tab.href === owner)) {
    return owner;
  }
  return (
    [...tabs]
      .sort((a, b) => b.href.length - a.href.length)
      .find((tab) =>
        tab.href === "/dashboard" ? pathname === tab.href : pathname.startsWith(tab.href),
      )?.href ?? DASHBOARD_TABS[0].href
  );
}

export function isDashboardTabHref(value: unknown): value is string {
  return (
    typeof value === "string" && DASHBOARD_TABS.some((tab) => tab.href === value)
  );
}
