"use client";

import { useState } from "react";

/**
 * Shared Free/Premium plan comparison, rendered by both `/pricing`
 * (public marketing page) and `/dashboard/upgrade` (shown to a signed-in
 * free user who hit a subscription gate — plan.md Task 21).
 *
 * The "Upgrade" CTA is a deliberate placeholder: there is no payment
 * gateway integration yet (that's out of scope for this task per
 * plan.md), so clicking it just flips the button to a "Coming soon"
 * label instead of performing any real upgrade action.
 */

interface PlanFeature {
  label: string;
  free: boolean;
  premium: boolean;
}

const FEATURES: PlanFeature[] = [
  { label: "Up to 5 kundlis", free: true, premium: true },
  { label: "Unlimited kundlis", free: false, premium: true },
  { label: "Birth chart, dasha timeline & KP table", free: true, premium: true },
  { label: "Standard prediction rules", free: true, premium: true },
  { label: "Premium admin-curated rules", free: false, premium: true },
  { label: "AI assistant access", free: false, premium: true },
];

export function PricingCards() {
  return (
    <div className="grid gap-6 sm:grid-cols-2">
      <PlanCard
        tier="FREE"
        name="Free"
        price="₹0"
        cadence="forever"
        description="Get started with the essentials."
      />
      <PlanCard
        tier="PREMIUM"
        name="Premium"
        price="₹499"
        cadence="/ month"
        description="Unlock everything CoffeeWithAstro offers."
        highlighted
      />
    </div>
  );
}

interface PlanCardProps {
  tier: "FREE" | "PREMIUM";
  name: string;
  price: string;
  cadence: string;
  description: string;
  highlighted?: boolean;
}

function PlanCard({
  tier,
  name,
  price,
  cadence,
  description,
  highlighted,
}: PlanCardProps) {
  const [upgradeClicked, setUpgradeClicked] = useState(false);

  return (
    <div
      className={`flex flex-col gap-4 rounded-lg border p-6 ${
        highlighted
          ? "border-foreground"
          : "border-black/10 dark:border-white/15"
      }`}
    >
      <div>
        <h3 className="text-xl font-semibold">{name}</h3>
        <p className="text-sm text-foreground/70">{description}</p>
      </div>

      <p className="text-3xl font-bold">
        {price}{" "}
        <span className="text-sm font-normal text-foreground/60">
          {cadence}
        </span>
      </p>

      <ul className="flex flex-col gap-2 text-sm">
        {FEATURES.map((feature) => {
          const included = tier === "FREE" ? feature.free : feature.premium;
          return (
            <li
              key={feature.label}
              className={`flex items-center gap-2 ${
                included ? "" : "text-foreground/40 line-through"
              }`}
            >
              <span aria-hidden="true">{included ? "✓" : "✕"}</span>
              {feature.label}
            </li>
          );
        })}
      </ul>

      {tier === "PREMIUM" ? (
        <button
          type="button"
          onClick={() => setUpgradeClicked(true)}
          disabled={upgradeClicked}
          className="mt-auto rounded bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-60"
        >
          {upgradeClicked ? "Coming soon" : "Upgrade"}
        </button>
      ) : (
        <span className="mt-auto rounded border border-black/15 px-4 py-2 text-center text-sm font-medium text-foreground/60 dark:border-white/20">
          No payment required
        </span>
      )}
    </div>
  );
}
