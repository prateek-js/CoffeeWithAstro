/**
 * TASK-039: every flag-governed mobile screen shows the right notice (and
 * never mounts its content, so no API calls) when its feature is not
 * available, and the kundli detail screen drops links to hidden features.
 *
 * Lives outside `app/` because Expo Router treats every file under `app/`
 * as a route.
 */
import { render, screen, waitFor } from "@testing-library/react-native";

import type { FeatureAccess, FeatureKey } from "@/lib/feature-flags";
import * as api from "@/lib/api";
import DailyBrewScreen from "@/app/(tabs)/kundlis/[id]/daily-brew";
import SynastryScreen from "@/app/(tabs)/kundlis/[id]/synastry";
import PredictionsScreen from "@/app/(tabs)/kundlis/[id]/predictions";
import RunRulesScreen from "@/app/(tabs)/kundlis/[id]/run-rules";
import ResultsScreen from "@/app/(tabs)/kundlis/[id]/results";
import CoffeeReaderScreen from "@/app/(tabs)/kundlis/[id]/coffee-reader";
import AiChatScreen from "@/app/(tabs)/kundlis/[id]/ai-chat";
import AssistantScreen from "@/app/(tabs)/assistant/index";
import DreamScreen from "@/app/(tabs)/dream";
import KundliDetailScreen from "@/app/(tabs)/kundlis/[id]/index";

let mockAccess: FeatureAccess = "available";
let mockAccessMap: Partial<Record<FeatureKey, FeatureAccess>> = {};

jest.mock("@/lib/feature-flags-context", () => ({
  useFeature: () => ({ access: mockAccess, mode: null }),
  useFeatureAccess: () =>
    new Proxy({}, { get: (_target, key: string) => (mockAccessMap as Record<string, string>)[key] ?? "available" }),
}));

const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({ id: "k1" }),
  useFocusEffect: jest.fn(),
  Stack: { Screen: () => null },
}));

jest.mock("@/lib/api", () => ({
  __esModule: true,
  ApiError: class ApiError extends Error {},
  getKundli: jest.fn(),
  deleteKundli: jest.fn(),
  getDailyBrew: jest.fn(),
  getPanchang: jest.fn(),
  postSynastry: jest.fn(),
  postPrediction: jest.fn(),
  evaluateRules: jest.fn(),
  postAiChat: jest.fn(),
  postGeneralChat: jest.fn(),
  postCoffeeReading: jest.fn(),
  postDreamInterpret: jest.fn(),
  listKundlis: jest.fn().mockResolvedValue([]),
  getSubscription: jest.fn(),
  fetchCreditPacks: jest.fn(),
  initiatePayment: jest.fn(),
  getPaymentStatus: jest.fn(),
}));

jest.mock("@/components/chrome/ExportDossierModalNative", () => ({ ExportDossierModalNative: () => null }));

const SCREENS: [string, () => React.JSX.Element, FeatureKey][] = [
  ["Daily Brew", DailyBrewScreen, "daily_brew"],
  ["Synastry", SynastryScreen, "synastry"],
  ["Predictions", PredictionsScreen, "predictions"],
  ["Run Rules", RunRulesScreen, "rule_engine"],
  ["Results", ResultsScreen, "rule_engine"],
  ["Coffee Reader", CoffeeReaderScreen, "coffee_reader"],
  ["Per-chart AI chat", AiChatScreen, "ai_assistant"],
  ["Assistant tab", AssistantScreen, "ai_assistant"],
  ["Dream", DreamScreen, "dream_oracle"],
];

beforeEach(() => {
  jest.clearAllMocks();
  mockAccess = "available";
  mockAccessMap = {};
});

describe.each(SCREENS)("%s screen", (_name, Screen, feature) => {
  it.each([
    ["hidden", `feature-hidden-${feature}`],
    ["disabled", `feature-disabled-${feature}`],
    ["locked", `feature-locked-${feature}`],
  ] as const)("shows the %s notice", (access, testID) => {
    mockAccess = access;
    render(<Screen />);
    expect(screen.getByTestId(testID)).toBeTruthy();
  });

  it("renders no notice and no content while pending", () => {
    mockAccess = "pending";
    render(<Screen />);
    for (const kind of ["hidden", "disabled", "locked"]) {
      expect(screen.queryByTestId(`feature-${kind}-${feature}`)).toBeNull();
    }
  });

  it("never mounts its content (no API calls) when blocked", () => {
    for (const access of ["hidden", "disabled", "locked", "pending"] as const) {
      mockAccess = access;
      const { unmount } = render(<Screen />);
      unmount();
    }
    const calls = Object.values(api)
      .filter((fn): fn is jest.Mock => jest.isMockFunction(fn))
      .reduce((total, fn) => total + fn.mock.calls.length, 0);
    expect(calls).toBe(0);
  });
});

describe("KundliDetailScreen links", () => {
  const LINKS: [string, FeatureKey][] = [
    ["run-rules-link", "rule_engine"],
    ["daily-brew-link", "daily_brew"],
    ["synastry-link", "synastry"],
    ["predictions-link", "predictions"],
    ["ai-chat-link", "ai_assistant"],
    ["coffee-reader-link", "coffee_reader"],
  ];

  beforeEach(() => {
    (api.getKundli as jest.Mock).mockResolvedValue({
      id: "k1",
      name: "Asha",
      dateOfBirth: "1990-01-01T00:00:00.000Z",
      timeOfBirth: "10:00",
      placeOfBirth: "Pune",
    });
  });

  it("shows every link when all features are available", async () => {
    render(<KundliDetailScreen />);
    await screen.findByTestId("view-chart-button");
    for (const [testID] of LINKS) expect(screen.getByTestId(testID)).toBeTruthy();
  });

  it.each(LINKS)("drops %s when its feature is hidden, keeping the rest", async (testID, feature) => {
    mockAccessMap = { [feature]: "hidden" };
    render(<KundliDetailScreen />);
    await screen.findByTestId("view-chart-button");

    expect(screen.queryByTestId(testID)).toBeNull();
    for (const [other] of LINKS) if (other !== testID) expect(screen.getByTestId(other)).toBeTruthy();
    expect(screen.getByTestId("export-dossier-button")).toBeTruthy();
  });

  it("drops a link while its flag is still pending", async () => {
    mockAccessMap = { coffee_reader: "pending" };
    render(<KundliDetailScreen />);
    await screen.findByTestId("view-chart-button");
    expect(screen.queryByTestId("coffee-reader-link")).toBeNull();
  });

  it.each(["disabled", "locked"] as const)("keeps a link whose feature is %s, so the screen can explain", async (access) => {
    mockAccessMap = { synastry: access };
    render(<KundliDetailScreen />);
    await screen.findByTestId("view-chart-button");
    expect(screen.getByTestId("synastry-link")).toBeTruthy();
  });

  it("never hides the core birth-chart link", async () => {
    mockAccessMap = Object.fromEntries(LINKS.map(([, feature]) => [feature, "hidden"])) as never;
    render(<KundliDetailScreen />);
    await waitFor(() => expect(screen.getByTestId("view-chart-button")).toBeTruthy());
    for (const [testID] of LINKS) expect(screen.queryByTestId(testID)).toBeNull();
  });
});
