import Link from "next/link";
import type { ReactNode } from "react";

import { CosmicAlertsBell } from "@/hooks/useTransitAlerts";
import { DesignSystemNavLink } from "@/components/chrome/DesignSystemNavLink";
import { FidelityToggle } from "@/components/chrome/FidelityToggle";
import { SpecInspectorOverlay } from "@/components/chrome/SpecInspectorOverlay";
import { ThemeSwitcher } from "@/components/chrome/ThemeSwitcher";
import { SubscriptionBadge } from "@/components/subscription/SubscriptionBadge";
import { FidelityProvider } from "@/lib/fidelity-provider";
import { DashboardNav } from "@/components/chrome/DashboardNav";

export default function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="relative z-10 flex min-h-screen flex-col">
      <FidelityProvider>
        <header className="flex items-center justify-between border-b border-border bg-background/80 px-8 py-4 backdrop-blur-md">
          <Link href="/dashboard" className="font-serif text-2xl font-medium tracking-tight text-primary">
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

        <DashboardNav />

        <main className="flex-1 overflow-y-auto p-4 sm:p-8">
          <div className="mx-auto max-w-5xl">
            {children}
          </div>
        </main>
      </FidelityProvider>
    </div>
  );
}
