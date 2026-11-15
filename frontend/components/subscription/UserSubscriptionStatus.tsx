"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { TokenPurchaseModal } from "@/components/subscription/TokenPurchaseModal";
import { useFeature } from "@/components/feature-flags/FeatureFlagsProvider";

/**
 * Header plan/credits widget — collapsed into a single chip (e.g. "⭐
 * Premium · 42 credits ▾") that expands into a dropdown with the full
 * detail (plan, credit balance, buy-credits/upgrade actions) on click.
 * Previously this rendered three separate pills (tier badge, credits
 * button, upgrade CTA) side by side; consolidating them here removes that
 * repeated header real estate.
 *
 * The open/close mechanics (click-outside via pointerdown, Escape-to-close,
 * focus return to the trigger) mirror `NotificationCenter`'s bell dropdown
 * so the two header widgets behave identically.
 */

interface SubscriptionData {
  tier: "FREE" | "PREMIUM";
  tokenBalance: number;
  freeQuestionsUsed: number;
  freeQuestionsLimit: number;
}

export function UserSubscriptionStatus() {
  const { access: upgradeAccess } = useFeature("upgrade_premium");
  const showUpgrade = upgradeAccess === "available";
  const [subscription, setSubscription] = useState<SubscriptionData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  async function load() {
    try {
      const response = await fetch("/api/subscription");
      if (response.ok) {
        const data = (await response.json()) as SubscriptionData;
        setSubscription(data);
      }
    } catch {
      // Degrade gracefully
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    function handlePointerDown(event: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  if (isLoading || !subscription) {
    return null;
  }

  const isPremium = subscription.tier === "PREMIUM";
  const hasCredits = subscription.tokenBalance > 0;

  return (
    <div className="relative" ref={containerRef}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="true"
        aria-expanded={isOpen}
        aria-label="Plan and credits"
        onClick={() => setIsOpen((wasOpen) => !wasOpen)}
        className="lofi-target inline-flex items-center gap-1.5 rounded-full border border-border bg-surface/80 px-3 py-1 text-xs font-semibold text-foreground transition-all hover:border-primary/50 hover:bg-surface-muted"
      >
        <span className={isPremium ? "text-amber-500 dark:text-amber-400" : "text-foreground/80"}>
          {isPremium ? "⭐ Premium" : "Free"}
        </span>
        <span className="text-foreground/30">·</span>
        <span className={hasCredits ? "text-foreground" : "text-primary"}>
          {hasCredits
            ? `${subscription.tokenBalance.toLocaleString("en-IN")} credits`
            : "Buy credits"}
        </span>
        <span
          aria-hidden="true"
          className={`text-foreground/50 transition-transform ${isOpen ? "rotate-180" : ""}`}
        >
          ▾
        </span>
      </button>

      {isOpen && (
        <div
          role="region"
          aria-label="Plan and credits detail"
          className="absolute right-0 top-full z-50 mt-2 w-64 shadow-2xl"
        >
          <div className="lofi-target flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <Badge variant={isPremium ? "warning" : "neutral"}>
                {isPremium ? "⭐ Premium" : "Free plan"}
              </Badge>
              {!isPremium && (
                <span className="text-[11px] text-foreground/60">
                  {subscription.freeQuestionsUsed}/{subscription.freeQuestionsLimit} free Qs used
                </span>
              )}
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border bg-surface-muted px-3 py-2">
              <span className="text-xs text-foreground/70">Astro credits</span>
              <span className="text-sm font-semibold text-foreground">
                🪙 {subscription.tokenBalance.toLocaleString("en-IN")}
              </span>
            </div>

            <div className="flex flex-col gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setIsOpen(false);
                  setIsModalOpen(true);
                }}
              >
                Buy credits
              </Button>
              {showUpgrade && (
                <Link
                  href="/dashboard/upgrade"
                  onClick={() => setIsOpen(false)}
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-gradient-to-r from-primary to-accent px-3 py-1.5 text-xs font-semibold text-white shadow-sm shadow-primary/20 transition-all hover:brightness-110"
                >
                  ✨ {isPremium ? "Manage plan" : "Upgrade"}
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      <TokenPurchaseModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          load(); // refresh balance upon closing after checkout
        }}
      />
    </div>
  );
}
