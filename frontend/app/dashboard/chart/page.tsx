import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { auth } from "@/auth";
import { ChartTabs } from "@/components/chart/ChartTabs";
import { FeatureEntry } from "@/components/feature-flags/FeatureGate";
import { prisma } from "@/lib/prisma";
import { getActiveKundliId } from "@/lib/active-kundli";
import { assertProfileAccess } from "@/lib/profile-guard";
import { GlassCard } from "@/components/ui/GlassCard";
import { buttonVariants } from "@/components/ui/Button";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { DeleteKundliButton } from "@/components/kundli/DeleteKundliButton";

export default async function FlatChartPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const { view } = await searchParams;
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  // TASK-055: astrologer-only surface (deep charts). A GENERAL-profile
  // user is redirected to the dashboard home; the profile is also read
  // fresh from the DB, so an admin flip applies on the next navigation.
  await assertProfileAccess(session.user.id, "/dashboard/chart");

  const activeId = await getActiveKundliId();

  if (!activeId) {
    return (
      <div className="flex flex-col gap-6">
        <SectionHeading title="Active Chart" />
        <GlassCard className="flex flex-col items-center justify-center p-12 text-center gap-4">
          <p className="text-foreground/70">You don&apos;t have an active birth chart selected.</p>
          <Link href="/dashboard/kundlis" className={buttonVariants()}>
            Select a Chart
          </Link>
        </GlassCard>
      </div>
    );
  }

  const kundli = await prisma.kundli.findUnique({ where: { id: activeId } });

  if (!kundli || (kundli.userId !== session.user.id && session.user.role !== "ADMIN")) {
    return (
      <div className="flex flex-col gap-6">
        <SectionHeading title="Chart Error" />
        <GlassCard className="flex flex-col items-center justify-center p-12 text-center gap-4">
          <p className="text-foreground/70">The selected chart is no longer available.</p>
          <Link href="/dashboard/kundlis" className={buttonVariants()}>
            Select a Different Chart
          </Link>
        </GlassCard>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <SectionHeading
        title={`${kundli.name}’s Chart`}
        subtitle={`${new Date(kundli.dateOfBirth).toLocaleDateString()} at ${kundli.timeOfBirth} • ${kundli.placeOfBirth}`}
        action={
          <div className="flex items-center gap-3">
            <Link
              href={`/dashboard/kundlis/${kundli.id}/edit`}
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-foreground/80 transition-all hover:border-primary/60 hover:text-foreground hover:-translate-y-0.5 hover:shadow-sm"
              title="Edit Profile"
              aria-label="Edit Profile"
            >
              <svg
                className="h-3.5 w-3.5 text-primary shrink-0"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.8}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10"
                />
              </svg>
              <span>Edit Profile</span>
            </Link>
            <DeleteKundliButton kundliId={kundli.id} />
            <Link
              href="/dashboard/kundlis"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Change Chart
            </Link>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-3 border-b border-border/50 pb-4">
        <FeatureEntry feature="daily_brew">
          <Link
            href={`/dashboard/kundlis/${kundli.id}/daily-brew`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Daily Brew
          </Link>
        </FeatureEntry>
        <FeatureEntry feature="synastry">
          <Link
            href={`/dashboard/kundlis/${kundli.id}/synastry`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Synastry
          </Link>
        </FeatureEntry>
        <FeatureEntry feature="rule_engine">
          <Link
            href={`/dashboard/kundlis/${kundli.id}/run-rules`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Run Rules
          </Link>
        </FeatureEntry>
        <FeatureEntry feature="coffee_reader">
          <Link
            href={`/dashboard/kundlis/${kundli.id}/coffee-reader`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Coffee Reader
          </Link>
        </FeatureEntry>
        <FeatureEntry feature="yearly_report">
          <Link
            href={`/dashboard/kundlis/${kundli.id}/yearly-report`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Yearly Report
          </Link>
        </FeatureEntry>
      </div>

      <FeatureEntry feature="yearly_report">
        <GlassCard glow interactive className="break-inside-avoid">
          <Link
            href={`/dashboard/kundlis/${kundli.id}/yearly-report`}
            className="group flex flex-col gap-4 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:flex-row sm:items-center sm:justify-between"
            data-spec-id="yearly-report-callout"
            data-spec-label="Yearly Report callout"
          >
            <span className="flex flex-col gap-1.5">
              <span className="font-serif text-lg font-semibold">Your Year Ahead Report</span>
              <span className="text-sm text-foreground/70">
                See what the year holds, and why last year felt the way it did, in plain language.
                Pick any year and download it as a PDF.
              </span>
              <span className="text-xs text-foreground/60">
                Uses 1 AI credit for each year you generate.
              </span>
            </span>
            <span
              className={buttonVariants({
                variant: "primary",
                size: "md",
                className:
                  "shrink-0 gap-2 group-hover:-translate-y-0.5 group-hover:opacity-90 group-hover:shadow-md",
              })}
            >
              Generate my report
              <span
                aria-hidden="true"
                className="transition-transform group-hover:translate-x-1"
              >
                →
              </span>
            </span>
          </Link>
        </GlassCard>
      </FeatureEntry>

      <ChartTabs kundliId={kundli.id} initialView={view} />
    </div>
  );
}
