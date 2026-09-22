"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { TokenPurchaseModal } from "@/components/subscription/TokenPurchaseModal";

interface SubscriptionData {
  tier: "FREE" | "PREMIUM";
  tokenBalance: number;
  freeQuestionsUsed: number;
  freeQuestionsLimit: number;
}

export function UserSubscriptionStatus() {
  const [subscription, setSubscription] = useState<SubscriptionData | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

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

  if (isLoading || !subscription) {
    return null;
  }

  const isPremium = subscription.tier === "PREMIUM";

  return (
    <div className="flex items-center gap-2.5">
      {/* Tier Badge */}
      <Link
        href="/dashboard/upgrade"
        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold transition-all hover:brightness-110 ${
          isPremium
            ? "border border-amber-500/40 bg-gradient-to-r from-amber-500/20 to-primary/20 text-amber-500 dark:text-amber-400 shadow-xs"
            : "border border-border bg-surface text-foreground/70 hover:border-primary/50"
        }`}
        title={isPremium ? "Premium Account Active" : "Free Plan - Click to Upgrade"}
      >
        <span>{isPremium ? "⭐ PREMIUM" : "FREE"}</span>
      </Link>

      {/* Single Credits trigger -> Opens Buy Tokens Modal. Shows the
          balance when the user has credits, or a "Buy Credits" prompt
          when depleted — either way there is only one place to click. */}
      {subscription.tokenBalance > 0 ? (
        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="group inline-flex items-center gap-1.5 rounded-full border border-border bg-surface/80 px-2.5 py-0.5 text-xs font-medium text-foreground transition-all hover:border-accent hover:bg-surface-muted"
          title="Your Astro Credit Balance — click to recharge"
        >
          <span className="text-accent group-hover:scale-110 transition-transform">
            🪙
          </span>
          <span className="font-semibold text-foreground">
            {subscription.tokenBalance.toLocaleString("en-IN")}
          </span>
          <span className="hidden sm:inline text-foreground/60 text-[11px]">
            Credits
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center gap-1 rounded-xl border border-primary/40 bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary transition-all hover:bg-primary/20"
          title="You're out of credits — click to buy more"
        >
          <span>🪙</span>
          <span>Buy Credits</span>
        </button>
      )}

      {/* Upgrade CTA for free tier — separate destination, not the credits modal */}
      {!isPremium && (
        <Link
          href="/dashboard/upgrade"
          className="hidden sm:inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-primary to-accent px-3 py-1.5 text-xs font-semibold text-white shadow-sm shadow-primary/20 transition-all hover:brightness-110 hover:-translate-y-0.5"
        >
          <span>✨</span>
          <span>Upgrade</span>
        </Link>
      )}

      {/* Credit Top-up Modal */}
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
