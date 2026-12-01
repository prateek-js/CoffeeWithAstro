"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface LiveSkyDateController {
  /**
   * The sky instant to display. Null until mounted — callers render a
   * skeleton while null so the server and the first client render match and
   * no time-dependent markup is ever server-rendered (hydration anti-goal).
   */
  date: Date | null;
  /** True while `date` tracks the wall clock (no scrub pin). */
  isLive: boolean;
  /** Pins the sky to an instant and pauses the live refresh. */
  scrubTo(date: Date): void;
  /** Clears the scrub pin and resumes the live refresh. */
  backToToday(): void;
}

export const DEFAULT_LIVE_SKY_REFRESH_MS = 60_000;

/**
 * Clock for the Live Sky section: one Date that starts at the wall clock on
 * mount, advances on a 60 s interval (default), pauses while the tab is
 * hidden, and can be pinned to a scrubbed instant by the time scrubber.
 *
 * While hidden the interval is torn down entirely; becoming visible again
 * re-arms it with an immediate catch-up tick, so the sky is never stale on
 * return and no timers burn in a background tab. A scrub pin (isLive false)
 * suppresses ticks in both states until backToToday() clears it.
 */
export function useLiveSkyDate(refreshMs: number = DEFAULT_LIVE_SKY_REFRESH_MS): LiveSkyDateController {
  const [date, setDate] = useState<Date | null>(null);
  const [isLive, setIsLive] = useState(true);

  // The pin lives in a ref so toggling it never re-runs the interval effect;
  // the tick and the visibility handler read it at fire time.
  const scrubbedRef = useRef<Date | null>(null);
  const isLiveRef = useRef(true);

  const scrubTo = useCallback((scrubbed: Date) => {
    scrubbedRef.current = scrubbed;
    isLiveRef.current = false;
    setIsLive(false);
    setDate(scrubbed);
  }, []);

  const backToToday = useCallback(() => {
    scrubbedRef.current = null;
    isLiveRef.current = true;
    setIsLive(true);
    // Return to the wall clock immediately (not the last live value) so the
    // section never shows scrub-era data while marked live.
    setDate(new Date());
  }, []);

  useEffect(() => {
    // First paint of the real sky happens here, after mount, never during
    // server rendering.
    setDate(new Date());

    const tick = () => {
      if (isLiveRef.current && !document.hidden) {
        setDate(new Date());
      }
    };

    let interval: ReturnType<typeof setInterval> | null = setInterval(tick, refreshMs);
    const stopInterval = () => {
      if (interval !== null) {
        clearInterval(interval);
        interval = null;
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopInterval();
        return;
      }
      if (isLiveRef.current) {
        // Catch up immediately rather than waiting a full interval, then
        // re-arm for the next tick.
        setDate(new Date());
        stopInterval();
        interval = setInterval(tick, refreshMs);
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      stopInterval();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [refreshMs]);

  return { date, isLive, scrubTo, backToToday };
}
