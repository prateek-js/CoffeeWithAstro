import Link from "next/link";
import { PricingCards } from "@/components/subscription/PricingCards";
import { ThemeToggle } from "@/components/chrome/ThemeToggle";
import { loadFeatureModes } from "@/lib/feature-flags-server";

export const dynamic = "force-dynamic";

/**
 * Public pricing page — not behind `middleware.ts`'s `/dashboard` or `/admin`
 * auth guard, so it's reachable without signing in first.
 */
export default async function PricingPage() {
  const featureModes = await loadFeatureModes();
  const mode = featureModes.pricing_page;

  if (mode === "HIDDEN" || mode === "DISABLED") {
    return (
      <div className="relative z-10 flex min-h-screen flex-col">
        <header className="sticky top-0 z-50 border-b border-border/60 bg-background/85 px-6 py-4 backdrop-blur-xl sm:px-10">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
            <Link href="/" className="flex items-center gap-2.5 shrink-0">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-accent text-lg shadow-md shadow-primary/20">
                ☕
              </span>
              <span className="font-serif text-xl font-bold tracking-tight text-foreground whitespace-nowrap">
                CoffeeWithAstro
              </span>
            </Link>
            <div className="flex items-center gap-3 shrink-0">
              <ThemeToggle />
              <Link
                href="/contact-us"
                className="rounded-xl border border-border bg-surface px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-surface-muted"
              >
                Contact Us
              </Link>
              <Link
                href="/"
                className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Home
              </Link>
            </div>
          </div>
        </header>

        <main className="flex flex-1 items-center justify-center px-6 py-16">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-surface p-8 text-center">
            <h1 className="font-serif text-2xl font-semibold text-foreground">
              {mode === "DISABLED"
                ? "Pricing is temporarily unavailable"
                : "This page isn't available right now"}
            </h1>
            <p className="mt-2 text-sm text-foreground/70">
              {mode === "DISABLED"
                ? "Platform plans have been switched off for now. Please check back soon or reach out for personal consultations."
                : "Platform subscription pricing is currently hidden. You can still explore personal 1-on-1 consultations on our Contact Us page."}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/contact-us"
                className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Go to Contact Us
              </Link>
              <Link
                href="/"
                className="rounded-xl border border-border px-5 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-surface-muted"
              >
                Back Home
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="relative z-10 flex min-h-screen flex-col">
      {/* Top Navigation */}
      <header className="sticky top-0 z-50 border-b border-border/60 bg-background/80 px-6 py-4 backdrop-blur-xl sm:px-10">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-accent text-lg shadow-md shadow-primary/20">
              ☕
            </span>
            <div className="flex flex-col">
              <span className="font-serif text-xl font-bold tracking-tight text-foreground">
                CoffeeWithAstro
              </span>
              <span className="text-[10px] uppercase tracking-widest text-foreground/60">
                Cosmic Café & Vedic Wisdom
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-4">
            <ThemeToggle />
            <Link
              href="/signin"
              className="rounded-xl border border-border bg-surface px-4 py-2 text-sm font-semibold text-foreground transition-all hover:bg-surface-muted"
            >
              Sign In
            </Link>
            <Link
              href="/dashboard"
              className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white shadow-md shadow-primary/20 transition-all hover:bg-primary/90"
            >
              Go to Dashboard
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-4 py-12 sm:px-8 lg:px-12">
        <div className="mx-auto max-w-6xl flex flex-col gap-16">
          {/* Hero Header */}
          <div className="flex flex-col items-center text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-accent/40 bg-surface/80 px-4 py-1.5 text-xs font-semibold text-foreground shadow-sm backdrop-blur-md mb-4">
              <span className="text-accent animate-pulse">✨</span>
              <span>Transparent Vedic Pricing & Token Economy</span>
              <span className="text-primary">◈</span>
            </div>

            <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-foreground leading-[1.2]">
              Choose Your{" "}
              <span className="bg-gradient-to-r from-primary via-accent to-primary bg-clip-text text-transparent">
                Cosmic Journey
              </span>
            </h1>

            <p className="mt-4 max-w-2xl text-base sm:text-lg text-foreground/75 leading-relaxed">
              Unlock unlimited birth charts for your loved ones, explore
              celestial geometry in 3D, and receive personalized Astro Credits
              for real-time consultations with our Barista AI.
            </p>
          </div>

          {/* Pricing Cards Component */}
          <PricingCards showFreeTier={true} showCreditPacks={true} />

          {/* Feature Comparison Matrix */}
          <section className="flex flex-col gap-6 rounded-3xl border border-border bg-surface/50 p-6 sm:p-10 backdrop-blur-md">
            <div className="text-center">
              <h2 className="font-serif text-2xl sm:text-3xl font-bold text-foreground">
                Plan Comparison
              </h2>
              <p className="mt-2 text-sm text-foreground/70">
                A side-by-side view of what is included in Free vs. Premium.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="py-3.5 pr-4 font-semibold text-foreground">
                      Feature
                    </th>
                    <th className="px-4 py-3.5 font-semibold text-foreground/80">
                      Free Seeker
                    </th>
                    <th className="px-4 py-3.5 font-semibold text-primary">
                      Premium All-Access
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60 text-foreground/80">
                  <tr>
                    <td className="py-3.5 pr-4 font-medium text-foreground">
                      Saved Birth Charts (Kundlis)
                    </td>
                    <td className="px-4 py-3.5">Up to 5 Charts</td>
                    <td className="px-4 py-3.5 font-semibold text-primary">
                      Unlimited Charts
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3.5 pr-4 font-medium text-foreground">
                      Monthly Astro Credits
                    </td>
                    <td className="px-4 py-3.5">10 Starter Questions</td>
                    <td className="px-4 py-3.5 font-semibold text-primary">
                      100 to 1,500 Credits Included
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3.5 pr-4 font-medium text-foreground">
                      3D Celestial Astrolabe Viewer
                    </td>
                    <td className="px-4 py-3.5 text-foreground/50">
                      Preview only (Locked)
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-primary">
                      Full Interactive Orbit View
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3.5 pr-4 font-medium text-foreground">
                      High-Resolution PDF Dossier
                    </td>
                    <td className="px-4 py-3.5 text-foreground/50">
                      Unavailable
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-primary">
                      Instant Download
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3.5 pr-4 font-medium text-foreground">
                      Barista AI Consultations
                    </td>
                    <td className="px-4 py-3.5">Basic Mode</td>
                    <td className="px-4 py-3.5 font-semibold text-primary">
                      Thinking & Deep Vedic Analysis
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3.5 pr-4 font-medium text-foreground">
                      Cosmic Transit Alerts
                    </td>
                    <td className="px-4 py-3.5 text-foreground/50">Standard</td>
                    <td className="px-4 py-3.5 font-semibold text-primary">
                      Real-time Planetary Notifier
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* FAQ Accordion */}
          <section className="flex flex-col gap-6">
            <div className="text-center">
              <h2 className="font-serif text-2xl sm:text-3xl font-bold text-foreground">
                Frequently Asked Questions
              </h2>
              <p className="mt-2 text-sm text-foreground/70">
                Everything you need to know about our subscriptions, credits,
                and chart limits.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-border bg-surface/50 p-6 backdrop-blur-md">
                <h3 className="font-serif text-lg font-semibold text-foreground">
                  What are Astro Credits and how are they used?
                </h3>
                <p className="mt-2 text-sm text-foreground/70 leading-relaxed">
                  Astro Credits power our AI features. Every conversation with
                  Barista AI, personalized transit forecast, or generated chart
                  dossier uses credits. Free accounts start with 10 complimentary
                  questions, while Premium plans come with a recurring allowance
                  of credits.
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-surface/50 p-6 backdrop-blur-md">
                <h3 className="font-serif text-lg font-semibold text-foreground">
                  What happens when I reach the 5 birth charts limit?
                </h3>
                <p className="mt-2 text-sm text-foreground/70 leading-relaxed">
                  Free accounts can save up to 5 birth charts. Once you hit this
                  limit, you can either upgrade to Premium for unlimited chart
                  storage or delete older charts in your dashboard to make room
                  for new ones.
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-surface/50 p-6 backdrop-blur-md">
                <h3 className="font-serif text-lg font-semibold text-foreground">
                  Can I purchase extra credits without subscribing?
                </h3>
                <p className="mt-2 text-sm text-foreground/70 leading-relaxed">
                  Yes! You can purchase standalone Astro Credit Packs at any
                  time from our Extra Credits tab. Purchased credits never expire
                  and can be used alongside any plan.
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-surface/50 p-6 backdrop-blur-md">
                <h3 className="font-serif text-lg font-semibold text-foreground">
                  Can I cancel or renew my subscription anytime?
                </h3>
                <p className="mt-2 text-sm text-foreground/70 leading-relaxed">
                  Subscriptions automatically grant access for the full duration
                  purchased (30, 90, or 365 days). You can renew or switch
                  between monthly, quarterly, and yearly plans at your
                  convenience.
                </p>
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-border bg-surface/40 px-6 py-8 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-center justify-between gap-4 text-xs text-foreground/60">
          <p>© {new Date().getFullYear()} CoffeeWithAstro. All cosmic rights reserved.</p>
          <div className="flex items-center gap-6">
            <Link href="/" className="hover:text-foreground">
              Home
            </Link>
            <Link href="/pricing" className="hover:text-foreground">
              Pricing
            </Link>
            <Link href="/contact-us" className="hover:text-foreground">
              Contact Us
            </Link>
            <Link href="/dashboard" className="hover:text-foreground">
              Dashboard
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
