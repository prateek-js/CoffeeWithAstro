import Link from "next/link";

import { auth } from "@/auth";
import { BrandMark } from "@/components/chrome/BrandMark";
import {
  ArrowDownRightIcon,
  ClockIcon,
  CompassIcon,
  SparkleIcon,
} from "@/components/chrome/HomeIcons";
import { ThemeToggle } from "@/components/chrome/ThemeToggle";
import { CosmicHeroBrew } from "@/components/home/CosmicHeroBrew";
import { GetStartedBand } from "@/components/home/GetStartedBand";
import { HomeAuthButton, QuickGoogleSignInButton } from "@/components/home/HomeAuthButton";
import { LiveSky } from "@/components/home/LiveSky";
import {
  buildWhatsAppUrl,
  getContactInfo,
} from "@/lib/contact-config";
import { loadConsultationPackages } from "@/lib/consultation-packages-server";
import { loadFeatureModes } from "@/lib/feature-flags-server";

export const dynamic = "force-dynamic";

function isNextControlFlowError(error: unknown): boolean {
  if (!(error instanceof Error) || !("digest" in error)) return false;
  const digest = (error as { digest?: unknown }).digest;
  return (
    typeof digest === "string" &&
    (digest.startsWith("NEXT_") || digest === "DYNAMIC_SERVER_USAGE")
  );
}

async function resolveHomeSession(): Promise<{ isSignedIn: boolean; userName: string | null }> {
  try {
    const session = await auth();
    if (!session?.user) return { isSignedIn: false, userName: null };
    return {
      isSignedIn: true,
      userName: session.user.name ?? null,
    };
  } catch (error) {
    if (isNextControlFlowError(error)) throw error;
    return { isSignedIn: false, userName: null };
  }
}

