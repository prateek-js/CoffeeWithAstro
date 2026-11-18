import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { CosmicAlertsBell } from "@/hooks/useTransitAlerts";
import { DashboardNav } from "@/components/chrome/DashboardNav";
import { ThemeToggle } from "@/components/chrome/ThemeToggle";
import { CommandPalette } from "@/components/command/CommandPalette";
import { CommandProvider } from "@/components/command/CommandProvider";
import { CommandTrigger } from "@/components/command/CommandTrigger";
import { GlobalCommands } from "@/components/command/GlobalCommands";
import { UserSubscriptionStatus } from "@/components/subscription/UserSubscriptionStatus";
import { ProfileProvider } from "@/components/profile/ProfileProvider";
import { getProfileForSession } from "@/lib/profile-guard";

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await auth();
  if (!session?.user) {
    redirect("/signin");
  }

  // TASK-055: resolve the experience profile once per navigation and hand
  // it to the client chrome (nav + command palette filter their entries
  // with it). Per-page enforcement lives in each page's own guard
  // (assertProfileAccess) — the layout only feeds the context, it cannot
  // know which page (or per-kundli tool) is about to render.
  const profile = await getProfileForSession(session.user.id);

  const initials = session.user.name
    ? session.user.name.substring(0, 2).toUpperCase()
    : (session.user.email ? session.user.email.substring(0, 2).toUpperCase() : "U");

  return (
    <CommandProvider>
      <ProfileProvider profile={profile}>
      <div className="relative z-10 flex min-h-screen flex-col">
        <GlobalCommands />
        <CommandPalette />
        <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-xl">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-8">
            <Link href="/dashboard" className="flex shrink-0 items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-accent text-base shadow-sm">
                ☕
              </span>
              <span className="hidden font-serif text-xl font-bold tracking-tight text-foreground sm:inline">
                CoffeeWithAstro
              </span>
            </Link>

            <CommandTrigger />

            <div className="flex shrink-0 items-center gap-2.5 sm:gap-4">
              <UserSubscriptionStatus />
              <ThemeToggle />
              <CosmicAlertsBell />

              <div className="hidden h-5 w-px bg-border sm:block" />

              <div className="flex items-center gap-2.5">
                <div
                  className="hidden h-8 w-8 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary ring-1 ring-primary/25 sm:flex"
                  aria-hidden="true"
                >
                  {initials}
                </div>
                <Link
                  href="/signout"
                  className="text-xs sm:text-sm font-medium text-foreground/70 transition-colors hover:text-foreground"
                >
                  Sign out
                </Link>
              </div>
            </div>
          </div>

          <Suspense
            fallback={
              <div className="h-[42px] border-b border-border/60 bg-background/60 backdrop-blur-md" />
            }
          >
            <DashboardNav />
          </Suspense>
        </header>

        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-8 sm:py-8">
          <div className="mx-auto max-w-6xl">
            {children}
          </div>
        </main>
      </div>
      </ProfileProvider>
    </CommandProvider>
  );
}
