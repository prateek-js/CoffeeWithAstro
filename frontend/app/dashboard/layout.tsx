import Link from "next/link";
import type { ReactNode } from "react";

import { SubscriptionBadge } from "@/components/subscription/SubscriptionBadge";

/**
 * Shared layout for every `/dashboard/*` route (plan.md Task 21).
 *
 * There was no pre-existing `frontend/app/dashboard/layout.tsx` or
 * equivalent nav component before this task — each dashboard page rendered
 * its own standalone `<div>` with no shared chrome. This adds one, purely
 * so `SubscriptionBadge` (current tier + token balance) has a persistent
 * home across all dashboard pages, per the plan's acceptance criterion.
 * It intentionally stays minimal (brand link + badge) rather than
 * introducing new nav links, which is out of this task's scope.
 */
export default function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center justify-between border-b border-black/10 px-8 py-4 dark:border-white/15">
        <Link href="/dashboard" className="text-lg font-semibold">
          CoffeeWithAstro
        </Link>
        <SubscriptionBadge />
      </header>

      <div className="flex-1">{children}</div>
    </div>
  );
}
