/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { createElement, createRef } from "react";
import { act, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";

import { LiveSky, type LiveSkyHandle } from "./LiveSky";
import { formatSkyTime } from "./MoonCard";
import { buildLiveSky, type LiveSkyView } from "@/lib/live-sky";

// The engine (via buildLiveSky) reads the wall clock at render time; fake
// timers pin that clock so the rendered sky is deterministic. Expectations
// are computed from buildLiveSky(FIXED_NOW) with the same formatters the
// components use, so the tests hold in every timezone and locale.
const FIXED_NOW = new Date(2026, 11, 1, 9, 15, 0);
// Scrub target: a month-end instant (Mar 31) to match the plan's review focus.
const SCRUBBED = new Date(2027, 2, 31, 18, 45, 0);

let VIEW: LiveSkyView;

describe("LiveSky", () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: FIXED_NOW });
    VIEW = buildLiveSky(FIXED_NOW);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  function renderLiveSky() {
    const handle = createRef<LiveSkyHandle>();
    render(createElement(LiveSky, { ref: handle }));
    return handle;
  }

  it("renders the skeleton before mount with no time-dependent values", () => {
    // render() flushes effects inside act, so the mounted tree always shows
    // the post-mount UI. The pre-mount shape — what the server renders, the
    // hydration anti-goal — is observed with renderToString: `date` state is
    // still null there, so only the skeleton may appear.
    const serverMarkup = renderToString(createElement(LiveSky));

    expect(serverMarkup).toContain("live-sky-skeleton");
    // Nothing time-dependent may be server-rendered.
    expect(serverMarkup).not.toContain("live-sky-as-of");
    expect(serverMarkup).not.toContain("live-sky-moon-card");
    expect(serverMarkup).not.toContain("graha-row");
    // The engine must not even run server-side (no sign names leak out).
    expect(serverMarkup).not.toContain(VIEW.moon.signName);

    // And after mount the skeleton is replaced by the real panes.
    render(createElement(LiveSky));
    expect(screen.queryByTestId("live-sky-skeleton")).not.toBeInTheDocument();
    expect(screen.getByTestId("live-sky-moon-card")).toBeInTheDocument();
  });

  it("after mount the Moon card shows rashi, nakshatra and pada", () => {
    render(createElement(LiveSky));

    const card = screen.getByTestId("live-sky-moon-card");
    expect(card).toHaveTextContent(VIEW.moon.signName);
    expect(card).toHaveTextContent(VIEW.moon.nakshatraName);
    expect(card).toHaveTextContent(`Pada ${VIEW.moon.pada}`);
    // Phase and illumination are on the card too.
    expect(card).toHaveTextContent(VIEW.moon.phaseName);
    expect(card).toHaveTextContent(`${VIEW.moon.illuminationPct}%`);
  });

  it("after mount the graha list has exactly 8 rows in display order", () => {
    render(createElement(LiveSky));

    const rows = screen.getAllByTestId("graha-row");
    expect(rows).toHaveLength(8);
    expect(rows.map((row) => row.getAttribute("data-graha"))).toEqual([
      "Sun",
      "Mars",
      "Mercury",
      "Jupiter",
      "Venus",
      "Saturn",
      "Rahu",
      "Ketu",
    ]);
  });

  it("shows the retrograde badge on exactly the rows the view marks retrograde, always including Rahu and Ketu", () => {
    render(createElement(LiveSky));

    const rows = screen.getAllByTestId("graha-row");
    const retroRows = rows.filter((row) => row.querySelector("[data-testid='retrograde-badge']"));
    const expected = VIEW.grahas.filter((g) => g.retrograde).map((g) => g.name);
    expect(retroRows.map((row) => row.getAttribute("data-graha"))).toEqual(expected);
    // Plan invariant: the mean nodes always carry the badge regardless of
    // which ordinary planets happen to be retrograde at the fixed instant.
    expect(expected).toEqual(expect.arrayContaining(["Rahu", "Ketu"]));
  });

  it("notes the mean node on the Rahu and Ketu rows only", () => {
    render(createElement(LiveSky));

    const rows = screen.getAllByTestId("graha-row");
    for (const row of rows) {
      const name = row.getAttribute("data-graha");
      const mentionsMeanNode = (row.textContent ?? "").toLowerCase().includes("mean node");
      if (name === "Rahu" || name === "Ketu") {
        expect(mentionsMeanNode).toBe(true);
      } else {
        expect(mentionsMeanNode).toBe(false);
      }
    }
  });

  it("shows an 'as of' stamp formatted in the visitor's zone", () => {
    render(createElement(LiveSky));

    const stamp = screen.getByTestId("live-sky-as-of");
    expect(stamp).toHaveTextContent(formatSkyTime(VIEW.asOf));
  });

  it("after scrubTo the stamp shows the scrubbed instant and later 60s ticks do not change it", () => {
    const handle = renderLiveSky();
    expect(handle.current).not.toBeNull();

    act(() => {
      handle.current!.scrubTo(SCRUBBED);
    });

    const stamp = screen.getByTestId("live-sky-as-of");
    expect(stamp.textContent).toContain(formatSkyTime(SCRUBBED));

    act(() => {
      jest.advanceTimersByTime(120_000);
    });

    // Two later refresh ticks fired; the pinned stamp is untouched.
    expect(screen.getByTestId("live-sky-as-of").textContent).toBe(stamp.textContent);
    expect(stamp.textContent).not.toContain(formatSkyTime(VIEW.asOf));
  });

  it("refreshes the stamp after a 60s tick while live", () => {
    render(createElement(LiveSky));
    const before = screen.getByTestId("live-sky-as-of").textContent;

    act(() => {
      jest.advanceTimersByTime(60_000);
    });

    expect(screen.getByTestId("live-sky-as-of").textContent).not.toBe(before);
    expect(screen.getByTestId("live-sky-as-of").textContent).toContain(
      formatSkyTime(new Date(FIXED_NOW.getTime() + 60_000)),
    );
  });
});
