import { PricingCards } from "@/components/subscription/PricingCards";

/**
 * Public pricing page (plan.md Task 21) — not behind `middleware.ts`'s
 * `/dashboard` or `/admin` auth guard, so it's reachable without signing
 * in first.
 */
export default function PricingPage() {
  return (
    <div className="flex min-h-screen flex-col gap-8 p-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">Pricing</h1>
        <p className="text-sm text-foreground/70">
          Choose the plan that fits how deep you want to go with your
          charts.
        </p>
      </div>

      <PricingCards />
    </div>
  );
}
