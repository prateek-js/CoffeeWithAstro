/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen, fireEvent } from "@testing-library/react";
import { ChartTabs } from "@/components/chart/ChartTabs";
import type { ChartData } from "@/types/chart";

const mockChart: ChartData = {
  kundli_id: "k-1",
  house_system: "P",
  planets: [
    {
      planet_id: 0,
      name: "Sun",
      longitude: 45.25,
      sign_index: 1,
      sign_name: "Taurus",
      degree_in_sign: 15.25,
      nakshatra_index: 3,
      nakshatra_name: "Rohini",
      pada: 2,
      retrograde: false,
      speed: 0.98,
      dignity: "neutral",
      house_number: 1,
    },
    {
      planet_id: -1,
      name: "Ascendant",
      longitude: 40,
      sign_index: 1,
      sign_name: "Taurus",
      degree_in_sign: 10,
      nakshatra_index: 3,
      nakshatra_name: "Rohini",
      pada: 2,
      retrograde: false,
      speed: 0,
      house_number: 1,
    },
  ],
  house_cusps: {
    cusps: [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330],
    ascendant: 40,
    mc: 130,
    house_system: "P",
    fallback: false,
  },
  divisional_charts: {},
  dashas: { dashas: [] },
  kp_cusps: [],
  kp_planet_sublords: [],
  kp_significators: {},
  chalit: [],
};

const mockTransitChart: ChartData = {
  ...mockChart,
  planets: [
    {
      ...mockChart.planets[1],
    },
  ],
  transit_planets: [
    {
      planet_id: 6,
      name: "Saturn",
      longitude: 45.5,
      sign_index: 1,
      sign_name: "Taurus",
      degree_in_sign: 15.5,
      nakshatra_index: 3,
      nakshatra_name: "Rohini",
      pada: 2,
      retrograde: true,
      speed: -0.05,
    },
  ],
};

jest.mock("@/hooks/useChart", () => ({
  useChart: () => ({
    chart: mockChart,
    loading: false,
    error: null,
    houseSystem: "P",
    setHouseSystem: jest.fn(),
  }),
}));

jest.mock("@/hooks/useTransitChart", () => ({
  useTransitChart: () => ({
    chart: mockTransitChart,
    loading: false,
    error: null,
    transitDate: "2026-09-30",
  }),
}));

jest.mock("@/components/chart/ThreeDChartViewer", () => ({
  ThreeDChartViewer: () => <div data-testid="mock-three-d-viewer">3D Celestial Viewer</div>,
}));

// TASK-039: the Navatara tab is governed by a runtime feature flag.
let mockNavataraAccess = "available";
jest.mock("@/components/feature-flags/FeatureFlagsProvider", () => ({
  useFeature: () => ({ access: mockNavataraAccess, mode: null }),
}));

