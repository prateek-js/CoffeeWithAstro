/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

import type { TransitSnapshot } from "@/lib/transit-snapshot";

const useTransitSnapshotMock = jest.fn();
let mockAccess = "available";

jest.mock("@/hooks/useTransitSnapshot", () => ({
  useTransitSnapshot: (options: unknown) => useTransitSnapshotMock(options),
}));
jest.mock("@/components/feature-flags/FeatureFlagsProvider", () => ({
  useFeature: () => ({ access: mockAccess, mode: null }),
}));

import { CosmicSky } from "./CosmicSky";

const SNAPSHOT: TransitSnapshot = {
  timestamp: 0,
  baselines: { lagnaSignIndex: 0, moonSignIndex: 0, lagnaDegree: 5, moonDegree: 5 },
  dasha: { maha: null, antar: null },
  transits: {
    moon: {
      signIndex: 1,
      houseFromLagna: 2,
      houseFromMoon: 7,
      isRetrograde: false,
      longitude: 40,
      degreeInSign: 10,
      bavScore: null,
      vedha: { isBlocked: false, vedhaHouse: null, blockedBy: [] },
      dashaRole: null,
    },
  },
};

describe("CosmicSky (BUG-018)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAccess = "available";
    useTransitSnapshotMock.mockReturnValue({ snapshot: null, status: "loading" });
  });

  it("shows real positions for the four bodies instead of hardcoded text", () => {
    render(<CosmicSky kundliId={null} />);

    for (const body of ["sun", "moon", "jupiter", "saturn"]) {
      expect(screen.getByTestId(`radar-${body}`)).toHaveTextContent(/in [A-Z][a-z]+ \([A-Z][a-z]+\)/);
    }
    expect(screen.queryByText("Moon in Taurus (Vrishabha)")).toBeNull();
  });

  it("shows degree, nakshatra and retrograde immediately from the client engine, before any snapshot", () => {
    // 2026-10-09: Jupiter 26.8 deg Cancer (Ashlesha), Saturn 16.8 deg Pisces, retrograde.
    jest.useFakeTimers({ now: new Date("2026-10-09T06:00:00Z") });
    try {
      render(<CosmicSky kundliId="k1" />);

      expect(screen.getByTestId("radar-jupiter")).toHaveTextContent("Jupiter in Cancer (Karka)");
      expect(screen.getByTestId("radar-jupiter")).toHaveTextContent(/26° Ashlesha \(pada \d\)/);
      expect(screen.getByTestId("radar-saturn")).toHaveTextContent("Saturn in Pisces (Meena)");
      expect(screen.getByTestId("radar-saturn")).toHaveTextContent(/16° .* \(pada \d\).*Retrograde/);
      expect(screen.getByTestId("ephemeris-status")).toHaveTextContent("Updating");
    } finally {
      jest.useRealTimers();
    }
  });

  it("shows degree and nakshatra once the Swiss Ephemeris snapshot backs the positions", () => {
    useTransitSnapshotMock.mockReturnValue({
      snapshot: {
        ...SNAPSHOT,
        transits: {
          ...SNAPSHOT.transits,
          jupiter: { ...SNAPSHOT.transits.moon!, signIndex: 3, longitude: 116.8, degreeInSign: 26.8 },
        },
      },
      status: "ready",
    });
    render(<CosmicSky kundliId="k1" />);

    expect(screen.getByTestId("radar-jupiter")).toHaveTextContent("Jupiter in Cancer (Karka)");
    expect(screen.getByTestId("radar-jupiter")).toHaveTextContent(/26° Ashlesha \(pada \d\)/);
  });

  it("without a kundli: no alerts, no snapshot request, approximate ephemeris", () => {
    useTransitSnapshotMock.mockReturnValue({ snapshot: null, status: "idle" });
    render(<CosmicSky kundliId={null} />);

    expect(screen.queryByTestId("cosmic-alerts")).toBeNull();
    expect(useTransitSnapshotMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ enabled: false }),
    );
    expect(screen.getByTestId("ephemeris-status")).toHaveTextContent("Approximate");
  });

  it("with a kundli: requests that kundli's snapshot and shows a loading line", () => {
    render(<CosmicSky kundliId="k1" kundliName="Asha" />);

    expect(useTransitSnapshotMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ kundliId: "k1", enabled: true }),
    );
    expect(screen.getByTestId("cosmic-alerts")).toHaveTextContent("Your cosmic alerts · Asha");
    expect(screen.getByTestId("cosmic-alerts")).toHaveTextContent("Reading the sky");
    expect(screen.getByTestId("ephemeris-status")).toHaveTextContent("Updating");
  });

  it("renders the personalised alert lines once the snapshot is ready", () => {
    useTransitSnapshotMock.mockReturnValue({ snapshot: SNAPSHOT, status: "ready" });
    render(<CosmicSky kundliId="k1" kundliName="Asha" />);

    expect(screen.getByTestId("cosmic-alert-moon")).toHaveTextContent(
      "Moon is in Taurus: your 2nd house, 7th from your natal Moon.",
    );
    expect(screen.getByTestId("cosmic-alert-ingress")).toBeInTheDocument();
    expect(screen.getByTestId("ephemeris-status")).toHaveTextContent("Live");
  });

  it("says alerts are unavailable when the snapshot fails, keeping the radar", () => {
    useTransitSnapshotMock.mockReturnValue({ snapshot: null, status: "error" });
    render(<CosmicSky kundliId="k1" />);

    expect(screen.getByTestId("cosmic-alerts")).toHaveTextContent("unavailable right now");
    expect(screen.getByTestId("radar-sun")).toHaveTextContent(/Sun in/);
  });

  it.each(["locked", "hidden", "disabled", "pending"])(
    "hides the personalised alerts when the transit feature is %s",
    (access) => {
      mockAccess = access;
      useTransitSnapshotMock.mockReturnValue({ snapshot: SNAPSHOT, status: "ready" });
      render(<CosmicSky kundliId="k1" />);

      expect(screen.queryByTestId("cosmic-alerts")).toBeNull();
      expect(screen.getByTestId("radar-moon")).toBeInTheDocument();
    },
  );
});
