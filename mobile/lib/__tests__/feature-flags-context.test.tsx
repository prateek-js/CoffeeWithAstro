/**
 * FeatureFlagsProvider (mobile): fetching, tier handling, foreground/poll
 * refresh and failure fallbacks.
 */
import { act, render, screen, waitFor } from "@testing-library/react-native";
import { AppState, Text } from "react-native";

import { FeatureFlagsProvider, useFeature, useFeatureAccess } from "../feature-flags-context";
import { FEATURE_FLAG_POLL_MS, FEATURE_KEYS } from "../feature-flags";
import * as api from "../api";

let mockToken: string | null = "test-token";
jest.mock("@/lib/auth", () => ({ useAuth: () => ({ token: mockToken }) }));
jest.mock("../api", () => ({
  getFeatureFlags: jest.fn(),
  getSubscription: jest.fn(),
}));

const getFeatureFlags = api.getFeatureFlags as jest.Mock;
const getSubscription = api.getSubscription as jest.Mock;

const flags = (mode: string) => Promise.resolve({ flags: { navatara_report: mode } });

function Probe() {
  const { access, mode } = useFeature("navatara_report");
  return (
    <Text testID="probe">
      {access}:{mode ?? "none"}
    </Text>
  );
}

const renderProbe = () =>
  render(
    <FeatureFlagsProvider>
      <Probe />
    </FeatureFlagsProvider>,
  );

let appStateHandler: ((state: string) => void) | undefined;
const removeListener = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  mockToken = "test-token";
  appStateHandler = undefined;
  jest.spyOn(AppState, "addEventListener").mockImplementation(((_: string, handler: (s: string) => void) => {
    appStateHandler = handler;
    return { remove: removeListener };
  }) as never);
});

afterEach(() => jest.restoreAllMocks());

describe("FeatureFlagsProvider (mobile)", () => {
  it("starts pending, then resolves the fetched mode", async () => {
    getFeatureFlags.mockReturnValue(flags("HIDDEN"));
    renderProbe();

    expect(screen.getByTestId("probe")).toHaveTextContent("pending:none");
    await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("hidden:HIDDEN"));
    expect(getSubscription).not.toHaveBeenCalled(); // tier not needed for non-PREMIUM flags
  });

  it("falls back to the defaults when the fetch fails", async () => {
    getFeatureFlags.mockRejectedValue(new Error("offline"));
    renderProbe();
    await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("available:FREE"));
  });

  it("ignores garbage from the server", async () => {
    getFeatureFlags.mockResolvedValue({ flags: { navatara_report: "BANANA" } });
    renderProbe();
    await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("available:FREE"));
  });

  describe("PREMIUM flags", () => {
    beforeEach(() => getFeatureFlags.mockReturnValue(flags("PREMIUM")));

    it("unlock for premium users", async () => {
      getSubscription.mockResolvedValue({ tier: "PREMIUM" });
      renderProbe();
      await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("available:PREMIUM"));
      expect(getSubscription).toHaveBeenCalledWith("test-token");
    });

    it("lock for free users", async () => {
      getSubscription.mockResolvedValue({ tier: "FREE" });
      renderProbe();
      await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("locked:PREMIUM"));
    });

    it("stay pending until the tier is known", async () => {
      let resolveTier!: (value: unknown) => void;
      getSubscription.mockReturnValue(new Promise((resolve) => (resolveTier = resolve)));
      renderProbe();

      await waitFor(() => expect(getSubscription).toHaveBeenCalledTimes(1));
      expect(screen.getByTestId("probe")).toHaveTextContent("pending:PREMIUM");

      await act(async () => resolveTier({ tier: "PREMIUM" }));
      await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("available:PREMIUM"));
    });

    it("fail closed (locked) if the tier lookup errors", async () => {
      getSubscription.mockRejectedValue(new Error("x"));
      renderProbe();
      await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("locked:PREMIUM"));
    });

    it("lock signed-out users without asking for a tier", async () => {
      mockToken = null;
      renderProbe();
      await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("locked:PREMIUM"));
      expect(getSubscription).not.toHaveBeenCalled();
    });
  });

  describe("live updates", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it("polls and applies an admin change without a restart", async () => {
      let mode = "FREE";
      getFeatureFlags.mockImplementation(() => flags(mode));
      renderProbe();
      await act(async () => {});
      expect(screen.getByTestId("probe")).toHaveTextContent("available:FREE");

      mode = "DISABLED";
      await act(async () => {
        jest.advanceTimersByTime(FEATURE_FLAG_POLL_MS);
      });
      expect(screen.getByTestId("probe")).toHaveTextContent("disabled:DISABLED");
      expect(getFeatureFlags).toHaveBeenCalledTimes(2);
    });

    it("keeps the last good flags if a later poll fails", async () => {
      getFeatureFlags.mockReturnValueOnce(flags("HIDDEN")).mockRejectedValue(new Error("offline"));
      renderProbe();
      await act(async () => {});
      expect(screen.getByTestId("probe")).toHaveTextContent("hidden:HIDDEN");

      await act(async () => {
        jest.advanceTimersByTime(FEATURE_FLAG_POLL_MS);
      });
      expect(screen.getByTestId("probe")).toHaveTextContent("hidden:HIDDEN");
    });

    it("refreshes when the app returns to the foreground, not when it backgrounds", async () => {
      getFeatureFlags.mockReturnValue(flags("FREE"));
      renderProbe();
      await act(async () => {});
      expect(getFeatureFlags).toHaveBeenCalledTimes(1);

      await act(async () => appStateHandler?.("background"));
      expect(getFeatureFlags).toHaveBeenCalledTimes(1);

      await act(async () => appStateHandler?.("active"));
      expect(getFeatureFlags).toHaveBeenCalledTimes(2);
    });

    it("stops polling and unsubscribes on unmount", async () => {
      getFeatureFlags.mockReturnValue(flags("FREE"));
      const { unmount } = renderProbe();
      await act(async () => {});
      unmount();

      expect(removeListener).toHaveBeenCalledTimes(1);
      await act(async () => {
        jest.advanceTimersByTime(FEATURE_FLAG_POLL_MS * 3);
      });
      expect(getFeatureFlags).toHaveBeenCalledTimes(1);
    });
  });
});

