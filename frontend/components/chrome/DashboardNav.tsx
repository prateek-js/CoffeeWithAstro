"use client";

import { usePathname } from "next/navigation";

import { Tabs } from "@/components/ui/Tabs";

const TABS = [
  { name: "Daily Brew", href: "/dashboard" },
  { name: "Birth Chart", href: "/dashboard/chart" },
  { name: "Saved Charts", href: "/dashboard/kundlis" },
  { name: "Dream Oracle", href: "/dashboard/dream" },
  { name: "Upgrade & Credits", href: "/dashboard/upgrade" },
];

export function DashboardNav() {
  const pathname = usePathname();

  const activeHref =
    TABS.find((tab) =>
      tab.href === "/dashboard" ? pathname === tab.href : pathname.startsWith(tab.href),
    )?.href ?? TABS[0].href;

  return (
    <nav className="w-full overflow-x-auto border-b border-border bg-surface/30 px-8 py-3 backdrop-blur-md">
      <Tabs
        items={TABS.map((tab) => ({
          id: tab.href,
          label: tab.name,
          href: tab.href,
        }))}
        active={activeHref}
      />
    </nav>
  );
}