export default async function Home() {
  const contactInfo = getContactInfo();
  const [packages, featureModes, sessionState] = await Promise.all([
    loadConsultationPackages(),
    loadFeatureModes(),
    resolveHomeSession(),
  ]);
  const showPricing = featureModes.pricing_page !== "HIDDEN";
  const defaultWhatsAppUrl = packages[0]
    ? buildWhatsAppUrl(packages[0])
    : `https://wa.me/${contactInfo.whatsappDigits}`;

  const anchorLinks = [
    { href: "#daily-brew", label: "Daily Brew" },
    { href: "#live-sky", label: "Live Sky" },
    { href: "#philosophy", label: "Philosophy" },
    { href: "#get-started", label: "Get started" },
  ] as const;

  const pillars = [
    {
      index: "01",
      icon: CompassIcon,
      title: "Sidereal Lahiri Precision",
      body: "Built on Swiss Ephemeris planetary longitudes, divisional D1 & D9 charts, and Nakshatra padas — never recycled sun-sign fluff.",
    },
    {
      index: "02",
      icon: ClockIcon,
      title: "Actionable Daily Timing",
      body: "Planetary Horas and Vimshottari Dasha periods translate complex charts into clear windows for focused work, conversations, and rest.",
    },
    {
      index: "03",
      icon: SparkleIcon,
      title: "A Calm Five-Minute Ritual",
      body: "Pair your morning pour-over with one grounded insight instead of doomscrolling predictions. Clear signal, zero fear-mongering.",
    },
  ] as const;

  return (
    <div className="relative z-10 min-h-screen overflow-x-clip text-foreground selection:bg-primary/30 selection:text-foreground">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/75 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:gap-4 sm:px-6">
          <Link
            href="/"
            aria-label="CoffeeWithAstro"
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center gap-2.5 text-lg font-bold tracking-tight transition-opacity hover:opacity-90"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary">
              <BrandMark className="h-5 w-5" />
            </span>
            <span className="hidden whitespace-nowrap font-serif text-lg font-semibold tracking-tight lg:inline">
              CoffeeWithAstro
            </span>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden min-w-0 items-center gap-1 md:flex lg:gap-2"
          >
            {anchorLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="inline-flex min-h-11 min-w-11 items-center justify-center whitespace-nowrap rounded-lg px-2.5 text-sm font-medium text-foreground/75 transition-colors hover:bg-surface-muted/60 hover:text-foreground"
              >
                {item.label}
              </a>
            ))}
            {showPricing && (
              <Link
                href="/pricing"
                className="inline-flex min-h-11 min-w-11 items-center justify-center whitespace-nowrap rounded-lg px-2.5 text-sm font-medium text-foreground/75 transition-colors hover:bg-surface-muted/60 hover:text-foreground"
              >
                Pricing
              </Link>
            )}
            <Link
              href="/contact-us"
              className="inline-flex min-h-11 min-w-11 items-center justify-center whitespace-nowrap rounded-lg px-2.5 text-sm font-medium text-foreground/75 transition-colors hover:bg-surface-muted/60 hover:text-foreground"
            >
              Contact Us
            </Link>
          </nav>

          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            <ThemeToggle />
            <Link
              href="/contact-us"
              className="inline-flex min-h-11 min-w-11 items-center justify-center whitespace-nowrap rounded-lg border border-border px-3 text-sm font-medium text-foreground/80 transition-colors hover:bg-surface-muted md:hidden"
            >
              Contact Us
            </Link>
            <HomeAuthButton
              isSignedIn={sessionState.isSignedIn}
              userName={sessionState.userName}
            />
          </div>
        </div>

        <nav
          aria-label="Section shortcuts"
          className="flex items-center gap-1 overflow-x-auto border-t border-border/50 px-3 py-1 md:hidden"
        >
          {anchorLinks.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center whitespace-nowrap rounded-lg px-3 text-xs font-medium text-foreground/75 transition-colors hover:bg-surface-muted/60 hover:text-foreground"
            >
              {item.label}
            </a>
          ))}
          {showPricing && (
            <Link
              href="/pricing"
              className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center whitespace-nowrap rounded-lg px-3 text-xs font-medium text-foreground/75 transition-colors hover:bg-surface-muted/60 hover:text-foreground"
            >
              Pricing
            </Link>
          )}
        </nav>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-4 pb-24 pt-12 sm:px-6 sm:pt-16">
        <section className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">
            Vedic Jyotish · Morning Coffee Ritual
          </p>
          <h1 className="mt-4 text-balance font-serif text-4xl font-semibold leading-[1.1] tracking-tight text-foreground sm:text-5xl md:text-6xl">
            Brew clarity before your day begins.
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-foreground/70 sm:text-lg">
            Real Lahiri Vedic charts, live planetary transits, and one-on-one consultations —
            distilled into a calm five-minute ritual with your morning cup.
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <QuickGoogleSignInButton
              isSignedIn={sessionState.isSignedIn}
              label="Continue with Google — Free Chart"
              signedInLabel="Open My Dashboard"
            />
            <a
              href="#live-sky"
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-border bg-surface/75 px-5 py-3 text-sm font-medium text-foreground/85 transition-colors hover:bg-surface-muted hover:text-foreground"
            >
              <span>Explore Live Sky</span>
              <ArrowDownRightIcon className="h-4 w-4 text-primary" />
            </a>
          </div>
          {!sessionState.isSignedIn && (
            <p className="mt-3 text-xs text-foreground/55">
              One tap with Google — no separate signup form or password required.
            </p>
          )}
        </section>

        <div id="daily-brew" className="mt-12 scroll-mt-40 sm:mt-14 md:scroll-mt-24">
          <CosmicHeroBrew isSignedIn={sessionState.isSignedIn} />
        </div>

        <section id="live-sky" className="mt-20 scroll-mt-40 sm:mt-24 md:scroll-mt-24">
          <LiveSky />
        </section>

        <section id="philosophy" className="mt-20 scroll-mt-40 sm:mt-24 md:scroll-mt-24">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
              The Craft Behind the Cup
            </p>
            <h2 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              Grounded Jyotish, stripped of mysticism and noise
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-foreground/70">
              Ancient astronomical calculations paired with plain-English guidance you can actually
              use during your workday.
            </p>
          </div>

          <div className="mt-10 grid gap-8 border-t border-border/70 pt-8 md:grid-cols-3">
            {pillars.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <article key={pillar.index} className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-primary">
                      {pillar.index}
                    </span>
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-border/80 bg-surface/80 text-primary">
                      <Icon className="h-4 w-4" />
                    </span>
                  </div>
                  <h3 className="font-serif text-xl font-semibold tracking-tight text-foreground">
                    {pillar.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-foreground/70">{pillar.body}</p>
                </article>
              );
            })}
          </div>
        </section>

        <div className="[&>#get-started]:scroll-mt-40 md:[&>#get-started]:scroll-mt-24">
          <GetStartedBand
            packages={packages}
            contactInfo={contactInfo}
            showPlans={showPricing}
            defaultWhatsAppUrl={defaultWhatsAppUrl}
          />
        </div>
      </main>

      <footer className="relative z-10 border-t border-border/60 bg-surface/65 py-10 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-sm text-foreground/60 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2.5">
            <BrandMark className="h-5 w-5 text-primary" />
            <span className="font-serif font-semibold text-foreground">CoffeeWithAstro</span>
            <span className="text-foreground/30">·</span>
            <span className="text-xs">Brewed with Vedic precision</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-5 text-xs font-medium">
            {showPricing && (
              <Link href="/pricing" className="transition-colors hover:text-foreground">
                Pricing
              </Link>
            )}
            <Link href="/contact-us" className="transition-colors hover:text-foreground">
              Contact Us
            </Link>
            <Link
              href={sessionState.isSignedIn ? "/dashboard" : "/signin"}
              className="transition-colors hover:text-foreground"
            >
              {sessionState.isSignedIn ? "Dashboard" : "Sign In"}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