describe("useFeature without a provider", () => {
  it("resolves against the registry defaults", () => {
    render(<Probe />);
    expect(screen.getByTestId("probe")).toHaveTextContent("available:FREE");
  });
});

describe("useFeatureAccess (mobile)", () => {
  function AccessProbe() {
    const access = useFeatureAccess();
    return <Text testID="map">{JSON.stringify(access)}</Text>;
  }
  const mapOf = () => JSON.parse(String(screen.getByTestId("map").props.children)) as Record<string, string>;

  it("covers every registered flag (defaults without a provider)", () => {
    render(<AccessProbe />);
    expect(Object.keys(mapOf()).sort()).toEqual([...FEATURE_KEYS].sort());
    expect(Object.values(mapOf()).every((access) => access === "available")).toBe(true);
  });

  it("resolves each flag independently", async () => {
    getFeatureFlags.mockResolvedValue({
      flags: { ai_assistant: "HIDDEN", three_d_chart: "DISABLED", dream_oracle: "PREMIUM" },
    });
    getSubscription.mockResolvedValue({ tier: "FREE" });
    render(
      <FeatureFlagsProvider>
        <AccessProbe />
      </FeatureFlagsProvider>,
    );
    await waitFor(() => expect(mapOf().ai_assistant).toBe("hidden"));
    await waitFor(() => expect(mapOf().dream_oracle).toBe("locked"));
    expect(mapOf()).toMatchObject({ three_d_chart: "disabled", navatara_report: "available", daily_brew: "available" });
  });

  it("is all pending until flags load", () => {
    getFeatureFlags.mockReturnValue(new Promise(() => {}));
    render(
      <FeatureFlagsProvider>
        <AccessProbe />
      </FeatureFlagsProvider>,
    );
    expect(Object.values(mapOf()).every((access) => access === "pending")).toBe(true);
  });
});
