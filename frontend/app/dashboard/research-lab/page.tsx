import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { FeatureGate } from "@/components/feature-flags/FeatureGate";
import { ResearchLab } from "@/components/research/ResearchLab";
import { ResearchTeaser } from "@/components/research/ResearchTeaser";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { loadFeatureModes } from "@/lib/feature-flags-server";
import { prisma } from "@/lib/prisma";
import { assertProfileAccess } from "@/lib/profile-guard";
import { getUserTier } from "@/lib/subscription-tier-server";

export default async function ResearchLabPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/signin");
  await assertProfileAccess(session.user.id, "/dashboard/research-lab");

  const [featureModes, tier] = await Promise.all([
    loadFeatureModes(),
    getUserTier(session.user.id, session.user.role),
  ]);

  return (
    <div className="flex flex-col gap-6 pb-12">
      <SectionHeading
        title="Research Lab"
        subtitle="Explore reduced public chart snapshots shared by astrologers with explicit consent for research."
      />
      {featureModes.research_lab !== "PREMIUM" ? (
        <FeatureGate feature="research_lab" title="Research Lab" whenHidden="notice">{null}</FeatureGate>
      ) : tier === "PREMIUM" ? (
        <ResearchLab />
      ) : (
        <ResearchTeaser
          count={await prisma.publicChart.count()}
          showUpgrade={featureModes.upgrade_premium !== "HIDDEN" && featureModes.upgrade_premium !== "DISABLED"}
        />
      )}
    </div>
  );
}
