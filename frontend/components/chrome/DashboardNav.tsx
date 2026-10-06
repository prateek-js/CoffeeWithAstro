"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";

import { useFeatureAccess } from "@/components/feature-flags/FeatureFlagsProvider";
import { DAILY_BREW_STAY_HREF, DASHBOARD_TABS } from "@/lib/dashboard-tabs";
import { Tabs } from "@/components/ui/Tabs";

/**
 * Dashboard tab navigation (TASK-011): renders `DASHBOARD_TABS`
 * (`lib/dashboard-tabs.ts` — the same list the
 * `/api/preferences/dashboard-tab` route validates against) and adds a
 * per-tab "Set as default" affordance. The active tab shows a
 * star-toggled button that persists `User.defaultDashboardTab` via the
 * preference route, following `ThemeSwitcher`'s optimistic-with-rollback
 * pattern: the success state flips immediately, and any failure (401
 * session expiry, 400, network) reverts and is logged so the UI never
 * claims a default that wasn't actually persisted.
 *
 * "Daily Brew" links to the `?stay=1` variant (`DAILY_BREW_STAY_HREF`)
 * because the bare `/dashboard` route redirects to the user's stored
 * default tab server-side — without the flag, picking the Daily Brew tab
 * while another tab is the default would bounce right back.
 *
 * Unauthenticated visitors never see the affordance (there is no user to
 * persist for — same convention as `ThemeSwitcher`'s session check).
 */
export function DashboardNav() {
  const pathname = usePathname();
  const { status } = useSession();
  const featureAccess = useFeatureAccess();
  // Tabs behind a hidden (or still-loading) feature flag are dropped; the
  // full DASHBOARD_TABS list still backs the default-tab validation.
  const visibleTabs = DASHBOARD_TABS.filter(
    (tab) => !tab.feature || (featureAccess[tab.feature] !== "hidden" && featureAccess[tab.feature] !== "pending"),
  );
  const [defaultTab, setDefaultTab] = useState<string | null>(null);
  const [pendingTab, setPendingTab] = useState<string | null>(null);

  const activeHref =
    visibleTabs.find((tab) =>
      tab.href === "/dashboard" ? pathname === tab.href : pathname.startsWith(tab.href),
    )?.href ?? DASHBOARD_TABS[0].href;

  function navHref(href: string): string {
    return href === "/dashboard" ? DAILY_BREW_STAY_HREF : href;
  }

  async function handleSetDefault(href: string) {
    if (status !== "authenticated" || pendingTab) return;

    const previous = defaultTab;
    setDefaultTab(href);
    setPendingTab(href);
    try {
      const response = await fetch("/api/preferences/dashboard-tab", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tab: href }),
      });

      if (!response.ok) {
        console.error(
          `Failed to persist default dashboard tab (status ${response.status}); reverting.`,
        );
        setDefaultTab(previous);
      }
    } catch (error) {
      console.error("Failed to persist default dashboard tab; reverting.", error);
      setDefaultTab(previous);
    } finally {
      setPendingTab(null);
    }
  }

  return (
    <nav className="w-full border-b border-border bg-surface/30 backdrop-blur-md">
      <div className="flex items-center gap-3 overflow-x-auto px-8 py-3">
        <Tabs
          items={visibleTabs.map((tab) => ({
            id: tab.href,
            label: tab.name,
            href: navHref(tab.href),
          }))}
          active={activeHref}
        />
        {status === "authenticated" && (
          <button
            type="button"
            onClick={() => handleSetDefault(activeHref)}
            disabled={pendingTab !== null}
            aria-pressed={defaultTab === activeHref}
            title={
              defaultTab === activeHref
                ? "This tab is your sign-in landing page"
                : "Make this tab your sign-in landing page"
            }
            data-testid={`set-default-tab-${activeHref.replace(/\//g, "-")}`}
            className="ml-auto shrink-0 rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-medium text-foreground/70 transition-colors hover:border-primary/60 hover:text-foreground disabled:opacity-50"
          >
            {pendingTab === activeHref
              ? "Saving…"
              : defaultTab === activeHref
                ? "★ Default tab"
                : "Set as default"}
          </button>
        )}
      </div>
    </nav>
  );
}
