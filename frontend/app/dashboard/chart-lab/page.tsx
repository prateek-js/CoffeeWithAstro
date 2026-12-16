import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { ChartLabTabs } from "@/components/chart-lab/ChartLabTabs";
import { FeatureGate } from "@/components/feature-flags/FeatureGate";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { getMaxFreeKundlis } from "@/lib/app-settings";
import { loadFeatureModes } from "@/lib/feature-flags-server";
import { prisma } from "@/lib/prisma";
import { assertProfileAccess } from "@/lib/profile-guard";

interface ChartLabSearchParams {
  practice?: string | string[];
  tab?: string | string[];
}

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function ChartLabPage({
  searchParams,
}: {
  searchParams: Promise<ChartLabSearchParams>;
}) {
  const query = await searchParams;
  const practice = single(query.practice);
  const initialTab = single(query.tab) === "moment" ? "moment" : "practice";
  const returnParams = new URLSearchParams();
  if (practice !== undefined) returnParams.set("practice", practice);
  if (initialTab === "moment") returnParams.set("tab", "moment");
  const returnPath = `/dashboard/chart-lab${returnParams.size ? `?${returnParams}` : ""}`;

  const session = await auth();
  if (!session?.user?.id) {
    redirect(`/signin?callbackUrl=${encodeURIComponent(returnPath)}`);
  }
  const { profile } = await assertProfileAccess(session.user.id, "/dashboard/chart-lab");

  const [chartCount, subscription, featureModes] = await Promise.all([
    prisma.kundli.count({ where: { userId: session.user.id } }),
    prisma.subscription.findUnique({ where: { userId: session.user.id } }),
    loadFeatureModes(),
  ]);
  const isPremium = session.user.role === "ADMIN" || subscription?.tier === "PREMIUM";
  const maxFreeKundlis = isPremium ? null : await getMaxFreeKundlis();
  const showUpgrade = featureModes.upgrade_premium !== "HIDDEN" &&
    featureModes.upgrade_premium !== "DISABLED";

  return (
    <div className="flex flex-col gap-6 pb-12">
      <SectionHeading
        title="Chart Lab"
        subtitle="Build a practice chart from plain text or explore an arbitrary moment. No predictions or saved data unless you explicitly save a moment."
      />
      <FeatureGate feature="chart_lab" title="Chart Lab" whenHidden="notice">
        <ChartLabTabs
          profile={profile}
          initialText={practice}
          initialTab={initialTab}
          chartCount={chartCount}
          maxFreeKundlis={maxFreeKundlis}
          showUpgrade={showUpgrade}
        />
      </FeatureGate>
    </div>
  );
}
