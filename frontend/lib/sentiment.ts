/**
 * Shared sentiment presentation helpers for rule cards and matched-rule
 * displays (Task 16): `RuleCard` (rules list) and `ResultsView` (evaluation
 * results) both need the identical positive/negative/neutral label + color
 * indicator, so it lives here once rather than being duplicated in both
 * components.
 *
 * `sentimentBadgeVariant` (plan.md Task 26) replaces the previous
 * `sentimentBadgeClass`, which returned a hardcoded Tailwind
 * green-100/red-100/gray-100 (+ dark: pair) className string per sentiment.
 * Those literal palette classes don't track Task 25's 4-theme switcher —
 * mapping to `components/ui/Badge`'s token-backed variants instead means
 * every sentiment pill re-colors along with the rest of the page when the
 * active theme changes. `SENTIMENT_LABEL` is unchanged and still consumed
 * as-is by `app/admin/rules/page.tsx` (out of this task's scope).
 */
import type { BadgeVariant } from "@/components/ui/Badge";
import type { Sentiment } from "@/types/rule-builder";

export const SENTIMENT_LABEL: Record<Sentiment, string> = {
  positive: "Positive",
  negative: "Negative",
  neutral: "Neutral",
};

const SENTIMENT_BADGE_VARIANT: Record<Sentiment, BadgeVariant> = {
  positive: "success",
  negative: "danger",
  neutral: "neutral",
};

export function sentimentBadgeVariant(sentiment: Sentiment): BadgeVariant {
  return SENTIMENT_BADGE_VARIANT[sentiment];
}
