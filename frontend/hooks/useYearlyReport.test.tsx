/**
 * @jest-environment jsdom
 *
 * Tests for useYearlyReport (YR-08): the per-year cache means picking a
 * year back never re-fetches; force refetches and replaces; degraded
 * results are not cached and the quota snapshot is not updated; 402
 * returns an outcome rather than an error.
 */
import { act, renderHook, waitFor } from "@testing-library/react";

import { useYearlyReport } from "./useYearlyReport";
import type { YearlyReportResult } from "@/lib/yearly-report";

function makeResult(year: number, overrides: Partial<YearlyReportResult> = {}): YearlyReportResult {
  return {
    year,
    framing: "current",
    identity: {
      rashi: "Cancer",
      nakshatra: "Pushya",
      pada: 2,
      lagna: "Scorpio",
      atmakaraka_planet: "Sun",
      atmakaraka_sign: "Leo",
    },
    highlights: [
      {
        id: "h1",
        title: "A steady year",
        when: "2026-01-01",
        lens: "parashari",
        tag: "moderate",
        driver: "Venus Mahadasha runs all year",
        body: "A calm stretch.",
      },
    ],
    parashari: { periods: [], transits: [], sade_sati: { phase_at_start: "Inactive", phase_at_end: "Inactive", changed: false }, sections: [] },
    jaimini: { chara_dasha: [], gochar: [], sections: [] },
    rules_matches: [],
    synthesis: { body: "Why it happened." },
    degraded: false,
    engine: "free_lite",
    free_questions_remaining: 7,
    token_balance: 42,
    ...overrides,
  };
}

describe("useYearlyReport", () => {
  let mockedFetch: jest.Mock;

  beforeEach(() => {
    mockedFetch = jest.fn();
    global.fetch = mockedFetch as unknown as typeof fetch;
  });

  it("fetches and caches a result per year", async () => {
    mockedFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => makeResult(2026),
    });

    const { result } = renderHook(() => useYearlyReport("k-1"));

    let outcome;
    await act(async () => {
      outcome = await result.current.generate(2026);
    });

    expect(outcome).toEqual({ kind: "success", cached: false });
    expect(mockedFetch).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(result.current.results[2026]).toBeTruthy());
    expect(result.current.quota).toEqual({ freeQuestionsRemaining: 7, tokenBalance: 42 });
  });

  it("does not re-fetch a cached year (no second charge)", async () => {
    mockedFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => makeResult(2026),
    });

    const { result } = renderHook(() => useYearlyReport("k-1"));
    await act(async () => {
      await result.current.generate(2026);
    });
    await act(async () => {
      await result.current.generate(2026);
    });

    expect(mockedFetch).toHaveBeenCalledTimes(1);
  });

  it("force refetches and replaces the cached result", async () => {
    mockedFetch
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => makeResult(2026, { synthesis: { body: "First take." } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => makeResult(2026, { synthesis: { body: "Second take." } }),
      });

    const { result } = renderHook(() => useYearlyReport("k-1"));
    await act(async () => {
      await result.current.generate(2026);
    });
    let outcome;
    await act(async () => {
      outcome = await result.current.generate(2026, { force: true });
    });

    expect(outcome).toEqual({ kind: "success", cached: false });
    expect(mockedFetch).toHaveBeenCalledTimes(2);
    await waitFor(() =>
      expect(result.current.results[2026]?.synthesis?.body).toBe("Second take."),
    );
  });

  it("keeps separate cache entries for different years", async () => {
    mockedFetch
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => makeResult(2025),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => makeResult(2026),
      });

    const { result } = renderHook(() => useYearlyReport("k-1"));
    await act(async () => {
      await result.current.generate(2025);
    });
    await act(async () => {
      await result.current.generate(2026);
    });
    await act(async () => {
      await result.current.generate(2025); // cached — no third fetch
    });

    expect(mockedFetch).toHaveBeenCalledTimes(2);
  });

  it("does not cache a degraded result and leaves the quota snapshot alone", async () => {
    mockedFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () =>
        makeResult(2026, {
          degraded: true,
          synthesis: null,
          highlights: [
            {
              id: "h1",
              title: "t",
              when: "w",
              lens: "parashari",
              tag: "moderate",
              driver: "d",
              body: null,
            },
          ],
          free_questions_remaining: 8,
          token_balance: 41,
        }),
    });

    const { result } = renderHook(() => useYearlyReport("k-1"));
    await act(async () => {
      await result.current.generate(2026);
    });

    // Not cached — a retry is free after the server-side refund.
    expect(result.current.results[2026]).toBeUndefined();
    // Quota snapshot untouched (it predates the refund).
    expect(result.current.quota).toBeNull();
  });

  it("returns quota_exhausted as an outcome, not an error", async () => {
    mockedFetch.mockResolvedValueOnce({
      ok: false,
      status: 402,
      json: async () => ({ error: "quota_exhausted" }),
    });

    const { result } = renderHook(() => useYearlyReport("k-1"));
    let outcome;
    await act(async () => {
      outcome = await result.current.generate(2026);
    });

    expect(outcome).toEqual({ kind: "quota_exhausted" });
    expect(result.current.error).toBeNull();
  });

  it("maps a 422 to a friendly out-of-range message", async () => {
    mockedFetch.mockResolvedValueOnce({
      ok: false,
      status: 422,
      json: async () => ({}),
    });

    const { result } = renderHook(() => useYearlyReport("k-1"));
    let outcome;
    await act(async () => {
      outcome = await result.current.generate(1980);
    });

    expect(outcome).toEqual({
      kind: "error",
      message:
        "That year is outside the range this chart covers. Pick a year between birth and five years ahead.",
    });
  });

  it("surfaces the backend detail message when present", async () => {
    mockedFetch.mockResolvedValueOnce({
      ok: false,
      status: 422,
      json: async () => ({ detail: "Year 1980 is before this chart's birth year (1990)" }),
    });

    const { result } = renderHook(() => useYearlyReport("k-1"));
    await act(async () => {
      await result.current.generate(1980);
    });

    expect(result.current.error).toBe("Year 1980 is before this chart's birth year (1990)");
  });

  it("maps a network failure to a retryable error", async () => {
    mockedFetch.mockRejectedValueOnce(new Error("offline"));

    const { result } = renderHook(() => useYearlyReport("k-1"));
    let outcome;
    await act(async () => {
      outcome = await result.current.generate(2026);
    });

    expect(outcome).toEqual({ kind: "error", message: "Network error — please try again." });
    expect(result.current.loading).toBe(false);
  });

  it("clears the error", async () => {
    mockedFetch.mockResolvedValueOnce({
      ok: false,
      status: 422,
      json: async () => ({}),
    });

    const { result } = renderHook(() => useYearlyReport("k-1"));
    await act(async () => {
      await result.current.generate(1980);
    });
    act(() => {
      result.current.clearError();
    });

    expect(result.current.error).toBeNull();
  });
});
