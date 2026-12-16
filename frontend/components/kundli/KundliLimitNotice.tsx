"use client";

import Link from "next/link";
import { FeatureEntry } from "@/components/feature-flags/FeatureGate";

export interface KundliLimitNoticeProps {
  limit: number | null;
  /** Undefined preserves KundliForm's existing runtime FeatureEntry behavior. */
  showUpgrade?: boolean;
}

export function KundliLimitNotice({ limit, showUpgrade }: KundliLimitNoticeProps) {
  const upgradeLink = (
    <Link
      href="/dashboard/upgrade?reason=kundli_limit"
      className="rounded-lg bg-gradient-to-r from-primary to-accent px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-all hover:brightness-110"
    >
      ⭐ Upgrade to Premium
    </Link>
  );

  return (
    <div
      data-testid="kundli-limit-message"
      className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-foreground flex flex-col gap-3"
    >
      <div>
        <p className="font-semibold text-foreground">Free-Tier Chart Limit Reached</p>
        <p className="mt-0.5 text-foreground/80">
          You&apos;ve reached your free plan&apos;s chart limit
          {limit !== null ? ` of ${limit} saved charts` : ""}.
          Upgrade to Premium for unlimited charts, or remove an existing chart to make room for this one.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3 pt-1">
        {showUpgrade === undefined ? (
          <FeatureEntry feature="upgrade_premium">{upgradeLink}</FeatureEntry>
        ) : showUpgrade ? upgradeLink : null}
        <Link
          href="/dashboard/kundlis"
          className="text-xs font-semibold text-accent underline underline-offset-4 hover:text-primary transition-colors"
        >
          Manage saved charts →
        </Link>
      </div>
    </div>
  );
}
