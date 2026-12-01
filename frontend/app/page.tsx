import Link from "next/link";
import { ThemeToggle } from "@/components/chrome/ThemeToggle";
import { CosmicHeroBrew } from "@/components/home/CosmicHeroBrew";
import { GetStartedBand } from "@/components/home/GetStartedBand";
import { LiveSky } from "@/components/home/LiveSky";
import { GlassCard } from "@/components/ui/GlassCard";
import { buildWhatsAppUrl, getContactInfo } from "@/lib/contact-config";
import { loadConsultationPackages } from "@/lib/consultation-packages-server";
import { loadFeatureModes } from "@/lib/feature-flags-server";

export const dynamic = "force-dynamic";

export default async function Home() {
  const contactInfo = getContactInfo();
  const featureModes = await loadFeatureModes();
  const showPricing = featureModes.pricing_page !== "HIDDEN";
  const packages = await loadConsultationPackages();
  const defaultWhatsAppUrl = packages[0]
    ? buildWhatsAppUrl(packages[0], undefined, contactInfo)
    : `https://wa.me/${contactInfo.whatsappDigits}`;

  return (
    <div className="relative z-10 flex min-h-screen flex-col">
      {/* Top Navigation Bar */}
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

          {/* Desktop Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-foreground/80">
            <a
              href="#daily-brew"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-primary"
            >
              Daily Brew
            </a>
            <a
              href="#live-sky"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-primary"
            >
              Live Sky
            </a>
            <a
              href="#philosophy"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-primary"
            >
              Philosophy
            </a>
            <a
              href="#get-started"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-primary"
            >
              Get started
            </a>
            {showPricing && (
              <Link
                href="/pricing"
                className="whitespace-nowrap shrink-0 transition-colors hover:text-primary"
              >
                Pricing
              </Link>
            )}
            <Link
              href="/contact-us"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-primary"
            >
              Contact Us
            </Link>
          </nav>

          {/* Controls: Theme Switcher & Auth */}
          <div className="flex items-center gap-3 shrink-0">
            <Link
              href="/contact-us"
              className="md:hidden whitespace-nowrap shrink-0 rounded-xl border border-border px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-surface-muted"
            >
              Contact Us
            </Link>
            <ThemeToggle />
            <Link
              href="/signin"
              className="whitespace-nowrap shrink-0 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-md shadow-primary/20 transition-all hover:-translate-y-0.5 hover:bg-primary/90"
            >
              Sign In
            </Link>
          </div>
        </div>

        {/* Mobile anchor nav (desktop links are hidden below md) */}
        <nav className="md:hidden mt-3 flex items-center gap-5 overflow-x-auto border-t border-border/40 pt-3 text-xs font-medium text-foreground/80">
          <a
            href="#daily-brew"
            className="whitespace-nowrap shrink-0 transition-colors hover:text-primary"
          >
            Daily Brew
          </a>
          <a
            href="#live-sky"
            className="whitespace-nowrap shrink-0 transition-colors hover:text-primary"
          >
            Live Sky
          </a>
          <a
            href="#philosophy"
            className="whitespace-nowrap shrink-0 transition-colors hover:text-primary"
          >
            Philosophy
          </a>
          <a
            href="#get-started"
            className="whitespace-nowrap shrink-0 transition-colors hover:text-primary"
          >
            Get started
          </a>
          {showPricing && (
            <Link
              href="/pricing"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-primary"
            >
              Pricing
            </Link>
          )}
          <Link
            href="/contact-us"
            className="whitespace-nowrap shrink-0 transition-colors hover:text-primary"
          >
            Contact Us
          </Link>
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative px-6 pt-16 pb-20 sm:px-10 lg:pt-24 lg:pb-28 overflow-hidden">
          <div className="mx-auto max-w-5xl text-center">
            {/* Celestial Eyebrow */}
            <p className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
              Where Ancient Planets Meet Your Morning Roast
            </p>

            {/* Main Headline */}
            <h1 className="font-serif text-4xl sm:text-6xl lg:text-7xl font-semibold tracking-tight text-foreground leading-[1.15]">
              Astrology as Simple as a{" "}
              <span className="bg-gradient-to-r from-primary via-accent to-primary bg-clip-text text-transparent">
                Morning Sip of Coffee.
              </span>
            </h1>

            {/* Subheading */}
            <p className="mx-auto mt-6 max-w-2xl text-base sm:text-lg lg:text-xl text-foreground/75 leading-relaxed">
              No dense astrological jargon or intimidating charts. We translate
              your Vedic birth chart, planetary transits, and daily timing into
              a warm, delicious morning ritual.
            </p>

            {/* Live Interactive Hero Brew Experience */}
            <div id="daily-brew" className="mt-12">
              <CosmicHeroBrew />
            </div>
          </div>
        </section>

        {/* Live Sky Section */}
        <section
          id="live-sky"
          className="relative border-t border-border/40 bg-surface/30 px-6 py-16 sm:px-10 lg:py-20"
        >
          <div className="mx-auto max-w-6xl">
            <div className="text-center max-w-2xl mx-auto mb-10">
              <span className="text-xs uppercase font-bold tracking-widest text-primary">
                Right Now, Overhead
              </span>
              <h2 className="font-serif text-3xl sm:text-4xl font-semibold mt-2 text-foreground">
                The Sky as It Stands This Minute
              </h2>
              <p className="mt-4 text-sm sm:text-base text-foreground/70">
                The real positions of the nine grahas, computed in your
                browser, verified against Swiss Ephemeris. Scrub forward a
                month or a year to see the wheel turn.
              </p>
            </div>
            <LiveSky />
          </div>
        </section>

        {/* The 3 Pillars Section */}
        <section
          id="philosophy"
          className="relative border-t border-border/40 bg-surface/30 px-6 py-14 sm:px-10 lg:py-16"
        >
          <div className="mx-auto max-w-6xl">
            <div className="text-center max-w-2xl mx-auto mb-12">
              <span className="text-xs uppercase font-bold tracking-widest text-primary">
                The Cosmic Café Concept
              </span>
              <h2 className="font-serif text-3xl sm:text-4xl font-semibold mt-2 text-foreground">
                How Coffee Explains the Cosmos
              </h2>
              <p className="mt-4 text-sm sm:text-base text-foreground/70">
                Roasting draws out a bean&apos;s character; planetary awareness
                draws out yours. Timing is the difference.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {/* Card 1 */}
              <GlassCard interactive glow className="flex flex-col gap-4 p-8">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/15 text-2xl text-primary ring-1 ring-primary/30">
                  🪐
                </div>
                <h3 className="font-serif text-xl font-semibold text-foreground">
                  The Planetary Roast
                </h3>
                <p className="text-sm text-foreground/75 leading-relaxed">
                  Your Sun, Moon, and Rising signs map directly to artisanal
                  roast archetypes. Whether you are a fiery Dark Espresso or an
                  intuitive Oat Milk Flat White, know your elemental frequency.
                </p>
              </GlassCard>

              {/* Card 2 */}
              <GlassCard interactive glow className="flex flex-col gap-4 p-8">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/15 text-2xl text-accent ring-1 ring-accent/30">
                  ⏳
                </div>
                <h3 className="font-serif text-xl font-semibold text-foreground">
                  Planetary Horas &amp; Timing
                </h3>
                <p className="text-sm text-foreground/75 leading-relaxed">
                  Every hour of the day is governed by a specific Graha (Sun,
                  Jupiter, Mercury, Venus...). Timing your coffee and
                  highest-stakes work with the right hour turns effort into
                  serendipity.
                </p>
              </GlassCard>

              {/* Card 3 */}
              <GlassCard interactive glow className="flex flex-col gap-4 p-8">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/15 text-2xl text-primary ring-1 ring-primary/30">
                  🔮
                </div>
                <h3 className="font-serif text-xl font-semibold text-foreground">
                  AI Tasseography (Coffee Reader)
                </h3>
                <p className="text-sm text-foreground/75 leading-relaxed">
                  Savor your brew to the last drop, then upload a photograph of
                  your cup&apos;s residual grounds. Our multimodal AI deciphers
                  celestial symbols, animals, and omens left in the crema.
                </p>
              </GlassCard>
            </div>
          </div>
        </section>

        {/* Get Started: plans and 1-on-1 consults in one tabbed band */}
        <GetStartedBand
          packages={packages}
          contactInfo={contactInfo}
          showPlans={showPricing}
          defaultWhatsAppUrl={defaultWhatsAppUrl}
        />
      </main>

      {/* Footer */}
      <footer className="border-t border-border/60 bg-surface/50 px-6 py-12 backdrop-blur-md sm:px-10">
        <div className="mx-auto max-w-7xl flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/20 text-sm text-primary">
              ☕
            </span>
            <div>
              <p className="font-serif text-base font-semibold text-foreground">
                CoffeeWithAstro
              </p>
              <p className="text-xs text-foreground/60">
                Astrology brewed with care for everyday life.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-5 text-xs text-foreground/75">
            {showPricing && (
              <Link href="/pricing" className="hover:text-primary">
                Pricing
              </Link>
            )}
            <Link href="/contact-us" className="hover:text-primary">
              Contact Us
            </Link>
            <a
              href={`mailto:${contactInfo.email}`}
              className="hover:text-primary"
            >
              {contactInfo.email}
            </a>
            <span aria-hidden="true">·</span>
            <span>Swiss Ephemeris Precision</span>
            <span aria-hidden="true">·</span>
            <span>© {new Date().getFullYear()} CoffeeWithAstro</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
