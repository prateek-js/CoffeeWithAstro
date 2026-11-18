import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { FeatureGate } from "@/components/feature-flags/FeatureGate";
import { FamilyCharts } from "@/components/family/FamilyCharts";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { getActiveKundliId } from "@/lib/active-kundli";
import { assertProfileAccess } from "@/lib/profile-guard";
import { prisma } from "@/lib/prisma";

/**
 * Family charts: the signed-in user's own saved kundlis, up to four side by
 * side. Only their own charts are loaded, and each chart still goes through
 * `/api/chart/[id]`, which does its own ownership check. Access is the
 * `family_charts` feature flag (Premium by default).
 */
export default async function FamilyPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  // TASK-055: astrologer-only (divisional-chart comparison surface).
  await assertProfileAccess(session.user.id, "/dashboard/family");

  const [kundlis, activeId] = await Promise.all([
    prisma.kundli.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, dateOfBirth: true, timeOfBirth: true, placeOfBirth: true },
    }),
    getActiveKundliId(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <SectionHeading
        title="Family Charts"
        subtitle="Compare up to four saved charts side by side, and switch them through the divisional charts D1 to D60."
      />

      <FeatureGate feature="family_charts" title="Family charts" whenHidden="notice">
        <FamilyCharts
          kundlis={kundlis.map((kundli) => ({
            ...kundli,
            dateOfBirth: kundli.dateOfBirth.toISOString(),
          }))}
          activeId={activeId}
        />
      </FeatureGate>
    </div>
  );
}
