import { DesignSystemReference } from "@/components/chrome/DesignSystemModal";

/**
 * Standalone Design System reference page (plan.md Task 36).
 *
 * Not under `/dashboard` or `/admin`, so `middleware.ts`'s route guard does
 * not require a session to view it — this is a static reference of the
 * live theme tokens, not user data, so no auth is needed.
 *
 * Renders the same `DesignSystemReference` content also used by
 * `DesignSystemModal` (opened from the dashboard nav), so the "page" and
 * "modal" halves of the acceptance criterion share one implementation
 * rather than two divergent copies of the token-rendering logic.
 */
export default function DesignSystemPage() {
  return (
    <div className="mx-auto max-w-6xl p-8">
      <DesignSystemReference />
    </div>
  );
}
