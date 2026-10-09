/**
 * BUG-018 mobile port: `CosmicAlertsCardNative` — the personalised transit
 * alerts card on the Kundlis list screen. The list fetch (`listKundlis`) and
 * the snapshot fetch (`fetchTransitSnapshot`) are mocked; `@/lib/theme`,
 * `@/lib/auth` and `expo-router` come from `jest.setup.ts`'s stubs.
 */
import { act, render, screen, waitFor } from "@testing-library/react-native";

import { fetchTransitSnapshot, listKundlis } from "@/lib/api";
import { parseTransitSnapshot, type RawTransitSnapshot } from "@/lib/transit-snapshot";

import { CosmicAlertsCardNative } from "../CosmicAlertsCardNative";

jest.mock("@/lib/api", () => ({
  listKundlis: jest.fn(),
  fetchTransitSnapshot: jest.fn(),
}));

const listMock = listKundlis as jest.Mock;
const fetchMock = fetchTransitSnapshot as jest.Mock;

let mockAccess = "available";
jest.mock("@/lib/feature-flags-context", () => ({
  useFeature: () => ({ access: mockAccess, mode: null }),
}));

const RAW: RawTransitSnapshot = {
  timestamp: 0,
  baselines: { lagna_sign_id: 1, moon_sign_id: 1, lagna_degree: 5, moon_degree: 5 },
  dasha: { maha_lord: null, antar_lord: null },
  transits: {
    Moon: {
      current_sign_id: 2,
      house_from_lagna: 2,
      house_from_moon: 7,
      is_retrograde: false,
      longitude: 40,
      degree_in_sign: 10,
      bav_score: null,
      vedha: { is_blocked: false, vedha_house: null, blocked_by: [] },
      dasha_role: null,
      interpretation: { lagna_favorable: true, moon_favorable: true, conflict: null },
    },
    Jupiter: {
      current_sign_id: 5,
      house_from_lagna: 5,
      house_from_moon: 5,
      is_retrograde: false,
      longitude: 140,
      degree_in_sign: 20,
      bav_score: 5,
      vedha: { is_blocked: false, vedha_house: null, blocked_by: [] },
      dasha_role: null,
      interpretation: { lagna_favorable: true, moon_favorable: true, conflict: null },
    },
  },
};

function mockData({
  kundlis = [{ id: "k1", name: "Asha" }],
  snapshot = RAW,
  failSnapshot = false,
} = {}) {
  listMock.mockResolvedValue(kundlis);
  fetchMock.mockImplementation(async () => {
    if (failSnapshot) throw new Error("offline");
    return parseTransitSnapshot({ ...snapshot, timestamp: Math.floor(Date.now() / 60000) * 60 });
  });
}

describe("CosmicAlertsCardNative (BUG-018 mobile port)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAccess = "available";
    mockData();
  });

  it("fetches the kundli list, then the snapshot, and renders the alert lines", async () => {
    render(<CosmicAlertsCardNative />);

    // The card is null until the list fetch resolves (kundliId null -> return null).
    await waitFor(() => expect(screen.getByTestId("cosmic-alerts-card")).toBeTruthy());
    expect(screen.getByText(/Reading the sky/)).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByTestId("cosmic-alert-moon")).toBeTruthy();
    });
    expect(listMock).toHaveBeenCalledWith("test-token");
    // The moon alert states sign + house from Lagna and from the natal Moon.
    expect(screen.getByTestId("cosmic-alert-moon").props.children[1].props.children).toBe(
      "Moon is in Taurus: your 2nd house, 7th from your natal Moon.",
    );
    expect(screen.getByTestId("cosmic-alert-jupiter")).toBeTruthy();
    expect(screen.getByTestId("cosmic-alert-ingress")).toBeTruthy();
  });

  it("labels the card with the most recent kundli's name and links to its chart", async () => {
    render(<CosmicAlertsCardNative />);

    await waitFor(() => expect(screen.getByTestId("cosmic-alert-moon")).toBeTruthy());
    expect(screen.getByText(/Your cosmic alerts · Asha/)).toBeTruthy();
    expect(screen.getByTestId("cosmic-alerts-open-transit")).toBeTruthy();
  });

  it("shows the unavailable line when the snapshot request fails", async () => {
    mockData({ failSnapshot: true });
    render(<CosmicAlertsCardNative />);

    await waitFor(() => expect(screen.getByTestId("cosmic-alerts-unavailable")).toBeTruthy());
    expect(screen.queryByTestId("cosmic-alert-moon")).toBeNull();
  });

  it("renders nothing when the user has no kundlis", async () => {
    mockData({ kundlis: [] });
    render(<CosmicAlertsCardNative />);

    await act(async () => {});
    expect(screen.queryByTestId("cosmic-alerts-card")).toBeNull();
  });

  it.each(["hidden", "pending"])("renders nothing when transit_chart is %s", async (access) => {
    mockAccess = access;
    render(<CosmicAlertsCardNative />);

    await act(async () => {});
    expect(screen.queryByTestId("cosmic-alerts-card")).toBeNull();
  });

  it("keeps the card when transit_chart is locked or disabled (snapshot still loads)", async () => {
    mockAccess = "locked";
    render(<CosmicAlertsCardNative />);

    await waitFor(() => expect(screen.getByTestId("cosmic-alert-moon")).toBeTruthy());
  });
});
