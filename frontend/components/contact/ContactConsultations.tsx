"use client";

import { useMemo, useState } from "react";
import {
  CONTACT_INFO,
  CONSULTATION_PACKAGES,
  buildMailtoUrl,
  buildWhatsAppUrl,
  formatInr,
  type ContactInfo,
  type ConsultationPackage,
} from "@/lib/contact-config";

interface ContactConsultationsProps {
  initialPackageId?: string;
  contactInfo?: ContactInfo;
  packages?: ConsultationPackage[];
}

export function ContactConsultations({
  initialPackageId,
  contactInfo = CONTACT_INFO,
  packages = CONSULTATION_PACKAGES,
}: ContactConsultationsProps) {
  const defaultPkg =
    packages.find((item) => item.id === initialPackageId) ?? packages[0];

  const [selectedId, setSelectedId] = useState<string | undefined>(defaultPkg?.id);
  const [callerName, setCallerName] = useState("");
  const [preferredSlot, setPreferredSlot] = useState("");
  const [topicOrBirthDetails, setTopicOrBirthDetails] = useState("");
  const [copiedField, setCopiedField] = useState<"email" | "phone" | null>(null);

  const selectedPackage: ConsultationPackage | undefined = useMemo(
    () => packages.find((item) => item.id === selectedId) ?? packages[0],
    [packages, selectedId],
  );

  const inquiryNotes = useMemo(
    () => ({
      name: callerName,
      preferredSlot,
      topicOrBirthDetails,
    }),
    [callerName, preferredSlot, topicOrBirthDetails],
  );

  const whatsappUrl = useMemo(
    () =>
      selectedPackage
        ? buildWhatsAppUrl(selectedPackage, inquiryNotes, contactInfo)
        : `https://wa.me/${contactInfo.whatsappDigits}`,
    [selectedPackage, inquiryNotes, contactInfo],
  );

  const mailtoUrl = useMemo(
    () =>
      selectedPackage
        ? buildMailtoUrl(selectedPackage, inquiryNotes, contactInfo)
        : `mailto:${contactInfo.email}`,
    [selectedPackage, inquiryNotes, contactInfo],
  );

  async function handleCopy(field: "email" | "phone", value: string) {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(value);
      }
      setCopiedField(field);
      setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 2000);
    } catch {
      setCopiedField(null);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
      {/* Left 7 columns: Consultation Pricing Menu */}
      <section aria-labelledby="consultation-pricing-heading" className="lg:col-span-7">
        <div className="mb-5 flex items-baseline justify-between gap-4 border-b border-border/70 pb-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
              Consultation Menu
            </p>
            <h2
              id="consultation-pricing-heading"
              className="mt-1 font-serif text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              Personal Chart &amp; Life Sessions
            </h2>
          </div>
          <span className="font-mono text-xs text-foreground/60 tabular-nums">
            INR Pricing
          </span>
        </div>

        {packages.length === 0 && (
          <p className="rounded-2xl border border-border/80 bg-surface/65 p-5 text-sm text-foreground/75">
            No consultation sessions are available right now. Reach out through
            any of the contact channels and we will get back to you.
          </p>
        )}

        <div className="flex flex-col gap-3.5" role="radiogroup" aria-label="Consultation Packages">
          {packages.map((pkg) => {
            const isSelected = pkg.id === selectedPackage?.id;
            return (
              <button
                key={pkg.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => setSelectedId(pkg.id)}
                className={`group w-full rounded-2xl border p-5 text-left transition-colors ${
                  isSelected
                    ? "border-primary bg-surface ring-1 ring-primary/40"
                    : "border-border/80 bg-surface/65 hover:border-foreground/30 hover:bg-surface"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs font-semibold text-primary tabular-nums">
                        {pkg.index}
                      </span>
                      <span className="text-xs font-medium text-foreground/60">
                        {pkg.duration} · {pkg.scope}
                      </span>
                    </div>
                    <h3 className="mt-1.5 font-serif text-lg font-semibold text-foreground sm:text-xl">
                      {pkg.title}
                    </h3>
                  </div>

                  <div className="flex flex-col items-end shrink-0">
                    <span className="font-mono text-xl font-bold text-foreground tabular-nums sm:text-2xl">
                      {formatInr(pkg.priceInr)}
                    </span>
                    <span className="mt-0.5 text-[11px] font-medium text-primary">
                      {isSelected ? "Selected session" : "Select session"}
                    </span>
                  </div>
                </div>

                <p className="mt-2.5 text-sm leading-relaxed text-foreground/75">
                  {pkg.summary}
                </p>

                <ul className="mt-3.5 grid grid-cols-1 gap-1.5 border-t border-border/50 pt-3 text-xs text-foreground/70 sm:grid-cols-3">
                  {pkg.includes.map((point) => (
                    <li key={point} className="flex items-start gap-1.5">
                      <span className="mt-0.5 text-primary" aria-hidden="true">
                        •
                      </span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </button>
            );
          })}
        </div>
      </section>

      {/* Right 5 columns: Direct Connect Channels & Pre-filled Inquiry */}
      <aside className="lg:col-span-5 lg:sticky lg:top-24 flex flex-col gap-5">
        {/* Selected Consultation Action Panel */}
        {selectedPackage && (
          <div className="rounded-2xl border border-border bg-surface p-6">
            <div className="border-b border-border/70 pb-4">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                Book Selected Session
              </p>
              <div className="mt-2 flex items-baseline justify-between gap-3">
                <h3 className="font-serif text-xl font-semibold text-foreground">
                  {selectedPackage.title}
                </h3>
                <span className="font-mono text-2xl font-bold text-foreground tabular-nums shrink-0">
                  {formatInr(selectedPackage.priceInr)}
                </span>
              </div>
              <p className="mt-1 text-xs text-foreground/65">
                {selectedPackage.duration} · {selectedPackage.scope}
              </p>
            </div>

            {/* Optional context fields that enrich WhatsApp & Email */}
            <div className="mt-4 flex flex-col gap-3">
              <div>
                <label
                  htmlFor="contact-caller-name"
                  className="block text-xs font-medium text-foreground/80"
                >
                  Your Name (optional)
                </label>
                <input
                  id="contact-caller-name"
                  type="text"
                  value={callerName}
                  onChange={(e) => setCallerName(e.target.value)}
                  placeholder="e.g., Aarav Mehta"
                  className="mt-1 w-full rounded-xl border border-border bg-background/60 px-3.5 py-2 text-sm text-foreground placeholder:text-foreground/40 focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="contact-preferred-slot"
                  className="block text-xs font-medium text-foreground/80"
                >
                  Preferred Day / Time Window (optional)
                </label>
                <input
                  id="contact-preferred-slot"
                  type="text"
                  value={preferredSlot}
                  onChange={(e) => setPreferredSlot(e.target.value)}
                  placeholder="e.g., Weekday evenings after 6 PM IST"
                  className="mt-1 w-full rounded-xl border border-border bg-background/60 px-3.5 py-2 text-sm text-foreground placeholder:text-foreground/40 focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="contact-notes"
                  className="block text-xs font-medium text-foreground/80"
                >
                  Topic or Birth Details Note (optional)
                </label>
                <textarea
                  id="contact-notes"
                  rows={3}
                  value={topicOrBirthDetails}
                  onChange={(e) => setTopicOrBirthDetails(e.target.value)}
                  placeholder="Date, time, city of birth, or specific questions..."
                  className="mt-1 w-full resize-none rounded-xl border border-border bg-background/60 px-3.5 py-2 text-sm text-foreground placeholder:text-foreground/40 focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            {/* Primary WhatsApp Connect CTA + Secondary Email CTA */}
            <div className="mt-5 flex flex-col gap-2.5">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              >
                <WhatsAppIcon />
                <span>Connect on WhatsApp</span>
              </a>

              <a
                href={mailtoUrl}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-border bg-surface-muted/60 px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-surface-muted"
              >
                <MailIcon />
                <span>Send Email Inquiry</span>
              </a>
            </div>
          </div>
        )}

        {/* Direct Contact Channels Card */}
        <div className="rounded-2xl border border-border bg-surface p-6">
          <h3 className="font-serif text-lg font-semibold text-foreground">
            Direct Contact Channels
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-foreground/70">
            Reach out directly before booking if you are unsure which session
            fits your chart needs.
          </p>

          <div className="mt-4 flex flex-col divide-y divide-border/70">
            {/* Email */}
            <div className="flex items-center justify-between gap-3 py-3 first:pt-0">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-foreground/55">
                  Email
                </p>
                <a
                  href={`mailto:${contactInfo.email}`}
                  className="mt-0.5 block truncate text-sm font-medium text-foreground hover:text-primary"
                >
                  {contactInfo.email}
                </a>
              </div>
              <button
                type="button"
                onClick={() => handleCopy("email", contactInfo.email)}
                className="shrink-0 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-foreground/80 transition-colors hover:bg-surface-muted hover:text-foreground"
              >
                {copiedField === "email" ? "Copied" : "Copy"}
              </button>
            </div>

            {/* Phone */}
            <div className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-foreground/55">
                  Phone Number
                </p>
                <a
                  href={contactInfo.phoneHref}
                  className="mt-0.5 block font-mono text-sm font-medium text-foreground tabular-nums hover:text-primary"
                >
                  {contactInfo.phoneDisplay}
                </a>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={contactInfo.phoneHref}
                  className="rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-foreground/80 transition-colors hover:bg-surface-muted hover:text-foreground"
                >
                  Call
                </a>
                <button
                  type="button"
                  onClick={() => handleCopy("phone", contactInfo.phoneDisplay)}
                  className="rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-foreground/80 transition-colors hover:bg-surface-muted hover:text-foreground"
                >
                  {copiedField === "phone" ? "Copied" : "Copy"}
                </button>
              </div>
            </div>

            {/* WhatsApp */}
            <div className="flex items-center justify-between gap-3 py-3 last:pb-0">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-foreground/55">
                  WhatsApp Connect
                </p>
                <p className="mt-0.5 font-mono text-sm font-medium text-foreground tabular-nums">
                  {contactInfo.whatsappDisplay}
                </p>
              </div>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 rounded-lg border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/20"
              >
                Chat Now
              </a>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}

function WhatsAppIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
    </svg>
  );
}

function MailIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect width="20" height="16" x="2" y="4" rx="2" />
      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
    </svg>
  );
}
