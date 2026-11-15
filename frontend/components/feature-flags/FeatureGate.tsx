"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { useFeature } from "@/components/feature-flags/FeatureFlagsProvider";
import { buttonVariants } from "@/components/ui/Button";
import type { FeatureKey } from "@/lib/feature-flags";

export interface FeatureGateProps {
  feature: FeatureKey;
  /** Shown in the locked / unavailable notices, e.g. "Navatara Chakra". */
  title: string;
  /**
   * What a HIDDEN feature renders. "nothing" suits a block inside a page
   * whose nav entry is removed elsewhere; "notice" suits a whole page a user
   * can still reach by URL, bookmark or stale link.
   */
  whenHidden?: "nothing" | "notice";
  children: ReactNode;
}

/**
 * Renders `children` only when the feature is available to this user;
 * otherwise an upgrade prompt (PREMIUM, non-premium user) or a "temporarily
 * unavailable" notice (DISABLED). Hidden/pending features render nothing -
 * callers should also drop the feature's nav entry via `useFeature`.
 */
export function FeatureGate({ feature, title, whenHidden = "nothing", children }: FeatureGateProps) {
  const { access } = useFeature(feature);
  const { access: upgradeAccess } = useFeature("upgrade_premium");

  if (access === "available") return <>{children}</>;

  if (access === "locked") {
    return (
      <div
        className="flex flex-col items-start gap-3 rounded-xl border border-primary/30 bg-primary/10 p-5"
        data-testid={`feature-locked-${feature}`}
      >
        <h3 className="font-serif text-lg font-bold text-foreground">{title} is a Premium feature</h3>
        <p className="text-sm text-foreground/70">
          {upgradeAccess === "available"
            ? "Upgrade to Premium to unlock it."
            : "This feature is reserved for Premium access."}
        </p>
        {upgradeAccess === "available" && (
          <Link href="/dashboard/upgrade" className={buttonVariants({ variant: "primary", size: "sm" })}>
            See Premium plans
          </Link>
        )}
      </div>
    );
  }

  if (access === "disabled") {
    return (
      <div
        className="rounded-xl border border-border bg-surface-muted p-5"
        data-testid={`feature-disabled-${feature}`}
      >
        <h3 className="font-serif text-lg font-bold text-foreground">{title} is temporarily unavailable</h3>
        <p className="mt-1 text-sm text-foreground/70">We&apos;ve switched it off for now. Please check back soon.</p>
      </div>
    );
  }

  if (access === "hidden" && whenHidden === "notice") {
    return (
      <div
        className="rounded-xl border border-border bg-surface-muted p-5"
        data-testid={`feature-hidden-${feature}`}
      >
        <h3 className="font-serif text-lg font-bold text-foreground">This page isn&apos;t available right now</h3>
        <p className="mt-1 text-sm text-foreground/70">{title} has been turned off. Please check back later.</p>
      </div>
    );
  }

  return null;
}

/**
 * Renders a link/button/tile that leads to a feature, unless that feature is
 * hidden (or its state is still loading, so a hidden entry never flashes).
 * Locked and disabled features keep their entry: the destination explains why.
 */
export function FeatureEntry({ feature, children }: { feature: FeatureKey; children: ReactNode }) {
  const { access } = useFeature(feature);
  if (access === "hidden" || access === "pending") return null;
  return <>{children}</>;
}
