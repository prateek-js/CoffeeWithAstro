import Link from "next/link";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { CosmicAlertsBell } from "@/hooks/useTransitAlerts";
import { ThemeSwitcher } from "@/components/chrome/ThemeSwitcher";
import { DashboardNav } from "@/components/chrome/DashboardNav";
import { UserSubscriptionStatus } from "@/components/subscription/UserSubscriptionStatus";

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await auth();
  if (!session?.user) {
    redirect("/signin");
  }

  const initials = session.user.name 
    ? session.user.name.substring(0, 2).toUpperCase() 
    : (session.user.email ? session.user.email.substring(0, 2).toUpperCase() : "U");

  return (
    <div className="relative z-10 flex min-h-screen flex-col">
      <header className="relative z-40 flex items-center justify-between border-b border-border bg-background/80 px-6 sm:px-8 py-3.5 backdrop-blur-md">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-accent text-base shadow-sm">
            ☕
          </span>
          <div className="flex flex-col">
            <span className="font-serif text-xl font-bold tracking-tight text-foreground">
              CoffeeWithAstro
            </span>
          </div>
        </Link>
        <div className="flex items-center gap-4 sm:gap-6">
          <UserSubscriptionStatus />
          <ThemeSwitcher />
          <CosmicAlertsBell />
          
          <div className="h-6 w-px bg-border"></div>

          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-xs font-medium text-primary ring-1 ring-primary/20">
              {initials}
            </div>
            <Link 
              href="/signout" 
              className="text-sm font-medium text-foreground/70 hover:text-foreground transition-colors"
            >
              Sign out
            </Link>
          </div>
        </div>
      </header>

      <DashboardNav />

      <main className="flex-1 overflow-y-auto p-4 sm:p-8">
        <div className="mx-auto max-w-5xl">
          {children}
        </div>
      </main>
    </div>
  );
}
