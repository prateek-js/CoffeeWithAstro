/**
 * @jest-environment jsdom
 */
import { createElement } from "react";
import { act, renderHook, render } from "@testing-library/react";

import { useLiveSkyDate } from "./useLiveSkyDate";

const START = new Date(2026, 11, 1, 9, 15, 0);

describe("useLiveSkyDate", () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: START });
  });

  afterEach(() => {
    jest.useRealTimers();
    // jsdom's Document starts visible; tests that hid it must restore the
    // property so the next test's fresh hook mounts into the visible state.
    // (No visibilitychange dispatch here: each test renders its own hook, and
    // a dispatch outside act() would only warn.)
    Object.defineProperty(document, "hidden", { value: false, configurable: true });
  });

  it("date is null before mount and set once mounted", () => {
    // renderHook flushes effects inside act, so result.current only ever
    // shows post-mount state. To observe the pre-mount value we capture what
    // the hook returns during each render pass: the first pass runs before
    // the effect, so a server-shaped first render must see null.
    const seenDuringRender: Array<Date | null> = [];
    function Probe() {
      const controller = useLiveSkyDate();
      seenDuringRender.push(controller.date);
      return null;
    }

    render(createElement(Probe));

    expect(seenDuringRender[0]).toBeNull();
    expect(seenDuringRender.length).toBeGreaterThan(1);
    expect(seenDuringRender[seenDuringRender.length - 1]).not.toBeNull();
  });

  it("after mount the date is the wall clock and isLive is true", () => {
    const { result } = renderHook(() => useLiveSkyDate());
    expect(result.current.date?.getTime()).toBe(START.getTime());
    expect(result.current.isLive).toBe(true);
  });

  it("advancing 60s updates the date; advancing less does not", () => {
    const { result } = renderHook(() => useLiveSkyDate());
    const first = result.current.date as Date;

    act(() => {
      jest.advanceTimersByTime(30_000);
    });
    // Nothing at 30s: refresh interval is 60s and no tick fires early.
    expect(result.current.date?.getTime()).toBe(first.getTime());

    act(() => {
      jest.advanceTimersByTime(30_000);
    });
    const second = result.current.date as Date;
    expect(second.getTime()).toBe(first.getTime() + 60_000);

    act(() => {
      jest.advanceTimersByTime(120_000);
    });
    const third = result.current.date as Date;
    expect(third.getTime()).toBe(first.getTime() + 180_000);
  });

  it("the interval does not fire while the tab is hidden and resumes on visibilitychange", () => {
    // Hide the tab BEFORE mount so the effect starts in the paused state.
    Object.defineProperty(document, "hidden", { value: true, configurable: true });

    const { result } = renderHook(() => useLiveSkyDate());
    const first = result.current.date as Date;

    act(() => {
      jest.advanceTimersByTime(180_000);
    });
    // Hidden: no ticks at all.
    expect(result.current.date?.getTime()).toBe(first.getTime());

    // Show it again: the hook resumes and an immediate catch-up tick fires.
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    Object.defineProperty(document, "hidden", { value: false, configurable: true });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });

    expect(result.current.date?.getTime()).toBeGreaterThan(first.getTime());
  });

  it("scrubTo pins the date: isLive goes false and later ticks do not change it", () => {
    const { result } = renderHook(() => useLiveSkyDate());

    const scrubbed = new Date(2027, 2, 31, 18, 45, 0);
    act(() => {
      result.current.scrubTo(scrubbed);
    });

    expect(result.current.isLive).toBe(false);
    expect(result.current.date?.getTime()).toBe(scrubbed.getTime());

    act(() => {
      jest.advanceTimersByTime(180_000);
    });

    expect(result.current.date?.getTime()).toBe(scrubbed.getTime());
  });

  it("backToToday resumes live updates after a scrub", () => {
    const { result } = renderHook(() => useLiveSkyDate());

    act(() => {
      result.current.scrubTo(new Date(2027, 5, 15, 12, 0, 0));
    });
    expect(result.current.isLive).toBe(false);

    act(() => {
      result.current.backToToday();
    });

    expect(result.current.isLive).toBe(true);
    const resumed = result.current.date as Date;
    // backToToday returns to the (faked) wall clock, not the scrubbed date.
    expect(resumed.getTime()).toBe(START.getTime());

    act(() => {
      jest.advanceTimersByTime(60_000);
    });
    expect(result.current.date?.getTime()).toBe(START.getTime() + 60_000);
  });

  it("unmount clears the interval (clearInterval called with the live handle)", () => {
    const clearIntervalSpy = jest.spyOn(global, "clearInterval");
    const { unmount } = renderHook(() => useLiveSkyDate());

    // Mount arms one interval; unmount must clear it.
    expect(clearIntervalSpy).not.toHaveBeenCalled();
    unmount();

    expect(clearIntervalSpy).toHaveBeenCalledTimes(1);
    // The cleared handle is a real interval id (truthy Timeout), not a
    // leftover null from a hidden-tab teardown path.
    expect(clearIntervalSpy.mock.calls[0][0]).toBeTruthy();
    clearIntervalSpy.mockRestore();
  });

  it("ticks stop after unmount: a probe component never re-renders", () => {
    // Observable via rendering: a probe that counts its render passes keeps
    // ticking while mounted and stops entirely after unmount.
    const renderCounts: number[] = [];
    function Probe() {
      useLiveSkyDate();
      renderCounts.push(renderCounts.length + 1);
      return null;
    }

    const { unmount } = render(createElement(Probe));
    const rendersAtUnmount = renderCounts.length;
    expect(rendersAtUnmount).toBeGreaterThan(1); // initial + mount effect pass

    unmount();
    act(() => {
      jest.advanceTimersByTime(180_000);
    });

    expect(renderCounts.length).toBe(rendersAtUnmount);
  });

  it("scrub -> hide -> show -> backToToday resumes the 60s refresh (interleaving regression)", () => {
    const { result } = renderHook(() => useLiveSkyDate());

    // 1. Scrub: pin active, interval still armed.
    act(() => {
      result.current.scrubTo(new Date(2027, 2, 31, 18, 45, 0));
    });
    expect(result.current.isLive).toBe(false);

    // 2. Hide: interval torn down.
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });

    // 3. Show while still scrubbed: the visible branch must re-arm the
    // interval (catch-up tick stays suppressed by the pin).
    Object.defineProperty(document, "hidden", { value: false, configurable: true });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    const pinned = result.current.date as Date;
    expect(result.current.isLive).toBe(false);

    act(() => {
      jest.advanceTimersByTime(120_000);
    });
    // Still pinned across ticks while scrubbed — re-arming must not unpin.
    expect(result.current.date?.getTime()).toBe(pinned.getTime());

    // 4. backToToday: isLive true, and the re-armed interval must now fire.
    act(() => {
      result.current.backToToday();
    });
    expect(result.current.isLive).toBe(true);
    // backToToday returns to the wall clock — which the fake timer has
    // advanced to START + 120s during the scrubbed phase — not to the pin.
    const resumedAt = (result.current.date as Date).getTime();
    expect(resumedAt).toBe(START.getTime() + 120_000);

    act(() => {
      jest.advanceTimersByTime(60_000);
    });
    // THE REGRESSION: before the fix the interval was permanently dead here
    // (isLive true but no tick ever fired) — the date stayed frozen at the
    // backToToday wall clock.
    expect(result.current.date?.getTime()).toBe(resumedAt + 60_000);

    act(() => {
      jest.advanceTimersByTime(60_000);
    });
    expect(result.current.date?.getTime()).toBe(resumedAt + 120_000);
  });

  it("showing the tab while scrubbed does not bump the pinned date", () => {
    const { result } = renderHook(() => useLiveSkyDate());

    act(() => {
      result.current.scrubTo(new Date(2027, 2, 31, 18, 45, 0));
    });
    const pinned = result.current.date as Date;

    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    Object.defineProperty(document, "hidden", { value: false, configurable: true });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });

    // Re-arm happened (see interleaving test) but no catch-up setDate while
    // the pin is active.
    expect(result.current.date?.getTime()).toBe(pinned.getTime());
  });
});
