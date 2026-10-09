/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

const useDailyBrewMock = jest.fn();
const usePanchangMock = jest.fn();

jest.mock("@/hooks/useDailyBrew", () => ({ useDailyBrew: () => useDailyBrewMock() }));
jest.mock("@/hooks/usePanchang", () => ({ usePanchang: () => usePanchangMock() }));
jest.mock("@/components/daily-brew/BrewRitualCard", () => ({ BrewRitualCard: () => null }));

import { DailyBrewView } from "./DailyBrewView";

const brew = {
  kundli_id: "k1",
  generated_at: "2026-10-09T00:00:00Z",
  sun_sign: "Leo",
  roast_archetype: "Solar Velvet Espresso",
  flavor_notes: ["cocoa"],
  moon_sign: "Taurus",
  energy_weather: "Steady",
  mahadasha_lord: "Jupiter",
  antardasha_lord: "Saturn",
  planetary_governor: "Saturn governs",
  current_hora_planet: "Sun",
  current_hora_start: "2026-10-09T08:00:00Z",
  current_hora_end: "2026-10-09T09:00:00Z",
  hora_is_day: true,
  hora_fallback: false,
  auspicious_planet: "Jupiter",
  auspicious_window_start: "2026-10-09T10:00:00Z",
  auspicious_window_end: "2026-10-09T11:00:00Z",
  auspicious_window_is_current: false,
};

const panchang = {
  kundli_id: "k1",
  date: "2026-10-09T00:00:00Z",
  tithi: "Shukla Panchami",
  tithi_num: 5,
  nakshatra: "Rohini",
  nakshatra_num: 4,
  yoga: "Siddhi",
  yoga_num: 21,
  current_hora: "Sun",
  hora_start: "2026-10-09T08:00:00Z",
  hora_end: "2026-10-09T09:00:00Z",
  energy_barometers: { focus: 50, creativity: 50, serenity: 50, vitality: 50 },
};

describe("DailyBrewView (BUG-016 partial rendering)", () => {
  it("renders the brew and an inline panchang error when only the panchang fetch fails", () => {
    useDailyBrewMock.mockReturnValue({ brew, loading: false, error: null });
    usePanchangMock.mockReturnValue({
      panchang: null,
      loading: false,
      error: "Failed to load cosmic panchang. Please try again.",
    });
    render(<DailyBrewView kundliId="k1" />);

    expect(screen.getByTestId("auspicious-hour-callout")).toBeInTheDocument();
    expect(screen.getByTestId("panchang-unavailable")).toHaveTextContent(
      "Failed to load cosmic panchang",
    );
  });

  it("renders everything when both fetches succeed", () => {
    useDailyBrewMock.mockReturnValue({ brew, loading: false, error: null });
    usePanchangMock.mockReturnValue({ panchang, loading: false, error: null });
    render(<DailyBrewView kundliId="k1" />);

    expect(screen.getByText("Shukla Panchami")).toBeInTheDocument();
    expect(screen.queryByTestId("panchang-unavailable")).toBeNull();
  });

  it("shows only the brew error (no partial content) when the brew fetch fails", () => {
    useDailyBrewMock.mockReturnValue({ brew: null, loading: false, error: "Failed to load your daily brew." });
    usePanchangMock.mockReturnValue({ panchang, loading: false, error: null });
    render(<DailyBrewView kundliId="k1" />);

    expect(screen.getByText("Failed to load your daily brew.")).toBeInTheDocument();
    expect(screen.queryByText("Shukla Panchami")).toBeNull();
  });
});
