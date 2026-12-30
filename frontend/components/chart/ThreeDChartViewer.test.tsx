/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ThreeDChartViewer } from "@/components/chart/ThreeDChartViewer";
import type { ChartData } from "@/types/chart";

// Mock next/navigation
const mockPush = jest.fn();
jest.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
  }),
}));

// Mock the 3D Canvas component to avoid WebGL context requirements in JSDOM
jest.mock("@/components/chart/CelestialAstrolabeScene", () => {
  return function MockCelestialAstrolabeScene({
    onSelectPlanet,
    chart,
  }: {
    onSelectPlanet: (p: ChartData["planets"][number]) => void;
    chart: ChartData;
  }) {
    return (
      <div data-testid="mock-3d-scene">
        <button
          type="button"
          data-testid="mock-select-sun-btn"
          onClick={() => onSelectPlanet(chart.planets[0])}
        >
          Select Sun
        </button>
      </div>
    );
  };
});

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
      planet_id: 1,
      name: "Moon",
      longitude: 120.5,
      sign_index: 4,
      sign_name: "Leo",
      degree_in_sign: 0.5,
      nakshatra_index: 9,
      nakshatra_name: "Magha",
      pada: 1,
      retrograde: false,
      speed: 12.5,
      dignity: "own",
      house_number: 4,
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

describe("ThreeDChartViewer", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders loading state while checking access", () => {
    // Hang the fetch promise
    global.fetch = jest.fn(() => new Promise(() => {})) as jest.Mock;

    render(<ThreeDChartViewer chart={mockChart} kundliId="k-1" />);

    expect(screen.getByText(/Verifying Celestial Astrolabe Access/i)).toBeInTheDocument();
  });

  it("renders locked gate and upsell options when user has no access", async () => {
    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        hasAccess: false,
        expiresAt: null,
        priceInRupees: 499,
        durationDays: 180,
        isPremium: false,
      }),
    });

    render(<ThreeDChartViewer chart={mockChart} kundliId="k-1" />);

    await waitFor(() => {
      expect(screen.getByTestId("three-d-locked-gate")).toBeInTheDocument();
    });

    expect(screen.getByText(/Unlock This Chart/i)).toBeInTheDocument();
    expect(screen.getAllByText(/499/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/\/ 180 days/i)).toBeInTheDocument();

    const unlockBtn = screen.getByTestId("three-d-unlock-button");
    expect(unlockBtn).toHaveTextContent("Unlock (₹499)");

    const premiumLink = screen.getByTestId("three-d-premium-upsell-link");
    expect(premiumLink).toHaveAttribute("href", "/pricing");
  });

  it("triggers purchase API and navigates to checkout on unlock click", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          hasAccess: false,
          priceInRupees: 499,
          durationDays: 180,
          isPremium: false,
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: "pay-123",
          redirect_url: "/checkout/pay-123",
        }),
      });

    render(<ThreeDChartViewer chart={mockChart} kundliId="k-1" />);

    await waitFor(() => {
      expect(screen.getByTestId("three-d-unlock-button")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId("three-d-unlock-button"));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        "/api/three-d-chart/purchase/k-1",
        expect.objectContaining({ method: "POST" }),
      );
      expect(mockPush).toHaveBeenCalledWith("/checkout/pay-123");
    });
  });

  it("renders unlocked 3D viewer when user has access", async () => {
    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        hasAccess: true,
        expiresAt: new Date(Date.now() + 100 * 24 * 60 * 60 * 1000).toISOString(),
        priceInRupees: 499,
        durationDays: 180,
        isPremium: true,
      }),
    });

    render(<ThreeDChartViewer chart={mockChart} kundliId="k-1" />);

    await waitFor(() => {
      expect(screen.getByTestId("three-d-unlocked-viewer")).toBeInTheDocument();
    });

    expect(screen.getByTestId("toggle-house-rays")).toBeInTheDocument();
    expect(screen.getByTestId("toggle-orbits")).toBeInTheDocument();
    expect(screen.getByText(/Select a Planet/i)).toBeInTheDocument();
  });

  it("displays planet details when a planet is selected", async () => {
    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        hasAccess: true,
        expiresAt: null,
        priceInRupees: 499,
        durationDays: 180,
        isPremium: true,
      }),
    });

    render(<ThreeDChartViewer chart={mockChart} kundliId="k-1" />);

    await waitFor(() => {
      expect(screen.getByTestId("mock-select-sun-btn")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId("mock-select-sun-btn"));

    expect(screen.getByTestId("planet-details-panel")).toBeInTheDocument();
    expect(screen.getByText("Taurus")).toBeInTheDocument();
    expect(screen.getByText("15.25°")).toBeInTheDocument();
    expect(screen.getByText("House 1")).toBeInTheDocument();
    expect(screen.getByText("Rohini")).toBeInTheDocument();
    expect(screen.getByText(/Pada 2/i)).toBeInTheDocument();

    // Close button deselects planet
    fireEvent.click(screen.getByTestId("deselect-planet"));
    expect(screen.queryByTestId("planet-details-panel")).not.toBeInTheDocument();
  });
});
