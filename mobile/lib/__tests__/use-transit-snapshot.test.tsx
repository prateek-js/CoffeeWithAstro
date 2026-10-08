import { act, renderHook, waitFor } from "@testing-library/react-native";

import { fetchTransitSnapshot } from "../api";
import { parseTransitSnapshot, type RawTransitSnapshot } from "../transit-snapshot";
import { useTransitSnapshot } from "../use-transit-snapshot";

jest.mock("../api", () => ({ fetchTransitSnapshot: jest.fn() }));

const fetchMock = fetchTransitSnapshot as jest.Mock;

const RAW: RawTransitSnapshot = {
  timestamp: 1711972800,
  baselines: { lagna_sign_id: 8, moon_sign_id: 1, lagna_degree: 12.5, moon_degree: 3.25 },
  dasha: { maha_lord: null, antar_lord: null },
  transits: {},
};
const SNAPSHOT = parseTransitSnapshot(RAW);

const base = { kundliId: "k1", timestamp: 1711972800, debounceMs: 10 };

describe("useTransitSnapshot (mobile)", () => {
  beforeEach(() => fetchMock.mockReset());

  it("stays idle and makes no request while disabled (playing)", async () => {
    const { result } = renderHook(() => useTransitSnapshot({ ...base, enabled: false }));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current).toEqual({ snapshot: null, status: "idle" });
  });

  it("loads then returns the snapshot, called with the auth token", async () => {
    fetchMock.mockResolvedValue(SNAPSHOT);
    const { result } = renderHook(() => useTransitSnapshot({ ...base, enabled: true }));
    expect(result.current.status).toBe("loading");

    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.snapshot).toBe(SNAPSHOT);
    expect(fetchMock).toHaveBeenCalledWith(
      "test-token",
      "k1",
      1711972800,
      "P",
      expect.any(AbortSignal),
    );
  });

  it("fails soft: error status, no snapshot", async () => {
    fetchMock.mockRejectedValue(new Error("boom"));
    const { result } = renderHook(() => useTransitSnapshot({ ...base, enabled: true }));
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.snapshot).toBeNull();
  });

  it("serves a repeat timestamp from cache without refetching", async () => {
    fetchMock.mockResolvedValue(SNAPSHOT);
    const { result, rerender } = renderHook(
      ({ timestamp }: { timestamp: number }) =>
        useTransitSnapshot({ ...base, timestamp, enabled: true }),
      { initialProps: { timestamp: 1711972800 } },
    );
    await waitFor(() => expect(result.current.status).toBe("ready"));

    rerender({ timestamp: 1711972860 });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    rerender({ timestamp: 1711972800 });

    expect(result.current.status).toBe("ready");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("aborts the in-flight request when the timestamp changes", async () => {
    const signals: AbortSignal[] = [];
    fetchMock.mockImplementation(
      (_t: string, _k: string, _ts: number, _h: string, signal: AbortSignal) => {
        signals.push(signal);
        return new Promise(() => {});
      },
    );
    const { rerender } = renderHook(
      ({ timestamp }: { timestamp: number }) =>
        useTransitSnapshot({ ...base, timestamp, enabled: true }),
      { initialProps: { timestamp: 1711972800 } },
    );
    await waitFor(() => expect(signals).toHaveLength(1));
    rerender({ timestamp: 1711972860 });
    await waitFor(() => expect(signals).toHaveLength(2));
    expect(signals[0].aborted).toBe(true);
    expect(signals[1].aborted).toBe(false);
  });
});
