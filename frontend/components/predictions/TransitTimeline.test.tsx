/**
 * @jest-environment jsdom
 *
 * TASK-005 tests: transit category filter tabs (client-side, no extra
 * round trip) and the dedicated Sade Sati / Dhaiya card showing phase,
 * window dates, severity, and the artisanal coffee remedy.
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";

import { TransitTimeline } from "./TransitTimeline";
import { PredictionOutput } from "./PredictionOutput";
import type { IngressEvent, PredictionData, SadeSatiAnalysis } from "@/hooks/usePrediction";

const INGRESSES: IngressEvent[] = [
  { planet: "Saturn", from_sign: "Aquarius", to_sign: "Pisces", date: "2025-03-29", category: "career" },
  { planet: "Jupiter", from_sign: "Taurus", to_sign: "Gemini", date: "2025-05-14", category: "relationships" },
  { planet: "Rahu", from_sign: "Pisces", to_sign: "Aquarius", date: "2025-05-29", category: "health" },
  { planet: "Ketu", from_sign: "Virgo", to_sign: "Leo", date: "2025-05-29", category: "health" },
];

describe("TransitTimeline category filter tabs (TASK-005)", () => {
  it("renders all four filter tabs and every event by default", () => {
    render(<TransitTimeline ingresses={INGRESSES} />);
    for (const option of ["all", "career", "relationships", "health"]) {
      expect(screen.getByRole("tab", { name: option.charAt(0).toUpperCase() + option.slice(1) })).toBeInTheDocument();
    }
    expect(screen.getAllByTestId("transit-event")).toHaveLength(4);
  });

  it("narrows to career events when the Career tab is selected", () => {
    render(<TransitTimeline ingresses={INGRESSES} />);
    fireEvent.click(screen.getByRole("tab", { name: "Career" }));
    const events = screen.getAllByTestId("transit-event");
    expect(events).toHaveLength(1);
    expect(events[0]).toHaveTextContent("Saturn");
  });

  it("narrows to health events (Rahu + Ketu) and back to all", () => {
    render(<TransitTimeline ingresses={INGRESSES} />);
    fireEvent.click(screen.getByRole("tab", { name: "Health" }));
    expect(screen.getAllByTestId("transit-event")).toHaveLength(2);
    fireEvent.click(screen.getByRole("tab", { name: "All" }));
    expect(screen.getAllByTestId("transit-event")).toHaveLength(4);
  });

  it("shows per-category empty copy when no event matches", () => {
    render(<TransitTimeline ingresses={INGRESSES.filter((e) => e.category !== "relationships")} />);
    fireEvent.click(screen.getByRole("tab", { name: "Relationships" }));
    expect(screen.getByText(/No relationships transits/)).toBeInTheDocument();
    expect(screen.queryByTestId("transit-timeline")).not.toBeInTheDocument();
  });
});

const SADE_SATI_ACTIVE: SadeSatiAnalysis = {
  status: "sade_sati",
  phase: "Peak Phase (1st from Moon)",
  house_from_moon: 1,
  narrative: "Saturn is transiting over your natal Moon sign.",
  phase_key: "sade_sati_peak",
  phase_number: 2,
  severity: 3,
  moon_sign: "Pisces",
  saturn_sign: "Pisces",
  start_date: "2025-03-30",
  end_date: "2027-06-03",
  remedy: {
    brew_method: "Traditional South Indian filter kaapi, frothed slow",
    bean_origin: "Chikmagalur, India — washed Arabica",
    mineral_note: "Jaggery instead of refined sugar for steadier energy",
  },
};

function makeResult(sadeSati?: SadeSatiAnalysis | null): PredictionData {
  return {
    kundli_id: "k-1",
    category: "career",
    narrative: "A year of expansion.",
    ingresses: INGRESSES,
    highlights: ["Growth"],
    engine: "free_lite",
    free_questions_remaining: 4,
    token_balance: 8,
    sade_sati: sadeSati,
  };
}

describe("Sade Sati / Dhaiya card (TASK-005)", () => {
  it("renders only when the analysis is present", () => {
    const { container } = render(<PredictionOutput result={makeResult(null)} />);
    expect(container.querySelector('[data-testid="sade-sati-remedy"]')).not.toBeInTheDocument();
  });

  it("shows phase, window dates, severity, and the coffee remedy when active", () => {
    render(<PredictionOutput result={makeResult(SADE_SATI_ACTIVE)} />);
    expect(screen.getByText("Active Sade Sati Transit (7.5 Years)")).toBeInTheDocument();
    expect(screen.getByText("2025-03-30 → 2027-06-03")).toBeInTheDocument();
    expect(screen.getByText(/severity/)).toBeInTheDocument();
    const remedy = screen.getByTestId("sade-sati-remedy");
    expect(remedy).toHaveTextContent("Traditional South Indian filter kaapi");
    expect(remedy).toHaveTextContent("Chikmagalur, India — washed Arabica");
    expect(remedy).toHaveTextContent("Jaggery instead of refined sugar");
  });

  it("renders a neutral analysis without window or remedy", () => {
    const neutral: SadeSatiAnalysis = {
      status: "neutral",
      phase: "Inactive",
      house_from_moon: 5,
      narrative: "You are free from both Sade Sati and Dhaiya.",
    };
    render(<PredictionOutput result={makeResult(neutral)} />);
    expect(screen.getByText("Sade Sati & Dhaiya Inactive")).toBeInTheDocument();
    expect(screen.queryByTestId("sade-sati-remedy")).not.toBeInTheDocument();
  });
});
