import Link from "next/link";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { KundliForm } from "@/components/kundli/KundliForm";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { prisma } from "@/lib/prisma";
import { getMaxFreeKundlis } from "@/lib/app-settings";
import { loadFeatureModes } from "@/lib/feature-flags-server";

export default async function NewKundliPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  const [chartCount, subscription, featureModes] = await Promise.all([
    prisma.kundli.count({
      where: { userId: session.user.id },
    }),
    prisma.subscription.findUnique({
      where: { userId: session.user.id },
    }),
    loadFeatureModes(),
  ]);

  const showUpgrade =
    featureModes.upgrade_premium !== "HIDDEN" &&
    featureModes.upgrade_premium !== "DISABLED";
  const isPremium =
    session.user.role === "ADMIN" || subscription?.tier === "PREMIUM";
  const maxFreeKundlis = isPremium ? null : await getMaxFreeKundlis();
  const isAtLimit =
    !isPremium && maxFreeKundlis !== null && chartCount >= maxFreeKundlis;

  return (
    <div className="flex flex-col gap-6">
      <SectionHeading
        title="New Birth Chart"
        subtitle="Enter birth coordinates and exact timing to calculate your Vedic Kundli."
      />

      {isAtLimit && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-foreground backdrop-blur-md">
          <div className="flex items-start gap-3">
            <span className="text-xl">⚠️</span>
            <div>
              <p className="font-semibold text-foreground">
                Free Chart Limit Reached ({chartCount} of {maxFreeKundlis} Charts)
              </p>
              <p className="mt-0.5 text-xs text-foreground/80">
                {showUpgrade
                  ? "You cannot save more charts under the free plan. Upgrade to Premium for unlimited charts or delete older charts in your account."
                  : "You have reached the free chart limit. Delete an older chart in your account to save a new one."}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {showUpgrade && (
              <Link
                href="/dashboard/upgrade?reason=kundli_limit"
                className="rounded-xl bg-gradient-to-r from-primary to-accent px-4 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:brightness-110"
              >
                ⭐ Upgrade to Premium
              </Link>
            )}
            <Link
              href="/dashboard/kundlis"
              className="rounded-xl border border-border bg-surface px-3 py-2 text-xs font-semibold text-foreground/80 transition-all hover:bg-surface-muted"
            >
              Manage Charts
            </Link>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-border bg-surface/50 p-6 sm:p-8 backdrop-blur-md">
        <KundliForm mode="create" />
      </div>
    </div>
  );
}
