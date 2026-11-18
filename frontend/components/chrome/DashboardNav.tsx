"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import { useFeatureAccess } from "@/components/feature-flags/FeatureFlagsProvider";
import { useProfile } from "@/components/profile/ProfileProvider";
import {
  DAILY_BREW_STAY_HREF,
  resolveActiveTabHref,
  visibleDashboardTabs,
} from "@/lib/dashboard-tabs";
import { profileCanAccessPathname } from "@/lib/user-profile";

export function DashboardNav() {
  const pathname = usePathname();
  const featureAccess = useFeatureAccess();
  const profile = useProfile();
  const tabs = visibleDashboardTabs(featureAccess).filter((tab) =>
    profileCanAccessPathname(profile, tab.href),
  );
  const activeHref = resolveActiveTabHref(pathname, tabs);

  // Surface Moon Transit as a first-class destination alongside the core tabs.
  const navItems = tabs.flatMap((tab) => {
    if (tab.href === "/dashboard/chart") {
      return [
        tab,
        { name: "Moon Transit", href: "/dashboard/chart?view=transit" },
      ];
    }
    return [tab];
  });

  const searchParams = useSearchParams();
  const isMoonTransit =
    pathname.startsWith("/dashboard/transit") ||
    (pathname === "/dashboard/chart" && searchParams.get("view") === "transit");

  return (
    <nav
      aria-label="Dashboard navigation"
      className="border-b border-border/60 bg-background/60 backdrop-blur-md"
    >
      <div className="mx-auto flex max-w-6xl items-center gap-1 overflow-x-auto px-4 sm:px-8">
        {navItems.map((item) => {
          const href = item.href === "/dashboard" ? DAILY_BREW_STAY_HREF : item.href;
          const active =
            item.href === "/dashboard/chart?view=transit"
              ? isMoonTransit
              : !isMoonTransit && item.href === activeHref;

          return (
            <Link
              key={item.href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`whitespace-nowrap border-b-2 px-3 py-2.5 text-xs sm:text-sm font-medium transition-colors ${
                active
                  ? "border-primary text-foreground"
                  : "border-transparent text-foreground/65 hover:border-border hover:text-foreground"
              }`}
            >
              {item.name}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
