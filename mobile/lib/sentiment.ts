/**
 * Shared sentiment presentation helpers for the mobile app (Task 23),
 * mirroring `frontend/lib/sentiment.ts` (Task 16) — same
 * positive/negative/neutral labels and color mapping, expressed as theme-backed
 * `Badge` variants instead of Tailwind classes, since RN has no
 * className/CSS to reuse. `ResultCard` is the only current consumer.
 */
import type { Sentiment } from "@/types/evaluate";

export const SENTIMENT_LABEL: Record<Sentiment, string> = {
  positive: "Positive",
  negative: "Negative",
  neutral: "Neutral",
};

/** Theme-token `Badge` variant per sentiment (no hardcoded hex). */
export const SENTIMENT_BADGE_VARIANT: Record<Sentiment, "success" | "danger" | "neutral"> = {
  positive: "success",
  negative: "danger",
  neutral: "neutral",
};
