import Link from "next/link";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { CosmicAlertsBell } from "@/hooks/useTransitAlerts";
import { ThemeSwitcher } from "@/components/chrome/ThemeSwitcher";
import { DashboardNav } from "@/components/chrome/DashboardNav";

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
      <header className="flex items-center justify-between border-b border-border bg-background/80 px-8 py-4 backdrop-blur-md">
        <Link href="/dashboard" className="font-serif text-2xl font-medium tracking-tight text-primary">
          CoffeeWithAstro
        </Link>
        <div className="flex items-center gap-6">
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
