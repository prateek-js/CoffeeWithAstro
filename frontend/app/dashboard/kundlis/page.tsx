import Link from "next/link";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { KundliCard } from "@/components/kundli/KundliCard";
import { PublishChartControl } from "@/components/kundli/PublishChartControl";
import { getProfileForSession } from "@/lib/profile-guard";
import { buttonVariants } from "@/components/ui/Button";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { prisma } from "@/lib/prisma";
import { GlassCard } from "@/components/ui/GlassCard";
import { getMaxFreeKundlis } from "@/lib/app-settings";
import { loadFeatureModes } from "@/lib/feature-flags-server";

export default async function KundliListPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  const [kundlis, subscription, featureModes, profile] = await Promise.all([
    prisma.kundli.findMany({
      where: { userId: session.user.id },
      include: { publicChart: { select: { id: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.subscription.findUnique({
      where: { userId: session.user.id },
    }),
    loadFeatureModes(),
    getProfileForSession(session.user.id),
  ]);

  const showUpgrade =
    featureModes.upgrade_premium !== "HIDDEN" &&
    featureModes.upgrade_premium !== "DISABLED";
  const isPremium =
    session.user.role === "ADMIN" || subscription?.tier === "PREMIUM";
  const maxFreeKundlis = isPremium ? null : await getMaxFreeKundlis();
  const isAtLimit =
    !isPremium && maxFreeKundlis !== null && kundlis.length >= maxFreeKundlis;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <SectionHeading
            title="Your Birth Charts"
            subtitle="Explore saved Vedic charts, transits, and personal astro profiles."
          />
        </div>

        <div className="flex items-center gap-3">
          {/* Capacity Pill */}
          {isPremium ? (
            <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-500 dark:text-amber-400">
              ⭐ Unlimited Charts (Premium)
            </span>
          ) : (
            <span
              className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                isAtLimit
                  ? "border-danger/40 bg-danger/10 text-danger"
                  : "border-border bg-surface text-foreground/70"
              }`}
            >
              {kundlis.length} / {maxFreeKundlis} Free Charts Used
            </span>
          )}

          {(!isAtLimit || showUpgrade) && (
            <Link
              href={isAtLimit ? "/dashboard/upgrade?reason=kundli_limit" : "/dashboard/kundlis/new"}
              className={buttonVariants({
                className: isAtLimit
                  ? "bg-gradient-to-r from-primary to-accent text-white hover:brightness-110"
                  : "",
              })}
            >
              {isAtLimit ? "Upgrade to Add More" : "New chart"}
            </Link>
          )}
        </div>
      </div>

      {/* Limit Reached Warning Banner */}
      {isAtLimit && (
        <div
          data-testid="kundli-list-limit-banner"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-foreground backdrop-blur-md"
        >
          <div className="flex items-start gap-3">
            <span className="text-xl">⚠️</span>
            <div>
              <p className="font-semibold text-foreground">
                Free-Tier Limit Reached ({kundlis.length} of {maxFreeKundlis} Charts)
              </p>
              <p className="mt-0.5 text-xs text-foreground/80">
                {showUpgrade
                  ? "You have reached the maximum free saved birth charts. You can upgrade to Premium for unlimited charts, or delete an older chart below to free up a slot."
                  : "You have reached the maximum free saved birth charts. Delete an older chart below to free up a slot."}
              </p>
            </div>
          </div>

          {showUpgrade && (
            <div className="flex shrink-0 items-center gap-2">
              <Link
                href="/dashboard/upgrade?reason=kundli_limit"
                className="rounded-xl bg-gradient-to-r from-primary to-accent px-4 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:brightness-110"
              >
                ⭐ Upgrade to Premium
              </Link>
            </div>
          )}
        </div>
      )}

      {kundlis.length === 0 ? (
        <GlassCard>
          <div className="flex flex-col items-center justify-center p-8 text-center">
            <span className="text-4xl mb-3">🌌</span>
            <p className="text-base font-semibold text-foreground">
              You haven&apos;t created any birth charts yet.
            </p>
            <p className="mt-1 text-sm text-foreground/60 max-w-sm">
              Generate your first Vedic Kundli to explore planetary positions,
              daily horoscopes, and 3D celestial views.
            </p>
            <Link
              href="/dashboard/kundlis/new"
              className="mt-4 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white transition-all hover:bg-primary/90"
            >
              Create Your First Chart
            </Link>
          </div>
        </GlassCard>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {kundlis.map((kundli) => (
            <div key={kundli.id} className="flex h-full flex-col gap-2">
              <KundliCard kundli={kundli} />
              <PublishChartControl
                kundliId={kundli.id}
                isPublic={Boolean(kundli.publicChart)}
                profile={profile}
                canPublish={profile === "ASTROLOGER" && featureModes.research_lab === "PREMIUM"}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
