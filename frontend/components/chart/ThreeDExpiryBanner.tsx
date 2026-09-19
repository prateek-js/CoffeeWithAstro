"use client";

import Link from "next/link";
import { Button } from "@/components/ui/Button";

export interface ThreeDExpiryBannerProps {
  expiresAt: string | Date | null;
  isPremium: boolean;
  priceInRupees?: number;
  durationDays?: number;
  onRenew?: () => void;
  renewing?: boolean;
}

/**
 * Calculates remaining days until expiry.
 * Returns null if no expiresAt is provided or if invalid.
 */
export function calculateDaysRemaining(
  expiresAt: string | Date | null,
  now: Date = new Date(),
): number | null {
  if (!expiresAt) return null;
  const targetDate = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
  if (Number.isNaN(targetDate.getTime())) return null;

  const diffMs = targetDate.getTime() - now.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export function ThreeDExpiryBanner({
  expiresAt,
  isPremium,
  priceInRupees = 499,
  durationDays = 180,
  onRenew,
  renewing = false,
}: ThreeDExpiryBannerProps) {
  // Premium users never see an expiry banner — access is perpetual
  if (isPremium || !expiresAt) {
    return null;
  }

  const daysRemaining = calculateDaysRemaining(expiresAt);
  if (daysRemaining === null || daysRemaining < 0 || daysRemaining > 7) {
    return null;
  }

  const expiryDateFormatted = new Date(expiresAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const countdownText =
    daysRemaining === 0
      ? "today"
      : daysRemaining === 1
        ? "in 1 day"
        : `in ${daysRemaining} days`;

  return (
    <div
      role="alert"
      data-testid="three-d-expiry-banner"
      className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 backdrop-blur-md text-amber-200"
    >
      <div className="flex items-center gap-3">
        <span className="text-xl" aria-hidden="true">
          ⏳
        </span>
        <div className="flex flex-col">
          <p className="text-sm font-medium text-foreground">
            3D Chart Access expires {countdownText} ({expiryDateFormatted})
          </p>
          <p className="text-xs text-foreground/65">
            Renew for {durationDays} days or upgrade to Premium for unlimited access to all kundlis.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
        {onRenew && (
          <Button
            type="button"
            size="sm"
            variant="primary"
            onClick={onRenew}
            disabled={renewing}
            data-testid="three-d-renew-button"
            className="flex-1 sm:flex-initial"
          >
            {renewing ? "Initiating…" : `Renew (₹${priceInRupees})`}
          </Button>
        )}
        <Link
          href="/pricing"
          className="text-xs font-medium text-accent hover:underline px-2 py-1"
          data-testid="three-d-upgrade-link"
        >
          Go Premium →
        </Link>
      </div>
    </div>
  );
}
