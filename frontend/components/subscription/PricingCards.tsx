"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import type { SubscriptionPlan } from "@/types/subscription";

/**
 * Admin-configurable subscription-plan cards (Task D), rendered by both
 * `/pricing` (public marketing page) and `/dashboard/upgrade` (shown to a
 * signed-in free user who hit a subscription gate — plan.md Task 21).
 *
 * Replaces the old static FREE/PREMIUM comparison with the real plan
 * catalog fetched from `GET /api/subscription/plans` (active plans only,
 * admin-managed via `/admin/subscription-plans`). Subscribing calls
 * `POST /api/payments/initiate` with `kind: "subscription_plan"` and
 * navigates to the returned `redirect_url` — Task C's existing
 * `/checkout/[id]` polling page handles the rest unchanged.
 */

const CADENCE_LABELS: Record<SubscriptionPlan["cadence"], string> = {
  MONTHLY: "/ month",
  QUARTERLY: "/ 3 months",
  YEARLY: "/ year",
};

export function PricingCards() {
  const router = useRouter();
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [discountCode, setDiscountCode] = useState("");
  const [subscribingSlug, setSubscribingSlug] = useState<string | null>(null);
  const [subscribeError, setSubscribeError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch("/api/subscription/plans");
        if (!response.ok) {
          if (!cancelled) setLoadError("Failed to load plans.");
          return;
        }
        const data = (await response.json()) as SubscriptionPlan[];
        if (!cancelled) setPlans(data);
      } catch {
        if (!cancelled) setLoadError("Failed to load plans.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubscribe(slug: string) {
    setSubscribeError(null);
    setSubscribingSlug(slug);

    try {
      const trimmedCode = discountCode.trim();
      const response = await fetch("/api/payments/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "subscription_plan",
          reference_id: slug,
          ...(trimmedCode ? { discount_code: trimmedCode } : {}),
        }),
      });

      if (response.status === 401) {
        router.push("/signin");
        return;
      }

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        setSubscribeError(
          (data && typeof data.message === "string" && data.message) ||
            "Failed to start checkout. Please try again.",
        );
        setSubscribingSlug(null);
        return;
      }

      router.push(data.redirect_url as string);
    } catch {
      setSubscribeError("Failed to start checkout. Please try again.");
      setSubscribingSlug(null);
    }
  }

  if (isLoading) {
    return <p className="text-sm text-foreground/60">Loading plans...</p>;
  }

  if (loadError) {
    return <p className="text-sm text-red-600">{loadError}</p>;
  }

  if (plans.length === 0) {
    return <p className="text-sm text-foreground/60">No plans are available right now.</p>;
  }

  return (
    <div className="flex flex-col gap-6">
      <label className="flex max-w-xs flex-col gap-1 text-sm font-medium" htmlFor="discount-code">
        Discount code (optional)
        <input
          id="discount-code"
          data-testid="discount-code-field"
          type="text"
          value={discountCode}
          onChange={(event) => setDiscountCode(event.target.value)}
          className="rounded border border-black/15 px-3 py-2 dark:border-white/20"
        />
      </label>

      {subscribeError && <p className="text-sm text-red-600">{subscribeError}</p>}

      <div className="grid gap-6 sm:grid-cols-3" data-testid="plans-grid">
        {plans.map((plan) => (
          <PlanCard
            key={plan.slug}
            plan={plan}
            isSubscribing={subscribingSlug === plan.slug}
            onSubscribe={() => handleSubscribe(plan.slug)}
          />
        ))}
      </div>
    </div>
  );
}

interface PlanCardProps {
  plan: SubscriptionPlan;
  isSubscribing: boolean;
  onSubscribe: () => void;
}

function PlanCard({ plan, isSubscribing, onSubscribe }: PlanCardProps) {
  return (
    <div
      className="flex flex-col gap-4 rounded-lg border border-black/10 p-6 dark:border-white/15"
      data-testid={`plan-card-${plan.slug}`}
    >
      <div>
        <h3 className="text-xl font-semibold">{plan.name}</h3>
      </div>

      <p className="text-3xl font-bold">
        ₹{plan.price_in_rupees}{" "}
        <span className="text-sm font-normal text-foreground/60">
          {CADENCE_LABELS[plan.cadence]}
        </span>
      </p>

      <button
        type="button"
        onClick={onSubscribe}
        disabled={isSubscribing}
        data-testid={`subscribe-button-${plan.slug}`}
        className="mt-auto rounded bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-60"
      >
        {isSubscribing ? "Redirecting..." : "Subscribe"}
      </button>
    </div>
  );
}
