/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

import type { MoonCycleData } from "@/hooks/useMoonCycle";

const useMoonCycleMock = jest.fn();

jest.mock("@/hooks/useMoonCycle", () => ({
  useMoonCycle: () => useMoonCycleMock(),
}));

import { MoonCycleCard, daysUntil } from "@/components/dashboard/MoonCycleCard";

const mockMoonCycle: MoonCycleData = {
  date: "2026-09-21T00:00:00Z",
  current_phase: {
    phase_name: "Waning Gibbous",
    illumination_percent: 84.2,
    age_days: 19.6,
    paksha: "Krishna",
    sign: "Gemini",
    nakshatra: "Punarvasu",
    nakshatra_pada: 2,
  },
  upcoming_phases: [
    {
      phase_name: "Last Quarter",
      exact_timestamp: "2026-09-24T10:00:00Z",
      sign: "Cancer",
      ritual_note: "Release Brew — a slow-drip letting-go ritual.",
    },
    {
      phase_name: "New Moon",
      exact_timestamp: "2026-10-01T03:00:00Z",
      sign: "Virgo",
      ritual_note: "Gentle Reflection Brew — a soft pour-over for quiet intention-setting.",
    },
    {
      phase_name: "First Quarter",
      exact_timestamp: "2026-10-08T15:00:00Z",
      sign: "Sagittarius",
      ritual_note: "Momentum Brew — a bold espresso for taking action.",
    },
    {
      phase_name: "Full Moon",
      exact_timestamp: "2026-10-16T20:00:00Z",
      sign: "Aries",
      ritual_note: "Illumination Brew — a bright cold brew for culmination.",
    },
  ],
};

describe("daysUntil", () => {
  it("returns 0 for a timestamp that is exactly now", () => {
    const now = new Date("2026-09-21T12:00:00Z");
    expect(daysUntil("2026-09-21T12:00:00Z", now)).toBe(0);
  });

  it("returns 1 for a timestamp exactly one day away", () => {
    const now = new Date("2026-09-21T12:00:00Z");
    expect(daysUntil("2026-09-22T12:00:00Z", now)).toBe(1);
  });

  it("returns more than 7 for a timestamp far in the future", () => {
    const now = new Date("2026-09-21T12:00:00Z");
    expect(daysUntil("2026-10-05T12:00:00Z", now)).toBeGreaterThan(7);
  });

  it("clamps to 0 for a timestamp already in the past", () => {
    const now = new Date("2026-09-21T12:00:00Z");
    expect(daysUntil("2026-09-01T12:00:00Z", now)).toBe(0);
  });

  it("returns 0 for an invalid timestamp", () => {
    expect(daysUntil("not-a-date")).toBe(0);
  });
});

describe("MoonCycleCard", () => {
  beforeEach(() => {
    useMoonCycleMock.mockReset();
  });

  it("renders a loading state", () => {
    useMoonCycleMock.mockReturnValue({ moonCycle: null, loading: true, error: null });
    render(<MoonCycleCard />);
    expect(screen.getByTestId("moon-cycle-card-loading")).toBeInTheDocument();
  });

  it("renders an error state", () => {
    useMoonCycleMock.mockReturnValue({
      moonCycle: null,
      loading: false,
      error: "Failed to load the Moon cycle. Please try again.",
    });
    render(<MoonCycleCard />);
    const errorCard = screen.getByTestId("moon-cycle-card-error");
    expect(errorCard).toHaveTextContent("Failed to load the Moon cycle. Please try again.");
  });

  it("renders the current phase and four upcoming phases on success", () => {
    useMoonCycleMock.mockReturnValue({
      moonCycle: mockMoonCycle,
      loading: false,
      error: null,
    });
    render(<MoonCycleCard />);

    const card = screen.getByTestId("moon-cycle-card");
    expect(card).toHaveTextContent("Waning Gibbous");
    expect(screen.getByTestId("moon-illumination-badge")).toHaveTextContent("84% Illuminated");
    expect(card).toHaveTextContent("Krishna Paksha");
    expect(card).toHaveTextContent("Gemini");
    expect(card).toHaveTextContent("Punarvasu");

    const upcomingTiles = screen.getAllByTestId("moon-upcoming-phase");
    expect(upcomingTiles).toHaveLength(4);

    expect(card).toHaveTextContent("Last Quarter");
    expect(card).toHaveTextContent("New Moon");
    expect(card).toHaveTextContent("First Quarter");
    expect(card).toHaveTextContent("Full Moon");

    const countdowns = screen.getAllByTestId("moon-countdown");
    expect(countdowns.length).toBe(4);
  });
});
