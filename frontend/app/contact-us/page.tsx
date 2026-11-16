import type { Metadata } from "next";
import Link from "next/link";
import { ThemeToggle } from "@/components/chrome/ThemeToggle";
import { ContactConsultations } from "@/components/contact/ContactConsultations";
import { getContactInfo } from "@/lib/contact-config";
import { loadConsultationPackages } from "@/lib/consultation-packages-server";
import { loadFeatureModes } from "@/lib/feature-flags-server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Contact & Consultations | CoffeeWithAstro",
  description:
    "Book personal Vedic astrology consultations via Phone, WhatsApp, or Email. Transparent INR consultation pricing for individuals, couples, and families.",
};

export default async function ContactUsPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string }>;
}) {
  const resolvedSearchParams = await searchParams;
  const contactInfo = getContactInfo();
  const featureModes = await loadFeatureModes();
  const packages = await loadConsultationPackages();
  const showPricing = featureModes.pricing_page !== "HIDDEN";

  return (
    <div className="relative z-10 flex min-h-screen flex-col">
      {/* Top Navigation */}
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

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-foreground/80">
            <Link
              href="/#daily-brew"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-primary"
            >
              Daily Brew
            </Link>
            <Link
              href="/#philosophy"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-primary"
            >
              The Philosophy
            </Link>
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
              aria-current="page"
              className="whitespace-nowrap shrink-0 font-semibold text-primary"
            >
              Contact Us
            </Link>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <ThemeToggle />
            <Link
              href="/signin"
              className="whitespace-nowrap shrink-0 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
            >
              Sign In
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-6 py-12 sm:px-10 lg:py-16">
        <div className="mx-auto flex max-w-6xl flex-col gap-12">
          <header className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
              Personal Consultations &amp; Direct Connect
            </p>
            <h1 className="mt-2 font-serif text-4xl font-semibold tracking-tight text-foreground leading-[1.12] sm:text-5xl">
              Speak Directly Over Your Chart
            </h1>
            <p className="mt-4 text-base leading-relaxed text-foreground/75 sm:text-lg">
              Select a consultation tier below and connect directly via WhatsApp,
              phone call, or email with your birth date, time, and city.
            </p>
          </header>

          <ContactConsultations
            initialPackageId={resolvedSearchParams?.plan}
            contactInfo={contactInfo}
            packages={packages}
          />
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-border/60 bg-surface/40 px-6 py-8 backdrop-blur-md sm:px-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 text-xs text-foreground/65 sm:flex-row">
          <p>© {new Date().getFullYear()} CoffeeWithAstro. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <Link href="/" className="hover:text-foreground">
              Home
            </Link>
            {showPricing && (
              <Link href="/pricing" className="hover:text-foreground">
                Platform Pricing
              </Link>
            )}
            <Link href="/contact-us" className="hover:text-foreground">
              Contact Us
            </Link>
            <Link href="/signin" className="hover:text-foreground">
              Sign In
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
