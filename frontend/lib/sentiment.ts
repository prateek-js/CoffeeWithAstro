/**
 * Shared sentiment presentation helpers for rule cards and matched-rule
 * displays (Task 16): `RuleCard` (rules list) and `ResultsView` (evaluation
 * results) both need the identical positive/negative/neutral label + color
 * indicator, so it lives here once rather than being duplicated in both
 * components.
 */
import type { Sentiment } from "@/types/rule-builder";

export const SENTIMENT_LABEL: Record<Sentiment, string> = {
  positive: "Positive",
  negative: "Negative",
  neutral: "Neutral",
};

const SENTIMENT_BADGE_CLASS: Record<Sentiment, string> = {
  positive:
    "rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800 dark:bg-green-900/40 dark:text-green-300",
  negative:
    "rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800 dark:bg-red-900/40 dark:text-red-300",
  neutral:
    "rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-800 dark:bg-gray-800/40 dark:text-gray-300",
};

export function sentimentBadgeClass(sentiment: Sentiment): string {
  return SENTIMENT_BADGE_CLASS[sentiment];
}
