/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { act, renderHook, waitFor } from "@testing-library/react";

import { useTransitSnapshot } from "./useTransitSnapshot";
import type { RawTransitSnapshot } from "@/lib/transit-snapshot";

// Same stub as `useTransitChart.test.tsx`: exercise the fetch/decode wiring,
// not the wire encryption.
jest.mock("@/lib/chart-crypto", () => ({
  decryptChartPayload: jest.fn(async (buf: ArrayBuffer) =>
    JSON.parse(new TextDecoder().decode(new Uint8Array(buf))),
  ),
}));

function rawSnapshot(timestamp: number, longitude = 41.5): RawTransitSnapshot {
  return {
    timestamp,
    baselines: { lagna_sign_id: 8, moon_sign_id: 1, lagna_degree: 12, moon_degree: 3 },
    dasha: { maha_lord: "venus", antar_lord: "mercury" },
    transits: {
      jupiter: {
        current_sign_id: 2,
        house_from_lagna: 3,
        house_from_moon: 2,
        is_retrograde: true,
        longitude,
        degree_in_sign: 11.5,
        bav_score: 5,
        vedha: { is_blocked: false, vedha_house: null, blocked_by: [] },
        dasha_role: null,
        interpretation: { lagna_favorable: true, moon_favorable: true, conflict: null },
      },
    },
  };
}

function okResponse(raw: RawTransitSnapshot): Response {
  const body = new TextEncoder().encode(JSON.stringify(raw)).buffer as ArrayBuffer;
  return { ok: true, status: 200, arrayBuffer: async () => body } as unknown as Response;
}

describe("useTransitSnapshot", () => {
  const originalFetch = global.fetch;
  let fetchMock: jest.Mock;

  beforeEach(() => {
    jest.useFakeTimers();
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    jest.useRealTimers();
    global.fetch = originalFetch;
  });

  it("debounces, fetches the snapshot for the timestamp and parses it", async () => {
    fetchMock.mockResolvedValue(okResponse(rawSnapshot(1000)));
    const { result } = renderHook(() =>
      useTransitSnapshot({ kundliId: "k-1", timestamp: 1000, enabled: true, debounceMs: 300 }),
    );

    expect(result.current).toEqual({ snapshot: null, status: "loading" });
    expect(fetchMock).not.toHaveBeenCalled();

    await act(async () => {
      jest.advanceTimersByTime(300);
    });

    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(
      "/api/transit-snapshot/k-1?timestamp=1000&house_system=P",
    );
    expect(result.current.snapshot?.transits.jupiter?.signIndex).toBe(1);
    expect(result.current.snapshot?.baselines.lagnaSignIndex).toBe(7);
  });

  it("makes no request while disabled (playing) and reports idle", async () => {
    const { result } = renderHook(() =>
      useTransitSnapshot({ kundliId: "k-1", timestamp: 1000, enabled: false }),
    );
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current).toEqual({ snapshot: null, status: "idle" });
  });

  it("aborts a stale request when the timestamp changes and only the latest is requested", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      const ts = Number(new URL(url, "http://x").searchParams.get("timestamp"));
      return okResponse(rawSnapshot(ts));
    });
    const { result, rerender } = renderHook(
      ({ timestamp }) =>
        useTransitSnapshot({ kundliId: "k-1", timestamp, enabled: true, debounceMs: 300 }),
      { initialProps: { timestamp: 1000 } },
    );

    await act(async () => {
      jest.advanceTimersByTime(100);
    });
    rerender({ timestamp: 1060 });
    await act(async () => {
      jest.advanceTimersByTime(300);
    });

    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain("timestamp=1060");
    expect(result.current.snapshot?.timestamp).toBe(1060);
  });

  it("never returns a snapshot for a different timestamp, and serves revisits from cache", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      const ts = Number(new URL(url, "http://x").searchParams.get("timestamp"));
      return okResponse(rawSnapshot(ts));
    });
    const { result, rerender } = renderHook(
      ({ timestamp }) =>
        useTransitSnapshot({ kundliId: "k-1", timestamp, enabled: true, debounceMs: 100 }),
      { initialProps: { timestamp: 1000 } },
    );
    await act(async () => {
      jest.advanceTimersByTime(100);
    });
    await waitFor(() => expect(result.current.snapshot?.timestamp).toBe(1000));

    rerender({ timestamp: 1060 });
    expect(result.current.snapshot).toBeNull();
    await act(async () => {
      jest.advanceTimersByTime(100);
    });
    await waitFor(() => expect(result.current.snapshot?.timestamp).toBe(1060));

    rerender({ timestamp: 1000 });
    expect(result.current.snapshot?.timestamp).toBe(1000);
    expect(result.current.status).toBe("ready");
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("fails soft on an HTTP error", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500 } as Response);
    const { result } = renderHook(() =>
      useTransitSnapshot({ kundliId: "k-1", timestamp: 1000, enabled: true, debounceMs: 10 }),
    );
    await act(async () => {
      jest.advanceTimersByTime(10);
    });
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.snapshot).toBeNull();
  });

  it("fails soft on a network error", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() =>
      useTransitSnapshot({ kundliId: "k-1", timestamp: 1000, enabled: true, debounceMs: 10 }),
    );
    await act(async () => {
      jest.advanceTimersByTime(10);
    });
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.snapshot).toBeNull();
  });
});
