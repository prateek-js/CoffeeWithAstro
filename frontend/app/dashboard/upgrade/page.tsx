import Link from "next/link";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { PricingCards } from "@/components/subscription/PricingCards";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { getMaxFreeKundlis } from "@/lib/app-settings";
import { loadFeatureModes } from "@/lib/feature-flags-server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

function kundliLimitExplanation(limit: number): string {
  return `You've reached the free-tier limit of ${limit} birth charts. Upgrade to Premium for unlimited charts, or delete older charts to free up slots.`;
}

const REASON_EXPLANATIONS: Record<string, string> = {
  premium_content:
    "This feature is exclusively available on the Premium plan. Upgrade to unlock the full cosmic experience.",
  thinking_upgrade:
    "Thinking mode requires a Premium subscription. Upgrade below to unlock deep planetary reasoning.",
};

interface UpgradePageProps {
  searchParams: Promise<{ reason?: string; tab?: "plans" | "credits" }>;
}

export default async function UpgradePage({ searchParams }: UpgradePageProps) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  const featureModes = await loadFeatureModes();
  const upgradeMode = featureModes.upgrade_premium;
  if (upgradeMode === "HIDDEN" || upgradeMode === "DISABLED") {
    return (
      <div className="rounded-2xl border border-border bg-surface p-6">
        <h1 className="font-serif text-xl font-semibold text-foreground">
          {upgradeMode === "DISABLED"
            ? "Upgrade & Credits is temporarily unavailable"
            : "This page isn't available right now"}
        </h1>
        <p className="mt-2 text-sm text-foreground/70">
          {upgradeMode === "DISABLED"
            ? "Subscription upgrades have been switched off for now. Please check back soon."
            : "Subscription upgrades are currently turned off. Please reach out on our Contact Us page for personal consultations."}
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            href="/dashboard"
            className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Back to Dashboard
          </Link>
          <Link
            href="/contact-us"
            className="rounded-xl border border-border px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-surface-muted"
          >
            Contact Us
          </Link>
        </div>
      </div>
    );
  }

  const { reason: requestedReason, tab } = await searchParams;

  const subscription = await prisma.subscription.findUnique({
    where: { userId: session.user.id },
  });

  const isPremium =
    session.user.role === "ADMIN" || subscription?.tier === "PREMIUM";

  // The chart-limit warning is meaningless for premium users (they have no
  // limit), so drop it rather than telling them to upgrade.
  const reason =
    isPremium && requestedReason === "kundli_limit" ? undefined : requestedReason;

  const explanation =
    reason === "kundli_limit"
      ? kundliLimitExplanation(await getMaxFreeKundlis())
      : ((reason && REASON_EXPLANATIONS[reason]) ??
        "Choose a plan to elevate your astrological journey or top up your Astro Credits.");
  const tokenBalance = subscription?.tokenBalance ?? 0;
  const expiresAt = subscription?.expiresAt;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <SectionHeading
            title="Subscription & Astro Credits"
            subtitle="Manage your celestial membership and credit balance."
          />
        </div>

        {/* Current Account Status Pill */}
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface/70 px-4 py-2.5 backdrop-blur-md">
          <div className="flex flex-col">
            <span className="text-[10px] uppercase tracking-wider text-foreground/60">
              Current Plan
            </span>
            <span
              className={`text-sm font-bold ${
                isPremium ? "text-amber-500 dark:text-amber-400" : "text-foreground"
              }`}
            >
              {isPremium ? "⭐ Premium All-Access" : "Free Seeker Plan"}
            </span>
            {isPremium && expiresAt && (
              <span className="text-[11px] text-foreground/60">
                Renews/Expires: {new Date(expiresAt).toLocaleDateString()}
              </span>
            )}
          </div>

          <div className="h-8 w-px bg-border/80" />

          <div className="flex flex-col">
            <span className="text-[10px] uppercase tracking-wider text-foreground/60">
              Wallet Balance
            </span>
            <span className="flex items-center gap-1 text-sm font-bold text-foreground">
              <span>🪙</span>
              <span>{tokenBalance.toLocaleString("en-IN")}</span>
              <span className="text-xs font-normal text-foreground/60">
                Credits
              </span>
            </span>
          </div>
        </div>
      </div>

      {/* Contextual Warning / Upsell Banner */}
      {reason && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-400/50 bg-amber-50/70 p-4 text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/30 dark:text-amber-200 backdrop-blur-md">
          <div className="flex items-start gap-3">
            <span className="text-xl">⚠️</span>
            <div>
              <p className="text-sm font-medium">{explanation}</p>
              {reason === "kundli_limit" && (
                <p className="mt-1 text-xs opacity-80">
                  Prefer not to upgrade? You can manage and delete older charts
                  to stay within the free limit.
                </p>
              )}
            </div>
          </div>

          {reason === "kundli_limit" && (
            <Link
              href="/dashboard/kundlis"
              className="inline-flex shrink-0 items-center justify-center rounded-xl border border-amber-800/30 bg-amber-100 px-3.5 py-1.5 text-xs font-semibold text-amber-900 transition-all hover:bg-amber-200 dark:border-amber-600/40 dark:bg-amber-900/40 dark:text-amber-100"
            >
              Manage Charts →
            </Link>
          )}
        </div>
      )}

      {/* Pricing and Credit Packs */}
      <PricingCards
        showFreeTier={!isPremium}
        showCreditPacks={true}
        defaultTab={tab === "credits" ? "credits" : "plans"}
      />
    </div>
  );
}
