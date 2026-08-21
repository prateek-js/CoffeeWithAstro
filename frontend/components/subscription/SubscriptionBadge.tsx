"use client";

import { useEffect, useState } from "react";

import { TokenPurchaseModal } from "@/components/subscription/TokenPurchaseModal";

/**
 * Dashboard-nav subscription status indicator (plan.md Task 21): shows
 * the signed-in user's current tier (FREE/PREMIUM) and token balance, and
 * offers a "Buy tokens" entry point into `TokenPurchaseModal`.
 *
 * Fetches `GET /api/subscription` client-side — the existing Task 20
 * proxy route that mints a short-lived backend token via
 * `getBackendToken()` and forwards to FastAPI's `GET /subscription/me`
 * (see that route's docstring). Deliberately does not call FastAPI
 * directly or invent a new backend call path.
 *
 * Renders nothing while loading or if the fetch fails — a missing badge
 * is a harmless, non-blocking degradation for a nav-bar indicator.
 */

interface SubscriptionData {
  tier: "FREE" | "PREMIUM";
  tokenBalance: number;
  freeQuestionsUsed: number;
}

export function SubscriptionBadge() {
  const [subscription, setSubscription] = useState<SubscriptionData | null>(
    null,
  );
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch("/api/subscription");
        if (!response.ok) {
          return;
        }
        const data = (await response.json()) as SubscriptionData;
        if (!cancelled) {
          setSubscription(data);
        }
      } catch {
        // Silently ignore — the badge just doesn't render, per the
        // module docstring above.
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, []);

  if (!subscription) {
    return null;
  }

  const isPremium = subscription.tier === "PREMIUM";

  return (
    <div className="flex items-center gap-3">
      <span
        className={`rounded-full px-3 py-1 text-xs font-semibold ${
          isPremium
            ? "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
            : "bg-black/10 text-foreground/70 dark:bg-white/10"
        }`}
      >
        {subscription.tier}
      </span>
      <span className="text-sm text-foreground/70">
        {subscription.tokenBalance} tokens
      </span>
      <button
        type="button"
        onClick={() => setIsModalOpen(true)}
        className="rounded border border-black/15 px-3 py-1 text-xs font-medium dark:border-white/20"
      >
        Buy tokens
      </button>

      <TokenPurchaseModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
      />
    </div>
  );
}
