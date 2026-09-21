"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

import type { CreditPack, SubscriptionPlan } from "@/types/subscription";

const CADENCE_LABELS: Record<SubscriptionPlan["cadence"], string> = {
  MONTHLY: "/ month",
  QUARTERLY: "/ 3 months",
  YEARLY: "/ year",
};

const CADENCE_CREDITS: Record<SubscriptionPlan["cadence"], number> = {
  MONTHLY: 100,
  QUARTERLY: 350,
  YEARLY: 1500,
};

interface PricingCardsProps {
  showFreeTier?: boolean;
  showCreditPacks?: boolean;
  defaultTab?: "plans" | "credits";
}

export function PricingCards({
  showFreeTier = true,
  showCreditPacks = true,
  defaultTab = "plans",
}: PricingCardsProps) {
  const router = useRouter();
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [creditPacks, setCreditPacks] = useState<CreditPack[]>([]);
  const [activeTab, setActiveTab] = useState<"plans" | "credits">(defaultTab);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [discountCode, setDiscountCode] = useState("");
  const [subscribingSlug, setSubscribingSlug] = useState<string | null>(null);
  const [subscribeError, setSubscribeError] = useState<string | null>(null);
  const [buyingPackId, setBuyingPackId] = useState<string | null>(null);
  const [packError, setPackError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadPlans() {
      try {
        const plansRes = await fetch("/api/subscription/plans");
        if (!plansRes.ok) {
          if (!cancelled) setLoadError("Failed to load plans.");
          return;
        }

        const plansData = (await plansRes.json()) as SubscriptionPlan[];
        if (!cancelled) setPlans(plansData);
      } catch {
        if (!cancelled) setLoadError("Failed to load plans.");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    loadPlans();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (activeTab !== "credits" || creditPacks.length > 0) return;
    let cancelled = false;

    async function loadPacks() {
      try {
        const packsRes = await fetch("/api/subscription/credit-packs");
        if (packsRes.ok) {
          const packsData = (await packsRes.json()) as CreditPack[];
          if (!cancelled) setCreditPacks(packsData);
        }
      } catch {
        // Silently ignore or show empty packs
      }
    }

    loadPacks();
    return () => {
      cancelled = true;
    };
  }, [activeTab, creditPacks.length]);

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

  async function handleBuyPack(packId: string) {
    setPackError(null);
    setBuyingPackId(packId);

    try {
      const trimmedCode = discountCode.trim();
      const response = await fetch("/api/payments/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "credit_pack",
          reference_id: packId,
          ...(trimmedCode ? { discount_code: trimmedCode } : {}),
        }),
      });

      if (response.status === 401) {
        router.push("/signin");
        return;
      }

      const data = await response.json().catch(() => null);

      if (!response.ok || !data?.redirect_url) {
        setPackError(
          (data && typeof data.message === "string" && data.message) ||
            "Checkout could not start. Please try again.",
        );
        setBuyingPackId(null);
        return;
      }

      router.push(data.redirect_url as string);
    } catch {
      setPackError("Failed to start checkout. Please try again.");
      setBuyingPackId(null);
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-12">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent"></div>
          <p className="text-sm text-foreground/60">Loading cosmic plans...</p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="rounded-xl border border-danger/30 bg-danger/10 p-6 text-center">
        <p className="text-sm font-medium text-danger">{loadError}</p>
      </div>
    );
  }

  if (plans.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-surface/50 p-8 text-center backdrop-blur-md">
        <p className="text-sm text-foreground/60">No plans are available right now.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      {/* Tab Switcher & Discount Code Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
        {showCreditPacks && (
          <div className="inline-flex rounded-xl border border-border bg-surface/80 p-1 backdrop-blur-md">
            <button
              type="button"
              onClick={() => setActiveTab("plans")}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-all ${
                activeTab === "plans"
                  ? "bg-primary text-white shadow-sm"
                  : "text-foreground/70 hover:text-foreground"
              }`}
            >
              ⭐ All-Access Plans
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("credits")}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-all ${
                activeTab === "credits"
                  ? "bg-primary text-white shadow-sm"
                  : "text-foreground/70 hover:text-foreground"
              }`}
            >
              🪙 Extra Astro Credits
            </button>
          </div>
        )}

        {/* Promo / Discount Code */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <input
              id="discount-code"
              data-testid="discount-code-field"
              type="text"
              placeholder="Promo / Discount code"
              value={discountCode}
              onChange={(event) => setDiscountCode(event.target.value)}
              className="w-full rounded-xl border border-border bg-surface/60 px-3.5 py-2 text-sm text-foreground placeholder:text-foreground/40 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary backdrop-blur-md"
            />
          </div>
        </div>
      </div>

      {subscribeError && (
        <div className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {subscribeError}
        </div>
      )}

      {packError && (
        <div className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {packError}
        </div>
      )}

      {/* PLANS TAB */}
      {activeTab === "plans" && (
        <div
          className={`grid gap-6 ${
            showFreeTier
              ? "sm:grid-cols-2 lg:grid-cols-4"
              : "sm:grid-cols-2 lg:grid-cols-3"
          }`}
          data-testid="plans-grid"
        >
          {/* Free Tier Card */}
          {showFreeTier && (
            <div className="flex flex-col justify-between rounded-2xl border border-border/80 bg-surface/50 p-6 backdrop-blur-md transition-all hover:border-border">
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-semibold text-foreground/70">
                    Free Tier
                  </span>
                </div>

                <div>
                  <h3 className="font-serif text-2xl font-bold text-foreground">
                    Free Seeker
                  </h3>
                  <p className="mt-1 text-xs text-foreground/60">
                    Essential Vedic exploration for beginners.
                  </p>
                </div>

                <div className="my-2">
                  <p className="font-serif text-3xl font-bold text-foreground">
                    ₹0
                    <span className="text-xs font-normal text-foreground/60">
                      {" "}
                      / forever
                    </span>
                  </p>
                </div>

                <div className="h-px bg-border/60" />

                <ul className="flex flex-col gap-2.5 text-xs text-foreground/80">
                  <li className="flex items-center gap-2">
                    <span className="text-primary font-bold">✓</span>
                    <span>Up to 5 Saved Birth Charts</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-primary font-bold">✓</span>
                    <span>10 Complimentary AI Barista Questions</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-primary font-bold">✓</span>
                    <span>Daily Morning Brew Vedic Horoscope</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="text-primary font-bold">✓</span>
                    <span>Standard 2D North & South Indian Charts</span>
                  </li>
                  <li className="flex items-center gap-2 text-foreground/40">
                    <span>✕</span>
                    <span>3D Celestial Astrolabe (Locked)</span>
                  </li>
                </ul>
              </div>

              <Link
                href="/dashboard/kundlis"
                className="mt-6 block w-full rounded-xl border border-border bg-surface px-4 py-2.5 text-center text-sm font-semibold text-foreground transition-all hover:bg-surface-muted"
              >
                Explore Free
              </Link>
            </div>
          )}

          {/* Dynamic Premium Plans */}
          {plans.map((plan) => {
            const isPopular =
              plan.cadence === "YEARLY" || plan.cadence === "QUARTERLY";
            const includedCredits =
              plan.credits ?? CADENCE_CREDITS[plan.cadence] ?? 100;

            return (
              <div
                key={plan.slug}
                data-testid={`plan-card-${plan.slug}`}
                className={`relative flex flex-col justify-between rounded-2xl p-6 backdrop-blur-md transition-all ${
                  isPopular
                    ? "border-2 border-primary bg-gradient-to-b from-surface to-surface/80 shadow-lg shadow-primary/10"
                    : "border border-border bg-surface/60 hover:border-primary/50"
                }`}
              >
                {isPopular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-r from-primary to-accent px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white shadow-sm">
                    {plan.cadence === "YEARLY" ? "Best Value" : "Most Popular"}
                  </div>
                )}

                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        isPopular
                          ? "bg-primary/20 text-primary"
                          : "bg-surface text-foreground/70"
                      }`}
                    >
                      {plan.name}
                    </span>
                    {plan.cadence === "YEARLY" && (
                      <span className="rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-semibold text-success">
                        Save ~25%
                      </span>
                    )}
                  </div>

                  <div>
                    <h3 className="font-serif text-2xl font-bold text-foreground">
                      {plan.name}
                    </h3>
                    <p className="mt-1 text-xs text-foreground/60">
                      Unlimited charts, 3D Celestial Astrolabe & AI advice.
                    </p>
                  </div>

                  <div className="my-2">
                    <p className="font-serif text-3xl font-bold text-foreground">
                      ₹{plan.price_in_rupees.toLocaleString("en-IN")}
                      <span className="text-xs font-normal text-foreground/60">
                        {" "}
                        {CADENCE_LABELS[plan.cadence]}
                      </span>
                    </p>
                  </div>

                  {/* Included Credits Highlight */}
                  <div className="rounded-xl border border-primary/30 bg-primary/10 p-2.5 text-xs">
                    <p className="font-semibold text-primary">
                      ✨ {includedCredits} Astro Credits Included
                    </p>
                    <p className="text-[11px] text-foreground/70">
                      Allotted for Barista AI chats & deep predictive reports.
                    </p>
                  </div>

                  <div className="h-px bg-border/60" />

                  <ul className="flex flex-col gap-2.5 text-xs text-foreground/80">
                    <li className="flex items-center gap-2">
                      <span className="text-primary font-bold">✓</span>
                      <span className="font-medium text-foreground">
                        Unlimited Birth Charts
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="text-primary font-bold">✓</span>
                      <span>Full 3D Celestial Astrolabe Access</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="text-primary font-bold">✓</span>
                      <span>High-Resolution PDF Dossier Exports</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="text-primary font-bold">✓</span>
                      <span>Barista AI Astrological Consultations</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="text-primary font-bold">✓</span>
                      <span>Transit Timeline & Daily Planetary Alerts</span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => handleSubscribe(plan.slug)}
                  disabled={subscribingSlug === plan.slug}
                  data-testid={`subscribe-button-${plan.slug}`}
                  className={`mt-6 w-full rounded-xl px-4 py-2.5 text-sm font-semibold transition-all disabled:opacity-60 ${
                    isPopular
                      ? "bg-gradient-to-r from-primary to-accent text-white shadow-md shadow-primary/20 hover:brightness-110"
                      : "bg-foreground text-background hover:bg-foreground/90"
                  }`}
                >
                  {subscribingSlug === plan.slug
                    ? "Starting checkout…"
                    : `Get ${plan.name}`}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* EXTRA CREDIT PACKS TAB */}
      {activeTab === "credits" && (
        <div className="flex flex-col gap-6">
          <div className="rounded-2xl border border-border bg-surface/50 p-6 backdrop-blur-md">
            <h3 className="font-serif text-xl font-bold text-foreground">
              Recharge Astro Credits
            </h3>
            <p className="mt-1 text-sm text-foreground/70">
              Astro Credits power your conversations with Barista AI and in-depth
              predictive reports. Top up your wallet anytime without changing
              your active subscription plan.
            </p>
          </div>

          <div className="grid gap-6 sm:grid-cols-3">
            {creditPacks.length === 0 ? (
              <p className="text-sm text-foreground/60">
                Loading credit packs...
              </p>
            ) : (
              creditPacks.map((pack) => {
                const totalCredits = pack.credits + pack.bonus;
                const isTopTier = pack.credits >= 1000;

                return (
                  <div
                    key={pack.id}
                    className={`relative flex flex-col justify-between rounded-2xl p-6 backdrop-blur-md transition-all ${
                      isTopTier
                        ? "border-2 border-accent bg-gradient-to-b from-surface to-surface/80 shadow-md"
                        : "border border-border bg-surface/60 hover:border-accent/50"
                    }`}
                  >
                    {pack.bonus > 0 && (
                      <div className="absolute -top-3 right-4 rounded-full bg-accent px-2.5 py-0.5 text-[10px] font-bold uppercase text-white shadow-sm">
                        +{pack.bonus} Free Bonus
                      </div>
                    )}

                    <div className="flex flex-col gap-3">
                      <div className="flex items-center gap-2">
                        <span className="text-2xl">🪙</span>
                        <div>
                          <h4 className="font-serif text-xl font-bold text-foreground">
                            {pack.label || `${totalCredits} Credits`}
                          </h4>
                          <p className="text-xs text-foreground/60">
                            {pack.credits} base
                            {pack.bonus > 0 ? ` + ${pack.bonus} bonus` : ""}
                          </p>
                        </div>
                      </div>

                      <div className="my-2">
                        <p className="font-serif text-3xl font-bold text-foreground">
                          ₹{pack.price_in_rupees.toLocaleString("en-IN")}
                        </p>
                      </div>

                      <p className="text-xs text-foreground/70">
                        Never expires. Usable across all AI chat sessions and
                        astrological dossier generation.
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={buyingPackId === pack.id}
                      onClick={() => handleBuyPack(pack.id)}
                      className="mt-6 w-full rounded-xl bg-gradient-to-r from-accent to-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:brightness-110 disabled:opacity-60"
                    >
                      {buyingPackId === pack.id
                        ? "Starting checkout…"
                        : `Buy ${totalCredits} Credits`}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
