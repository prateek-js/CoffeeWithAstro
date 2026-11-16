import Link from "next/link";
import { ThemeToggle } from "@/components/chrome/ThemeToggle";
import { CosmicHeroBrew } from "@/components/home/CosmicHeroBrew";
import { GlassCard } from "@/components/ui/GlassCard";
import {
  buildWhatsAppUrl,
  formatInr,
  getContactInfo,
} from "@/lib/contact-config";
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
              href="#philosophy"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-primary"
            >
              The Philosophy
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

        {/* The 3 Pillars Section */}
        <section
          id="philosophy"
          className="relative border-t border-border/40 bg-surface/30 px-6 py-20 sm:px-10 lg:py-24"
        >
          <div className="mx-auto max-w-6xl">
            <div className="text-center max-w-2xl mx-auto mb-16">
              <span className="text-xs uppercase font-bold tracking-widest text-primary">
                The Cosmic Café Concept
              </span>
              <h2 className="font-serif text-3xl sm:text-4xl font-semibold mt-2 text-foreground">
                How Coffee Explains the Cosmos
              </h2>
              <p className="mt-4 text-sm sm:text-base text-foreground/70">
                Just as roasting brings out complex aromatics from raw beans,
                conscious planetary awareness brings clarity to your daily timing
                and life choices.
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

        {/* Personal Consultations & Direct Contact Section */}
        <section
          id="consultations"
          className="relative border-t border-border/50 px-6 py-20 sm:px-10 lg:py-24"
        >
          <div className="mx-auto max-w-6xl">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
                  1-on-1 Vedic Consultations
                </p>
                <h2 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                  Consultation Pricing &amp; Direct Connect
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-foreground/75 sm:text-base">
                  Prefer speaking directly with an astrologer? Choose a
                  consultation tier below and book immediately over WhatsApp,
                  phone, or email.
                </p>
              </div>

              <Link
                href="/contact-us"
                className="inline-flex shrink-0 items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Open Contact Us Page
              </Link>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
              {/* Pricing List */}
              <div className="lg:col-span-7 divide-y divide-border/70 rounded-2xl border border-border bg-surface/75">
                {packages.length === 0 && (
                  <p className="px-5 py-4 text-sm text-foreground/75">
                    No consultation sessions are available right now. Reach out
                    through any of the contact channels and we will get back to
                    you.
                  </p>
                )}
                {packages.map((pkg) => (
                  <Link
                    key={pkg.id}
                    href={`/contact-us?plan=${pkg.id}`}
                    className="flex items-center justify-between gap-4 px-5 py-4 transition-colors first:rounded-t-2xl last:rounded-b-2xl hover:bg-surface-muted/70"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-xs font-semibold text-primary tabular-nums">
                          {pkg.index}
                        </span>
                        <h3 className="font-serif text-base font-semibold text-foreground sm:text-lg">
                          {pkg.title}
                        </h3>
                      </div>
                      <p className="mt-0.5 text-xs text-foreground/65">
                        {pkg.duration} · {pkg.scope}
                      </p>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <span className="font-mono text-lg font-bold text-foreground tabular-nums sm:text-xl">
                        {formatInr(pkg.priceInr)}
                      </span>
                      <span className="text-xs font-semibold text-primary">
                        Book →
                      </span>
                    </div>
                  </Link>
                ))}
              </div>

              {/* Direct Contact Card */}
              <div className="lg:col-span-5 rounded-2xl border border-border bg-surface p-6">
                <h3 className="font-serif text-xl font-semibold text-foreground">
                  Connect Directly
                </h3>
                <p className="mt-1.5 text-sm text-foreground/70">
                  Reach out for slot availability, birth chart prep, or custom
                  family questions.
                </p>

                <dl className="mt-5 flex flex-col divide-y divide-border/70 text-sm">
                  <div className="flex items-center justify-between gap-3 py-3 first:pt-0">
                    <dt className="text-xs font-semibold uppercase tracking-wider text-foreground/55">
                      Email
                    </dt>
                    <dd className="min-w-0">
                      <a
                        href={`mailto:${contactInfo.email}`}
                        className="block truncate font-medium text-foreground hover:text-primary"
                      >
                        {contactInfo.email}
                      </a>
                    </dd>
                  </div>

                  <div className="flex items-center justify-between gap-3 py-3">
                    <dt className="text-xs font-semibold uppercase tracking-wider text-foreground/55">
                      Phone
                    </dt>
                    <dd>
                      <a
                        href={contactInfo.phoneHref}
                        className="font-mono font-medium text-foreground tabular-nums hover:text-primary"
                      >
                        {contactInfo.phoneDisplay}
                      </a>
                    </dd>
                  </div>

                  <div className="flex items-center justify-between gap-3 py-3 last:pb-0">
                    <dt className="text-xs font-semibold uppercase tracking-wider text-foreground/55">
                      WhatsApp
                    </dt>
                    <dd>
                      <span className="font-mono font-medium text-foreground tabular-nums">
                        {contactInfo.whatsappDisplay}
                      </span>
                    </dd>
                  </div>
                </dl>

                <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
                  <a
                    href={defaultWhatsAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex flex-1 items-center justify-center rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                  >
                    WhatsApp Connect
                  </a>
                  <Link
                    href="/contact-us"
                    className="flex flex-1 items-center justify-center rounded-xl border border-border bg-surface-muted/60 px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-surface-muted"
                  >
                    View Full Details
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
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
