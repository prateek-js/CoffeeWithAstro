/**
 * Shared sentiment presentation helpers for the mobile app (Task 23),
 * mirroring `frontend/lib/sentiment.ts` (Task 16) — same
 * positive/negative/neutral labels and color mapping, expressed as RN style
 * values (hex colors) instead of Tailwind classes, since RN has no
 * className/CSS to reuse. `ResultCard` is the only current consumer.
 */
import type { Sentiment } from "@/types/evaluate";

export const SENTIMENT_LABEL: Record<Sentiment, string> = {
  positive: "Positive",
  negative: "Negative",
  neutral: "Neutral",
};

export const SENTIMENT_COLORS: Record<Sentiment, { background: string; text: string }> = {
  positive: { background: "#dcfce7", text: "#166534" },
  negative: { background: "#fee2e2", text: "#991b1b" },
  neutral: { background: "#f3f4f6", text: "#374151" },
};
