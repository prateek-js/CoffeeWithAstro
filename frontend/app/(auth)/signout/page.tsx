import Link from "next/link";
import { signOut, auth } from "@/auth";
import { CoffeeCupArt } from "@/components/ui/CoffeeCupArt";
import { GlassCard } from "@/components/ui/GlassCard";
import { ThemeToggle } from "@/components/chrome/ThemeToggle";

export default async function SignOutPage() {
  const session = await auth();
  const userName = session?.user?.name || session?.user?.email || "Cosmic Traveler";

  return (
    <div className="relative z-10 flex min-h-screen flex-col justify-between p-4 sm:p-8">
      {/* Top Header Navigation */}
      <header className="flex items-center justify-between w-full max-w-4xl mx-auto py-2">
        <Link
          href="/dashboard"
          className="group flex items-center gap-2 text-sm font-semibold text-foreground/80 hover:text-primary transition-colors"
          data-testid="signout-return-link"
        >
          <span className="group-hover:-translate-x-1 transition-transform">←</span>
          <span>Return to Dashboard</span>
        </Link>
        <ThemeToggle />
      </header>

      {/* Main Sign-Out Confirmation Card */}
      <main className="my-auto w-full max-w-lg mx-auto py-8">
        <GlassCard glow className="relative overflow-hidden p-8 sm:p-12 text-center border-primary/30 shadow-[0_0_50px_rgba(245,158,11,0.12)]">
          {/* Subtle background glow */}
          <div className="absolute -top-16 -right-16 w-36 h-36 rounded-full bg-accent/20 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-16 -left-16 w-36 h-36 rounded-full bg-primary/20 blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col items-center gap-6">
            {/* Animated Coffee Cup Art */}
            <CoffeeCupArt size="sm" className="mb-[-8px]" />

            <div className="flex flex-col gap-2">
              <span className="inline-flex self-center items-center gap-1.5 rounded-full bg-primary/10 border border-primary/30 px-3.5 py-0.5 text-[11px] font-semibold text-primary uppercase tracking-widest">
                ✦ Cosmic Departure ✦
              </span>
              <h1 className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
                Taking a Pause from the Stars?
              </h1>
              <p className="text-xs sm:text-sm text-foreground/75 leading-relaxed max-w-sm mx-auto">
                Farewell, <strong className="text-foreground">{userName}</strong>. Your birth charts, saved Kundlis, and transit insights will remain safely aligned in your sanctuary.
              </p>
            </div>

            {/* Action Buttons: Return to Dashboard (Primary) and Confirm Sign Out (Secondary) */}
            <div className="flex flex-col sm:flex-row gap-3 w-full pt-2">
              {/* Primary action: Stay in dashboard */}
              <Link
                href="/dashboard"
                className="flex-1 inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl bg-gradient-to-r from-primary to-accent text-primary-foreground font-semibold text-sm shadow-lg shadow-primary/25 hover:opacity-95 hover:scale-[1.02] active:scale-[0.98] transition-all"
                data-testid="stay-in-dashboard-btn"
              >
                <span>☕ Stay in the Café</span>
              </Link>

              {/* Secondary action: Sign out */}
              <form
                action={async () => {
                  "use server";
                  await signOut({ redirectTo: "/signin" });
                }}
                className="flex-1"
              >
                <button
                  type="submit"
                  data-testid="confirm-signout-btn"
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl bg-surface/60 border border-danger/30 text-danger hover:bg-danger/10 hover:border-danger/50 font-medium text-sm transition-all hover:scale-[1.02] active:scale-[0.98]"
                >
                  <span>Confirm Sign Out</span>
                </button>
              </form>
            </div>

            {/* Reassurance pill */}
            <div className="pt-3 border-t border-border/40 w-full text-center">
              <p className="text-[11px] text-foreground/50 leading-relaxed">
                ✦ Your active subscriptions, token balances, and 3D chart purchases remain tied to your account across all devices.
              </p>
            </div>
          </div>
        </GlassCard>
      </main>

      {/* Footer */}
      <footer className="w-full max-w-4xl mx-auto py-3 text-center text-xs text-foreground/40 border-t border-border/20">
        CoffeeWithAstro · When you&apos;re ready for your next morning brew, the stars will be waiting.
      </footer>
    </div>
  );
}
