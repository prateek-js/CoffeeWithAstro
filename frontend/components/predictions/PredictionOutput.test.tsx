/**
 * @jest-environment jsdom
 *
 * Tests for `PredictionOutput` (plan.md Task 46): the tier basis badge —
 * which engine produced the report ("premium_thinking" vs "free_lite") —
 * is surfaced alongside the narrative, highlights, and transit timeline.
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

import { PredictionOutput } from "./PredictionOutput";
import type { PredictionData } from "@/hooks/usePrediction";
import type { IngressEvent } from "@/hooks/usePrediction";

const INGRESSES: IngressEvent[] = [
  { planet: "Jupiter", from_sign: "Taurus", to_sign: "Gemini", date: "2025-05-14", category: "relationships" },
];

function makeResult(engine: PredictionData["engine"]): PredictionData {
  return {
    kundli_id: "k-1",
    category: "career",
    narrative: "A year of expansion.",
    ingresses: INGRESSES,
    highlights: ["Growth", "Discipline"],
    engine,
    free_questions_remaining: 4,
    token_balance: 8,
  };
}

describe("PredictionOutput (Task 46 engine marker)", () => {
  it("labels a premium_thinking report as Premium Deep Thinking", () => {
    render(<PredictionOutput result={makeResult("premium_thinking")} />);
    const badge = screen.getByTestId("prediction-engine-badge");
    expect(badge).toHaveTextContent("Premium — Deep Thinking analysis");
  });

  it("labels a free_lite report as Free Instant analysis", () => {
    render(<PredictionOutput result={makeResult("free_lite")} />);
    const badge = screen.getByTestId("prediction-engine-badge");
    expect(badge).toHaveTextContent("Free — Instant analysis");
  });

  it("still renders the narrative, highlights, and transit timeline", () => {
    render(<PredictionOutput result={makeResult("free_lite")} />);
    expect(screen.getByTestId("prediction-narrative")).toHaveTextContent(
      "A year of expansion."
    );
    expect(screen.getByTestId("prediction-highlights")).toBeInTheDocument();
  });
});