describe("ChartTabs", () => {
  beforeEach(() => {
    mockNavataraAccess = "available";
  });

  it("renders all chart tabs including 3D Celestial (TASK-016)", () => {
    render(<ChartTabs kundliId="k-1" />);

    expect(screen.getByTestId("chart-tab-north")).toBeInTheDocument();
    expect(screen.getByTestId("chart-tab-south")).toBeInTheDocument();
    expect(screen.getByTestId("chart-tab-divisional")).toBeInTheDocument();
    expect(screen.getByTestId("chart-tab-transit")).toBeInTheDocument();
    expect(screen.getByTestId("chart-tab-moonTransit")).toBeInTheDocument();
    expect(screen.getByTestId("chart-tab-moonTransit")).toHaveTextContent("Moon Transit");
    expect(screen.getByTestId("chart-tab-dasha")).toBeInTheDocument();
    expect(screen.getByTestId("chart-tab-kp")).toBeInTheDocument();
    expect(screen.getByTestId("chart-tab-threeD")).toBeInTheDocument();
    expect(screen.getByTestId("chart-tab-threeD")).toHaveTextContent("3D Celestial");
  });

  it("opens and closes the expanded chart modal when the Expand button is clicked", () => {
    render(<ChartTabs kundliId="k-1" />);

    const expandBtn = screen.getByTestId("expand-chart-button");
    expect(expandBtn).toBeInTheDocument();

    fireEvent.click(expandBtn);
    expect(screen.getByRole("dialog", { name: "North Indian Birth Chart" })).toBeInTheDocument();

    const closeBtn = screen.getByTestId("close-expanded-chart");
    fireEvent.click(closeBtn);
    expect(screen.queryByRole("dialog", { name: "North Indian Birth Chart" })).not.toBeInTheDocument();
  });

  it("switches to the Transit tab and shows today's transit positions with date + legend (TASK-034)", () => {
    render(<ChartTabs kundliId="k-1" />);

    const transitTab = screen.getByTestId("chart-tab-transit");
    fireEvent.click(transitTab);
    expect(transitTab).toHaveAttribute("aria-selected", "true");

    // Header shows the fetched snapshot date.
    expect(screen.getByText("2026-09-30")).toBeInTheDocument();
    // Legend distinguishes natal vs transit markers.
    expect(screen.getByTestId("transit-legend-swatch")).toBeInTheDocument();
    // The side panel lists each transit planet with natal-house placement.
    expect(screen.getByTestId("transit-planet-Saturn")).toHaveTextContent(
      "House 1",
    );
    expect(screen.getByTestId("transit-planet-Saturn")).toHaveTextContent(
      "Retrograde",
    );
  });

  it("switches to 3D Celestial view and renders ThreeDChartViewer when tab is clicked", () => {
    render(<ChartTabs kundliId="k-1" />);

    const threeDTab = screen.getByTestId("chart-tab-threeD");
    fireEvent.click(threeDTab);

    expect(threeDTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("mock-three-d-viewer")).toBeInTheDocument();
  });

  it("shows a human-readable reason for each aspect's benefic/malefic nature in the Bhava Inspector", () => {
    render(<ChartTabs kundliId="k-1" />);

    // Sun occupies house 1 and casts its 7th aspect onto house 7.
    fireEvent.click(screen.getByTestId("north-house-1"));

    const aspectRow = screen.getByTestId("drishti-1-Sun-7th");
    expect(aspectRow).toHaveTextContent("Sun");
    expect(aspectRow).toHaveTextContent("7th aspect on House 7");
    expect(aspectRow).toHaveTextContent("Natural malefic");
  });
  it("rotates the North chart so a chosen house becomes the Lagna (Bhava chart)", () => {
    render(<ChartTabs kundliId="k-1" />);

    // Natal: Taurus lagna -> house 1 is labelled sign 2.
    expect(screen.getByTestId("north-house-1")).toHaveTextContent("2");

    fireEvent.change(screen.getByTestId("lagna-house-select"), { target: { value: "7" } });

    // House 7 (Scorpio) is now house 1 -> sign 8; the Sun (natal H1) is now in house 7.
    expect(screen.getByTestId("north-house-1")).toHaveTextContent("8");
    expect(screen.getByTestId("north-house-7")).toHaveTextContent("Su");

    fireEvent.click(screen.getByTestId("lagna-house-select-reset"));
    expect(screen.getByTestId("north-house-1")).toHaveTextContent("2");
    expect(screen.queryByTestId("lagna-house-select-reset")).not.toBeInTheDocument();
  });

  it("clears the selected house when the Lagna rotation changes", () => {
    render(<ChartTabs kundliId="k-1" />);

    fireEvent.click(screen.getByTestId("north-house-1"));
    expect(screen.getByText("Bhava Inspector")).toBeInTheDocument();

    fireEvent.change(screen.getByTestId("lagna-house-select"), { target: { value: "4" } });
    expect(screen.queryByText("Bhava Inspector")).not.toBeInTheDocument();
  });

  it("keeps the rotation when switching to the South Indian chart", () => {
    render(<ChartTabs kundliId="k-1" />);

    fireEvent.change(screen.getByTestId("lagna-house-select"), { target: { value: "7" } });
    fireEvent.click(screen.getByTestId("chart-tab-south"));

    // Scorpio (sign 7) is now house 1 and carries the lagna marker.
    expect(screen.getByTestId("south-house-label-7")).toHaveTextContent("1");
    expect(screen.getAllByTestId("south-lagna-marker")).toHaveLength(1);
  });

  describe("Navatara feature flag (TASK-039)", () => {
    it("shows the Navatara tab and its report when available", () => {
      render(<ChartTabs kundliId="k-1" />);
      expect(screen.getByTestId("chart-tab-navatara")).toHaveTextContent("Navatara");
      expect(screen.getByTestId("chart-tab-navatara")).not.toHaveTextContent("🔒");

      fireEvent.click(screen.getByTestId("chart-tab-navatara"));
      expect(screen.queryByTestId("feature-locked-navatara_report")).not.toBeInTheDocument();
      expect(screen.queryByTestId("feature-disabled-navatara_report")).not.toBeInTheDocument();
    });

    it.each(["hidden", "pending"])("drops the Navatara tab when access is %s", (access) => {
      mockNavataraAccess = access;
      render(<ChartTabs kundliId="k-1" />);
      expect(screen.queryByTestId("chart-tab-navatara")).not.toBeInTheDocument();
      expect(screen.getByTestId("chart-tab-dasha")).toBeInTheDocument();
    });

    it("marks the tab locked and shows an upgrade prompt for non-premium users", () => {
      mockNavataraAccess = "locked";
      render(<ChartTabs kundliId="k-1" />);
      expect(screen.getByTestId("chart-tab-navatara")).toHaveTextContent("Navatara 🔒");

      fireEvent.click(screen.getByTestId("chart-tab-navatara"));
      expect(screen.getByTestId("feature-locked-navatara_report")).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "See Premium plans" })).toHaveAttribute("href", "/dashboard/upgrade");
    });

    it("keeps the tab but shows an unavailable notice when disabled", () => {
      mockNavataraAccess = "disabled";
      render(<ChartTabs kundliId="k-1" />);
      fireEvent.click(screen.getByTestId("chart-tab-navatara"));
      expect(screen.getByTestId("feature-disabled-navatara_report")).toHaveTextContent("temporarily unavailable");
    });

    it("falls back to the North chart if the open tab gets hidden", () => {
      const { rerender } = render(<ChartTabs kundliId="k-1" />);
      fireEvent.click(screen.getByTestId("chart-tab-navatara"));
      expect(screen.queryByTestId("north-house-1")).not.toBeInTheDocument();

      mockNavataraAccess = "hidden";
      rerender(<ChartTabs kundliId="k-1" />);
      expect(screen.queryByTestId("chart-tab-navatara")).not.toBeInTheDocument();
      expect(screen.getByTestId("north-house-1")).toBeInTheDocument();
    });
  });
});
