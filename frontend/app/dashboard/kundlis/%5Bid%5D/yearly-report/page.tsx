import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { auth } from "@/auth";
import { FeatureGate } from "@/components/feature-flags/FeatureGate";
import { buttonVariants } from "@/components/ui/Button";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { YearlyReportView } from "@/components/yearly-report/YearlyReportView";
import { prisma } from "@/lib/prisma";

interface YearlyReportPageProps {
  params: Promise<{ id: string }>;
}

/**
 * Yearly Report page (plan YR-11): an async Server Component handling only
 * the auth + ownership guard, mirroring the Predictions page's pattern —
 * session redirect, then a single collapsed `notFound()` for both "kundli
 * doesn't exist" and "belongs to someone else". All interaction is
 * delegated to `YearlyReportView`, a client component that talks to
 * /api/yearly-report itself. Gated by the `yearly_report` runtime flag
 * (web-only; the flag ships in both registries).
 */
export default async function YearlyReportPage({ params }: YearlyReportPageProps) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  const { id } = await params;
  const kundli = await prisma.kundli.findUnique({ where: { id } });

  if (!kundli || (kundli.userId !== session.user.id && session.user.role !== "ADMIN")) {
    notFound();
  }

  // The backend validates the same bound (422), so the picker can only
  // offer in-range years. A kundli without a birth date cannot be guarded
  // by the picker — the backend still rejects out-of-range years.
  const birthYear = kundli.dateOfBirth ? new Date(kundli.dateOfBirth).getFullYear() : new Date().getFullYear();

  return (
    <div className="flex flex-col gap-6 pb-10">
      <SectionHeading
        title={`Yearly Report — ${kundli.name}`}
        subtitle="Why things happened, in plain language — both lenses of your chart"
        action={
          <Link
            href={`/dashboard/kundlis/${kundli.id}`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            ← Back to chart
          </Link>
        }
      />

      <FeatureGate feature="yearly_report" title="Yearly Report" whenHidden="notice">
        <YearlyReportView
          kundliId={kundli.id}
          kundliName={kundli.name}
          birthYear={birthYear}
        />
      </FeatureGate>
    </div>
  );
}
