import { PricingCards } from "@/components/subscription/PricingCards";
import { SectionHeading } from "@/components/ui/SectionHeading";

/**
 * Public pricing page (plan.md Task 21) — not behind `middleware.ts`'s
 * `/dashboard` or `/admin` auth guard, so it's reachable without signing
 * in first.
 */
export default function PricingPage() {
  return (
    <div className="flex min-h-screen flex-col gap-8 p-8">
      <SectionHeading
        title="Pricing"
        subtitle="Choose the plan that fits how deep you want to go with your charts."
      />

      <PricingCards />
    </div>
  );
}
