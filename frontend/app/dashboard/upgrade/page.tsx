import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { PricingCards } from "@/components/subscription/PricingCards";
import { SectionHeading } from "@/components/ui/SectionHeading";

/**
 * Upgrade prompt page (plan.md Task 21) — shown to a signed-in free user
 * who hit the 5-kundli limit (`app/api/kundli/route.ts`'s
 * `kundli_limit_reached` response, Task 20) or attempted to reach
 * premium-only content. `?reason=` selects the explanation copy;
 * unrecognized/missing reasons fall back to a generic upgrade message so
 * this page still works as a direct link (e.g. from `/pricing`'s nav).
 */

const REASON_EXPLANATIONS: Record<string, string> = {
  kundli_limit:
    "You've reached the free-tier limit of 5 kundlis. Upgrade to Premium for unlimited kundlis.",
  premium_content:
    "This feature is only available on the Premium plan. Upgrade to unlock it.",
};

interface UpgradePageProps {
  searchParams: Promise<{ reason?: string }>;
}

export default async function UpgradePage({
  searchParams,
}: UpgradePageProps) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  const { reason } = await searchParams;
  const explanation =
    (reason && REASON_EXPLANATIONS[reason]) ??
    "Upgrade to Premium to unlock more of CoffeeWithAstro.";

  return (
    <div className="flex flex-col gap-8 p-8">
      <div className="flex flex-col gap-3">
        <SectionHeading title="Upgrade to Premium" />
        <p className="rounded border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-200">
          {explanation}
        </p>
      </div>

      <PricingCards />
    </div>
  );
}
