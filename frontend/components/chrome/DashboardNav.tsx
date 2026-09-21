"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { name: "Daily Brew", href: "/dashboard" },
  { name: "Birth Chart", href: "/dashboard/chart" },
  { name: "Saved Charts", href: "/dashboard/kundlis" },
  { name: "Dream Oracle", href: "/dashboard/dream" },
  { name: "Upgrade & Credits", href: "/dashboard/upgrade" },
];

export function DashboardNav() {
  const pathname = usePathname();

  return (
    <nav className="flex w-full items-center gap-6 overflow-x-auto border-b border-border bg-surface/50 px-8 py-3 backdrop-blur-md">
      {TABS.map((tab) => {
        const isActive =
          tab.href === "/dashboard"
            ? pathname === tab.href
            : pathname.startsWith(tab.href);

        return (
          <Link
            key={tab.name}
            href={tab.href}
            className={`whitespace-nowrap pb-1 font-medium transition-colors ${
              isActive
                ? "border-b-2 border-primary text-primary"
                : "border-b-2 border-transparent text-foreground/60 hover:text-foreground"
            }`}
          >
            {tab.name}
          </Link>
        );
      })}
    </nav>
  );
}
