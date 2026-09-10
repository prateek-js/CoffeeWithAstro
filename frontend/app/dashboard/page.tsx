import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { GlassCard } from "@/components/ui/GlassCard";

export default async function DashboardPage() {
  const session = await auth();

  if (!session) {
    redirect("/signin");
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-serif text-3xl font-medium tracking-tight">Your Daily Brew</h1>
          <p className="mt-1 text-foreground/70">
            Welcome back, {session.user?.name ?? session.user?.email?.split("@")[0] ?? "there"}.
          </p>
        </div>
      </div>

      <GlassCard className="flex flex-col gap-4">
        <h2 className="font-serif text-xl font-medium">Today's Cosmic Transits</h2>
        <p className="text-sm text-foreground/80 leading-relaxed">
          The stars are aligning favorably today. Enjoy your coffee while reflecting on your daily insights.
        </p>
        <div className="mt-4 flex gap-4">
          <a
            href="/dashboard/kundlis"
            className="rounded-xl bg-surface px-4 py-2 text-sm font-medium shadow-sm ring-1 ring-border transition-colors hover:bg-surface-muted"
          >
            Explore Birth Chart
          </a>
          {session.user?.role === "ADMIN" && (
            <a href="/admin" className="rounded-xl bg-danger/10 px-4 py-2 text-sm font-medium text-danger shadow-sm ring-1 ring-danger/20 transition-colors hover:bg-danger/20">
              Admin Control Panel
            </a>
          )}
        </div>
      </GlassCard>
    </div>
  );
}
