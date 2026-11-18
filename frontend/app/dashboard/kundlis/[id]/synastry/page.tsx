import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { auth } from "@/auth";
import { FeatureGate } from "@/components/feature-flags/FeatureGate";
import { SynastryView } from "@/components/synastry/SynastryView";
import { prisma } from "@/lib/prisma";
import { assertProfileAccess } from "@/lib/profile-guard";
import { SectionHeading } from "@/components/ui/SectionHeading";

interface SynastryPageProps {
  params: Promise<{ id: string }>;
}

/**
 * Synastry page (plan.md Task 29): an async Server Component that only
 * handles the auth + ownership guard, mirroring
 * `app/dashboard/kundlis/[id]/chart/page.tsx`'s existing pattern — session
 * redirect, then a single collapsed `notFound()` for both "kundli doesn't
 * exist" and "belongs to someone else". All data fetching and rendering
 * (partner list + compatibility computation) is delegated to
 * `SynastryView`, a client component that talks to `/api/kundli` and
 * `/api/synastry` itself.
 */
export default async function SynastryPage({ params }: SynastryPageProps) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  // TASK-055: astrologer-only surface (synastry). A GENERAL-profile user is
  // redirected to the dashboard home.
  await assertProfileAccess(session.user.id, "/dashboard/kundlis/[id]/synastry");

  const { id } = await params;
  const kundli = await prisma.kundli.findUnique({ where: { id } });

  if (!kundli || (kundli.userId !== session.user.id && session.user.role !== "ADMIN")) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-6 p-8">
      <SectionHeading
        title={`${kundli.name}’s Synastry`}
        action={
          <Link
            href={`/dashboard/kundlis/${kundli.id}`}
            className="text-sm underline underline-offset-4"
          >
            Back to kundli
          </Link>
        }
      />

      <FeatureGate feature="synastry" title="Synastry" whenHidden="notice">
        <SynastryView kundliId={kundli.id} />
      </FeatureGate>
    </div>
  );
}
