/**
 * TASK-037 tests for `ChartLimitCounterNative` — the self-fetching
 * free-tier chart counter. The stale-state case guards the 2026-10
 * review Minor fix: a failed focus-refetch must clear the last good
 * numbers (hiding the counter) instead of silently showing them as if
 * current.
 */
import { render, screen, waitFor } from "@testing-library/react-native";

import { ChartLimitCounterNative } from "../ChartLimitCounterNative";
import { getAppSettings, getSubscription, listKundlis } from "@/lib/api";

jest.mock("@/lib/api", () => ({
  getSubscription: jest.fn(),
  getAppSettings: jest.fn(),
  listKundlis: jest.fn(),
}));

const mockedSubscription = getSubscription as jest.Mock;
const mockedSettings = getAppSettings as jest.Mock;
const mockedKundlis = listKundlis as jest.Mock;

function mockData({
  tier = "FREE",
  maxFreeKundlis = 5,
  count = 2,
}: { tier?: string; maxFreeKundlis?: number; count?: number } = {}) {
  mockedSubscription.mockResolvedValue({ tier, token_balance: 0, free_questions_used: 0 });
  mockedSettings.mockResolvedValue({ maxFreeKundlis });
  mockedKundlis.mockResolvedValue(Array.from({ length: count }, (_, i) => ({ id: `k-${i}` })));
}

describe("ChartLimitCounterNative", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders the free-tier count against the admin-configured cap", async () => {
    mockData({ tier: "FREE", maxFreeKundlis: 5, count: 2 });

    render(<ChartLimitCounterNative />);

    await waitFor(() => {
      expect(screen.getByText("2 / 5 Free Charts Used")).toBeTruthy();
    });
  });

  it("at-limit count renders (the pill's styling flips, text stays N / cap)", async () => {
    mockData({ tier: "FREE", maxFreeKundlis: 5, count: 5 });

    render(<ChartLimitCounterNative />);

    await waitFor(() => {
      expect(screen.getByText("5 / 5 Free Charts Used")).toBeTruthy();
    });
  });

  it("premium users see the unlimited pill instead of a count", async () => {
    mockData({ tier: "PREMIUM", count: 9 });

    render(<ChartLimitCounterNative />);

    await waitFor(() => {
      expect(screen.getByText("⭐ Unlimited Charts (Premium)")).toBeTruthy();
    });
    expect(screen.queryByText(/Free Charts Used/)).toBeNull();
  });

  it("failed refetch clears stale state — the counter hides (2026-10 Minor fix)", async () => {
    // First focus: a good load leaves visible state...
    mockData({ count: 3 });
    const { rerender } = render(<ChartLimitCounterNative />);
    await waitFor(() => {
      expect(screen.getByText("3 / 5 Free Charts Used")).toBeTruthy();
    });

    // ...then every subsequent refetch fails (e.g. network drop). The
    // rerender passes a fresh callback to the mocked useFocusEffect,
    // which runs the previous cleanup then re-invokes the effect.
    mockedSubscription.mockRejectedValue(new Error("offline"));
    mockedSettings.mockRejectedValue(new Error("offline"));
    mockedKundlis.mockRejectedValue(new Error("offline"));
    rerender(<ChartLimitCounterNative />);

    // waitFor's polling re-queries on an interval; the counter's clear
    // happens after Promise.all rejects, so just wait out the microtasks.
    await waitFor(
      () => {
        expect(screen.queryByText("3 / 5 Free Charts Used")).toBeNull();
      },
      { timeout: 3000 },
    );
    expect(screen.queryByTestId("chart-limit-counter")).toBeNull();
  });

  it("renders nothing while the first load is still in flight", () => {
    mockedSubscription.mockReturnValue(new Promise(() => {}));
    mockedSettings.mockReturnValue(new Promise(() => {}));
    mockedKundlis.mockReturnValue(new Promise(() => {}));

    render(<ChartLimitCounterNative />);
    expect(screen.queryByTestId("chart-limit-counter")).toBeNull();
  });
});
