"use client";

import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";

import { useCommandPaletteOpen } from "@/components/command/CommandProvider";
import { useFeatureAccess } from "@/components/feature-flags/FeatureFlagsProvider";
import { useProfile } from "@/components/profile/ProfileProvider";
import { resolveActiveTabHref, visibleDashboardTabs } from "@/lib/dashboard-tabs";
import { profileCanAccessPathname } from "@/lib/user-profile";

const subscribeNever = () => () => {};
// Server and first paint show the Mac key; non-Mac browsers switch right after hydration.
const isMacSnapshot = () => /Mac|iPhone|iPad/.test(navigator.platform);

/** The header's way into the palette: names the current page and shows the shortcut. */
export function CommandTrigger() {
  const { setOpen } = useCommandPaletteOpen();
  const pathname = usePathname();
  const featureAccess = useFeatureAccess();
  const profile = useProfile();
  const isMac = useSyncExternalStore(subscribeNever, isMacSnapshot, () => true);

  const tabs = visibleDashboardTabs(featureAccess).filter((tab) =>
    profileCanAccessPathname(profile, tab.href),
  );
  const current = tabs.find((tab) => tab.href === resolveActiveTabHref(pathname, tabs));

  return (
    <div className="flex min-w-0 flex-1 items-center justify-center gap-3">
      {current && (
        <span className="hidden shrink-0 text-sm font-medium text-foreground/70 lg:inline" data-testid="current-page-label">
          {current.name}
        </span>
      )}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open command palette"
        data-testid="command-trigger"
        className="flex min-w-0 max-w-md flex-1 items-center gap-2 rounded-xl border border-border bg-surface/70 px-3 py-2 text-sm text-foreground/60 transition-colors hover:border-primary/60 hover:text-foreground sm:flex-none sm:basis-80"
      >
        <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden>
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M11 18a7 7 0 100-14 7 7 0 000 14z" />
        </svg>
        <span className="hidden flex-1 truncate text-left sm:inline">Jump to…</span>
        <kbd className="ml-auto hidden rounded border border-border px-1.5 py-0.5 text-[10px] sm:inline">
          {isMac ? "⌘K" : "Ctrl K"}
        </kbd>
      </button>
    </div>
  );
}
