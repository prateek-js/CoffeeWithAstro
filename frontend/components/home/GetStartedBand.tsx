"use client";

import Link from "next/link";
import { useState, type JSX } from "react";

import { Tabs } from "@/components/ui/Tabs";
import {
  formatInr,
  type ConsultationPackage,
  type ContactInfo,
} from "@/lib/contact-config";

type BandTab = "plans" | "consults";

export interface GetStartedBandProps {
  packages: ConsultationPackage[];
  contactInfo: ContactInfo;
  /** When false (pricing_page HIDDEN) neither the tab bar nor the Plans pane renders. */
  showPlans: boolean;
  defaultWhatsAppUrl: string;
}

/**
 * The landing page's "Get started" band: the former Consultations section
 * folded into a tabbed block. The consults pane reuses the exact row markup
 * the home page shipped (same links, prices, test-visible text), so the
 * flag-off path renders today's layout unchanged and the first paint always
 * opens on Consults.
 */
export function GetStartedBand({
  packages,
  contactInfo,
  showPlans,
  defaultWhatsAppUrl,
}: GetStartedBandProps): JSX.Element {
  const [tab, setTab] = useState<BandTab>("consults");

  return (
    <section
      id="get-started"
      className="relative border-t border-border/50 px-6 py-20 sm:px-10 lg:py-24"
    >
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
              Get Started
            </p>
            <h2 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              Start Your First Reading
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-foreground/75 sm:text-base">
              {/* The plans wording only when plans exist: with pricing_page
                  HIDDEN there are no plans to reach, so the intro must not
                  advertise them. The tail is shared by both wordings. */}
              {showPlans
                ? "Browse subscription plans or book a live one-on-one consultation"
                : "Book a live one-on-one consultation"}{" "}
              over WhatsApp, phone, or email.
            </p>
          </div>

          {showPlans && (
            <Tabs<BandTab>
              items={[
                { id: "plans", label: "Plans", testId: "get-started-tab-plans" },
                { id: "consults", label: "1-on-1 Consults", testId: "get-started-tab-consults" },
              ]}
              active={tab}
              onChange={setTab}
              ariaLabel="Get started sections"
            />
          )}
        </div>

        {showPlans && tab === "plans" && (
          <div
            role="tabpanel"
            aria-label="Plans"
            data-testid="get-started-panel-plans"
            className="mt-10 rounded-2xl border border-border bg-surface/75 p-6 sm:p-8"
          >
            <h3 className="font-serif text-xl font-semibold text-foreground">
              Membership plans for every brew
            </h3>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-foreground/70">
              Daily decoded transits, dasha timelines and coffee-ritual timing
              arrive with an all-access plan. Credits cover live readings and
              the coffee-ground reader.
            </p>
            <Link
              href="/pricing"
              data-testid="get-started-plans-link"
              className="mt-5 inline-flex items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              View Plans →
            </Link>
          </div>
        )}

        {(!showPlans || tab === "consults") && (
          <div
            role="tabpanel"
            aria-label="1-on-1 Consults"
            data-testid="get-started-panel-consults"
            className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start"
          >
            {/* Pricing List — markup carried over verbatim from the home page's Consultations block */}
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

            {/* Direct Contact Card — markup carried over verbatim */}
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
        )}
      </div>
    </section>
  );
}
