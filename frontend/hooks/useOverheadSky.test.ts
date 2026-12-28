/** @jest-environment jsdom */

import { act, renderHook, waitFor } from "@testing-library/react";
import { createRef } from "react";
import type { SkyOverheadResponse, SkyPlace } from "@/lib/local-sky-contract";
import { OVERHEAD_SCRUB_DEBOUNCE_MS, useOverheadSky } from "@/hooks/useOverheadSky";

const T0 = "2026-12-28T17:00:00.000Z";
const T1 = "2026-12-28T17:00:01.000Z";
const T2 = "2026-12-28T17:00:02.000Z";
const PLACE_A: SkyPlace = { label: "A", lat: 12.9715987, lng: 77.5945667, placeKind: "locality" };
const PLACE_B: SkyPlace = { label: "B", lat: -33.8688497, lng: 151.2092955, placeKind: "locality" };

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function payload(asOf = T0): SkyOverheadResponse {
  const names = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
  return {
    asOf,
    timeZoneName: "Asia/Kolkata",
    timeDisplayBasis: "selected-place",
    altitudeModel: "geometric-sea-level",
    bodies: names.map((body, index) => ({
      body: body as SkyOverheadResponse["bodies"][number]["body"],
      trueAltitudeDeg: index - 2,
      azimuthDeg: index * 22.5,
      aboveHorizon: index > 2,
    })) as SkyOverheadResponse["bodies"],
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as Response;
}

describe("useOverheadSky", () => {
  const fetchMock = jest.fn();
  let intersect: (visible: boolean) => void;
  const observe = jest.fn();
  const disconnect = jest.fn();
  let observerCallback: IntersectionObserverCallback;
  let hidden = false;
  const targetRef = createRef<HTMLDivElement>();
  targetRef.current = document.createElement("div");

  beforeEach(() => {
    jest.useFakeTimers();
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
    observe.mockReset();
    disconnect.mockReset();
    hidden = false;
    Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
    observerCallback = () => undefined;
    class Observer {
      constructor(callback: IntersectionObserverCallback) {
        observerCallback = callback;
      }
      observe = observe;
      disconnect = disconnect;
      unobserve = jest.fn();
      root = null;
      rootMargin = "80px";
      thresholds = [0];
      takeRecords = () => [];
    }
    Object.defineProperty(globalThis, "IntersectionObserver", {
      configurable: true,
      writable: true,
      value: Observer as unknown as typeof IntersectionObserver,
    });
    intersect = (visible: boolean) => {
      act(() => {
        observerCallback(
          [{ isIntersecting: visible } as IntersectionObserverEntry],
          {} as IntersectionObserver,
        );
      });
    };
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  function renderSky(place: SkyPlace | null = null, asOf: Date | null = new Date(T0), isLive = false) {
    return renderHook(
      (props: { place: SkyPlace | null; asOf: Date | null; isLive: boolean; retryToken: number }) =>
        useOverheadSky({ ...props, targetRef }),
      { initialProps: { place, asOf, isLive, retryToken: 0 } },
    );
  }

  it("does not call without a place, while offscreen, or while document hidden", async () => {
    const first = renderSky(null);
    intersect(true);
    expect(fetchMock).not.toHaveBeenCalled();
    first.unmount();

    hidden = true;
    const second = renderSky(PLACE_A);
    intersect(true);
    expect(fetchMock).not.toHaveBeenCalled();
    second.unmount();
    hidden = false;

    renderSky(PLACE_A);
    intersect(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("exposes the exact shared instant only during an eligible active update", async () => {
    const first = deferred<Response>();
    fetchMock.mockReturnValueOnce(first.promise).mockResolvedValue(jsonResponse(payload(T1)));
    const { result, rerender } = renderSky(PLACE_A, new Date(T0), true);
    expect(result.current.requestedAsOf).toBeNull();

    intersect(true);
    expect(result.current.requestedAsOf).toBe(T0);
    rerender({ place: PLACE_A, asOf: new Date(T1), isLive: true, retryToken: 0 });
    expect(result.current.requestedAsOf).toBe(T1);

    intersect(false);
    expect(result.current.requestedAsOf).toBeNull();
    intersect(true);
    expect(result.current.requestedAsOf).toBe(T1);

    await waitFor(() => expect(result.current.payload?.asOf).toBe(T1));
    await act(async () => first.resolve(jsonResponse(payload(T0))));
    expect(result.current.requestedAsOf).toBeNull();
    expect(result.current.payload?.asOf).toBe(T1);
  });

  it("starts immediately for the first eligible visible place even when already scrubbed", () => {
    fetchMock.mockReturnValue(new Promise<Response>(() => undefined));
    renderSky(PLACE_A, new Date(T0), false);
    expect(fetchMock).not.toHaveBeenCalled();
    intersect(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    act(() => jest.advanceTimersByTime(OVERHEAD_SCRUB_DEBOUNCE_MS - 1));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(options.body))).toEqual({
      asOf: T0,
      latitude: PLACE_A.lat,
      longitude: PLACE_A.lng,
    });
  });

  it("makes no duplicate request for unchanged scrub time or observer recreations", async () => {
    const response = deferred<Response>();
    fetchMock.mockReturnValue(response.promise);
    const { rerender } = renderSky(PLACE_A, new Date(T0), false);
    intersect(true);
    await act(async () => response.resolve(jsonResponse(payload())));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    rerender({ place: { ...PLACE_A }, asOf: new Date(T0), isLive: false, retryToken: 0 });
    rerender({ place: { ...PLACE_A }, asOf: new Date(T0), isLive: true, retryToken: 0 });
    act(() => jest.advanceTimersByTime(1000));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("debounces rapid scrubbing and requests only the latest instant after 250ms", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(payload()));
    const { rerender } = renderSky(PLACE_A, new Date(T0), false);
    intersect(true);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    fetchMock.mockReturnValueOnce(new Promise<Response>(() => undefined));
    rerender({ place: PLACE_A, asOf: new Date(T1), isLive: false, retryToken: 0 });
    act(() => jest.advanceTimersByTime(100));
    rerender({ place: PLACE_A, asOf: new Date(T2), isLive: false, retryToken: 0 });
    act(() => jest.advanceTimersByTime(OVERHEAD_SCRUB_DEBOUNCE_MS - 1));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    act(() => jest.advanceTimersByTime(1));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String((fetchMock.mock.calls[1][1] as RequestInit).body)).asOf).toBe(T2);
  });

  it("allows exactly one immediate request per changed live tick", async () => {
    fetchMock.mockResolvedValue(jsonResponse(payload()));
    const { rerender } = renderSky(PLACE_A, new Date(T0), true);
    intersect(true);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    fetchMock.mockReturnValueOnce(new Promise<Response>(() => undefined));
    rerender({ place: PLACE_A, asOf: new Date(T1), isLive: true, retryToken: 0 });
    rerender({ place: { ...PLACE_A }, asOf: new Date(T1), isLive: true, retryToken: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String((fetchMock.mock.calls[1][1] as RequestInit).body)).asOf).toBe(T1);
  });

  it("changes place immediately, clears prior rows, and retains full request coordinates", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(payload()));
    const { result, rerender } = renderSky(PLACE_A, new Date(T0), true);
    intersect(true);
    await waitFor(() => expect(result.current.payload?.asOf).toBe(T0));
    fetchMock.mockReturnValueOnce(new Promise<Response>(() => undefined));
    rerender({ place: PLACE_B, asOf: new Date(T0), isLive: true, retryToken: 0 });
    expect(result.current.payload).toBeNull();
    expect(result.current.isUpdating).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String((fetchMock.mock.calls[1][1] as RequestInit).body))).toEqual({
      asOf: T0,
      latitude: PLACE_B.lat,
      longitude: PLACE_B.lng,
    });
  });

  it("ignores a stale success and stale error from a superseded place", async () => {
    const first = deferred<Response>();
    const second = deferred<Response>();
    fetchMock.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { result, rerender } = renderSky(PLACE_A, new Date(T0), true);
    intersect(true);
    rerender({ place: PLACE_B, asOf: new Date(T1), isLive: true, retryToken: 0 });
    await act(async () => second.resolve(jsonResponse(payload(T1))));
    await waitFor(() => expect(result.current.payload?.asOf).toBe(T1));
    await act(async () => first.resolve(jsonResponse(payload(T0))));
    expect(result.current.payload?.asOf).toBe(T1);
    expect(result.current.error).toBeNull();

    const third = deferred<Response>();
    const fourth = deferred<Response>();
    fetchMock.mockReturnValueOnce(third.promise).mockReturnValueOnce(fourth.promise);
    rerender({ place: PLACE_A, asOf: new Date(T2), isLive: true, retryToken: 0 });
    rerender({ place: PLACE_B, asOf: new Date(T2), isLive: true, retryToken: 0 });
    await act(async () => fourth.resolve(jsonResponse(payload(T2))));
    await act(async () => third.reject(new Error("late error")));
    expect(result.current.payload?.asOf).toBe(T2);
    expect(result.current.error).toBeNull();
  });

  it("fails safely when response asOf differs from the requested instant", async () => {
    fetchMock.mockResolvedValue(jsonResponse(payload(T1)));
    const { result } = renderSky(PLACE_A, new Date(T0), true);
    intersect(true);
    await waitFor(() => expect(result.current.error).toMatch(/returned an unreadable result/i));
    expect(result.current.payload).toBeNull();
    expect(result.current.isUpdating).toBe(false);
  });

  it("uses shared timestamp precision rather than lossy millisecond equality", async () => {
    const microResponse = payload("2026-12-28T17:00:00.000001Z");
    fetchMock.mockResolvedValue(jsonResponse(microResponse));
    const { result } = renderSky(PLACE_A, new Date(T0), true);
    intersect(true);
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.payload).toBeNull();
  });

  it("retains same-place previous rows only during a marked update and clears them on error", async () => {
    const second = deferred<Response>();
    fetchMock.mockResolvedValueOnce(jsonResponse(payload())).mockReturnValueOnce(second.promise);
    const { result, rerender } = renderSky(PLACE_A, new Date(T0), true);
    intersect(true);
    await waitFor(() => expect(result.current.payload).not.toBeNull());
    rerender({ place: { ...PLACE_A }, asOf: new Date(T1), isLive: true, retryToken: 0 });
    expect(result.current.payload?.asOf).toBe(T0);
    expect(result.current.isUpdating).toBe(true);
    expect(result.current.requestedAsOf).toBe(T1);
    await act(async () => second.resolve(jsonResponse({ error: "overhead_calculation_failed" }, 500)));
    await waitFor(() => expect(result.current.error).toMatch(/temporarily unavailable/i));
    expect(result.current.payload).toBeNull();
    expect(result.current.isUpdating).toBe(false);
    expect(result.current.requestedAsOf).toBeNull();
  });

  it("aborts on hide and resumes only the preserved scrubbed instant after an unfinished request", () => {
    const pending = deferred<Response>();
    fetchMock.mockReturnValue(pending.promise);
    const { result } = renderSky(PLACE_A, new Date(T0), false);
    intersect(true);
    const firstSignal = (fetchMock.mock.calls[0][1] as RequestInit).signal as AbortSignal;
    hidden = true;
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(firstSignal.aborted).toBe(true);
    expect(result.current.error).toBeNull();
    hidden = false;
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    act(() => jest.advanceTimersByTime(OVERHEAD_SCRUB_DEBOUNCE_MS));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String((fetchMock.mock.calls[1][1] as RequestInit).body)).asOf).toBe(T0);
  });

  it("does not refetch an already settled unchanged instant on offscreen and visible transitions", async () => {
    fetchMock.mockResolvedValue(jsonResponse(payload()));
    const { result } = renderSky(PLACE_A, new Date(T0), true);
    intersect(true);
    await waitFor(() => expect(result.current.payload).not.toBeNull());
    intersect(false);
    intersect(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("assumes visible when IntersectionObserver is unavailable and disconnects real observers", () => {
    Object.defineProperty(globalThis, "IntersectionObserver", { configurable: true, value: undefined });
    fetchMock.mockReturnValue(new Promise<Response>(() => undefined));
    const { unmount } = renderSky(PLACE_A);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    unmount();
    expect((fetchMock.mock.calls[0][1] as RequestInit).signal?.aborted).toBe(true);
    expect(disconnect).not.toHaveBeenCalled();
  });

  it("clears old-city rows immediately when the place changes while offscreen", async () => {
    fetchMock.mockResolvedValue(jsonResponse(payload()));
    const { result, rerender } = renderSky(PLACE_A, new Date(T0), true);
    intersect(true);
    await waitFor(() => expect(result.current.payload).not.toBeNull());
    intersect(false);
    rerender({ place: PLACE_B, asOf: new Date(T0), isLive: true, retryToken: 0 });
    expect(result.current.payload).toBeNull();
    expect(result.current.error).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("disconnects its observer on unmount", () => {
    const { unmount } = renderSky(PLACE_A);
    unmount();
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it("keeps rejected cold starts free of accidental planet data and supports explicit retry", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    const { result, rerender } = renderSky(PLACE_A);
    intersect(true);
    await waitFor(() => expect(result.current.error).toMatch(/check your connection/i));
    expect(result.current.payload).toBeNull();
    fetchMock.mockResolvedValueOnce(jsonResponse(payload()));
    rerender({ place: PLACE_A, asOf: new Date(T0), isLive: false, retryToken: 1 });
    await waitFor(() => expect(result.current.payload).not.toBeNull());
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("maps rate-limit and malformed responses without treating them as data", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: "public_sky_rate_limited" }, 429));
    const { result } = renderSky(PLACE_A);
    intersect(true);
    await waitFor(() => expect(result.current.error).toMatch(/wait a moment/i));
    expect(result.current.payload).toBeNull();

    fetchMock.mockResolvedValueOnce(jsonResponse({ ...payload(), bodies: [] }));
    const retry = renderSky(PLACE_B);
    intersect(true);
    await waitFor(() => expect(retry.result.current.error).toMatch(/unreadable result/i));
    expect(retry.result.current.payload).toBeNull();
  });
});
