import Link from "next/link";
import { GlassCard } from "@/components/ui/GlassCard";

export default function Home() {
  return (
    <div className="relative z-10 flex min-h-screen flex-col items-center justify-center p-8">
      <main className="flex max-w-2xl flex-col items-center gap-8 text-center">
        {/* Brand Header */}
        <h1 className="font-serif text-5xl font-medium leading-tight tracking-tight sm:text-7xl">
          Coffee With Astro
        </h1>
        <p className="max-w-xl text-lg text-foreground/80 sm:text-xl">
          Unlock the mysteries of your birth chart and daily transits over a warm cup of coffee. Your cosmic journey begins here.
        </p>

        {/* Hero Actions */}
        <GlassCard className="mt-8 flex w-full max-w-md flex-col gap-6 sm:p-8">
          <div className="flex flex-col gap-2">
            <h2 className="font-serif text-2xl font-medium">Ready to explore?</h2>
            <p className="text-sm text-foreground/70">
              Sign in to generate your Kundli and read your Daily Brew.
            </p>
          </div>
          
          <Link
            href="/signin"
            className="flex items-center justify-center rounded-xl bg-primary px-6 py-4 font-semibold text-primary-foreground shadow-lg transition-all hover:-translate-y-0.5 hover:bg-primary/90 hover:shadow-primary/25"
          >
            Get Started
          </Link>
          
          <div className="flex items-center justify-center gap-2 text-sm text-foreground/60">
            <span>Powered by celestial data & AI.</span>
          </div>
        </GlassCard>
      </main>
    </div>
  );
}
