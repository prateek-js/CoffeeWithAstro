import Link from "next/link";
import type { ReactNode } from "react";

import { CosmicAlertsBell } from "@/hooks/useTransitAlerts";
import { DesignSystemNavLink } from "@/components/chrome/DesignSystemNavLink";
import { FidelityToggle } from "@/components/chrome/FidelityToggle";
import { SpecInspectorOverlay } from "@/components/chrome/SpecInspectorOverlay";
import { ThemeSwitcher } from "@/components/chrome/ThemeSwitcher";
import { SubscriptionBadge } from "@/components/subscription/SubscriptionBadge";
import { FidelityProvider } from "@/lib/fidelity-provider";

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
 *
 * `ThemeSwitcher` (plan.md Task 25) was added to this same header — the
 * plan's acceptance criterion is explicit that it's "mounted in the
 * dashboard nav", and this is the only shared nav/chrome surface that
 * exists in the app so far.
 *
 * `DesignSystemNavLink` (plan.md Task 36) opens the Design System modal
 * from here per that task's "modal opened from dashboard nav" acceptance
 * criterion — not in Task 36's explicit file list, but the task's own
 * instructions permit adding a minimal nav entry point using judgment.
 */
export default function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      {/*
       * FidelityProvider (plan.md Task 37) is mounted unconditionally and
       * inert at its "hi-fi" default; only the admin-gated FidelityToggle
       * can change the value, so non-admins always see the production
       * rendering. SpecInspectorOverlay self-gates on the admin role.
       */}
      <FidelityProvider>
        <header className="flex items-center justify-between border-b border-black/10 px-8 py-4 dark:border-white/15">
          <Link href="/dashboard" className="font-serif text-lg font-semibold">
            CoffeeWithAstro
          </Link>
          <div className="flex items-center gap-4">
            <FidelityToggle />
            <SpecInspectorOverlay />
            <DesignSystemNavLink />
            <ThemeSwitcher />
            <CosmicAlertsBell />
            <SubscriptionBadge />
          </div>
        </header>

        <div className="flex-1">{children}</div>
      </FidelityProvider>
    </div>
  );
}
