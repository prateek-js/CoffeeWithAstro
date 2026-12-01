/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { createElement } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";

import { LiveSky } from "./LiveSky";
import { formatSkyDate, formatSkyTime } from "./MoonCard";
import { addMonthsClamped, buildLiveSky, type LiveSkyView } from "@/lib/live-sky";

// The engine (via buildLiveSky) reads the wall clock at render time; fake
// timers pin that clock so the rendered sky is deterministic. Expectations
// are computed from buildLiveSky(FIXED_NOW) with the same formatters the
// components use, so the tests hold in every timezone and locale.
const FIXED_NOW = new Date(2026, 11, 1, 9, 15, 0);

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
    render(createElement(LiveSky));
  }

  /**
   * Drives the pin the way the visitor does: dragging the scrubber slider
   * to the +1 month stop (FIXED_NOW + 1 month, clamped by addMonthsClamped —
   * the clamp itself is covered field-by-field in SkyScrubber.test.tsx).
   * What this suite asserts about the pin is the section's "· scrubbed"
   * stamp marker and the pinned stamp surviving later live ticks, not the
   * date arithmetic.
   */
  function scrubToScrubbedInstant() {
    fireEvent.change(screen.getByRole("slider", { name: /sky time/i }), {
      target: { value: "1" },
    });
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

  it("after scrubbing via the slider the stamp shows the scrubbed instant and later 60s ticks do not change it", () => {
    renderLiveSky();

    act(() => {
      scrubToScrubbedInstant();
    });

    const stamp = screen.getByTestId("live-sky-as-of");
    // The +1 month stop from FIXED_NOW (Dec 1 2026) is Jan 1 2027 — the
    // scrubbed instant the section actually pins. (addMonthsClamped keeps
    // the time of day, so the clock text alone matches the live one; the
    // scrubbed stamp carries the absolute DATE, which is what distinguishes
    // the pin on screen.)
    expect(stamp.textContent).toContain(formatSkyTime(addMonthsClamped(FIXED_NOW, 1)));
    expect(stamp.textContent).toContain("scrubbed");

    act(() => {
      jest.advanceTimersByTime(120_000);
    });

    // Two later refresh ticks fired; the pinned stamp is untouched.
    expect(screen.getByTestId("live-sky-as-of").textContent).toBe(stamp.textContent);
  });

  it("while scrubbed the stamp shows the scrubbed DATE — text the live stamp can never contain", () => {
    renderLiveSky();

    // Live first: the stamp is clock-only, so the scrubbed instant's date
    // must be absent (the live instant is FIXED_NOW, a different date than
    // the +1 month pin).
    const scrubbed = addMonthsClamped(FIXED_NOW, 1);
    expect(screen.getByTestId("live-sky-as-of").textContent).not.toContain(
      formatSkyDate(scrubbed),
    );

    act(() => {
      scrubToScrubbedInstant();
    });

    const stamp = screen.getByTestId("live-sky-as-of");
    // The stamp now bears the absolute date of the pinned instant, computed
    // with the same formatter the component uses (locale/timezone-agnostic).
    expect(stamp.textContent).toContain(formatSkyDate(scrubbed));
    expect(stamp.textContent).toContain("scrubbed");
  });

  it("the Back to today button appears while scrubbed and returns the stamp to the live clock", () => {
    renderLiveSky();

    expect(screen.queryByRole("button", { name: /back to today/i })).not.toBeInTheDocument();

    act(() => {
      scrubToScrubbedInstant();
    });
    expect(screen.getByRole("button", { name: /back to today/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /back to today/i }));

    // Live again: the stamp shows the wall clock and the button is gone.
    expect(screen.queryByRole("button", { name: /back to today/i })).not.toBeInTheDocument();
    expect(screen.getByTestId("live-sky-as-of").textContent).toContain(
      formatSkyTime(VIEW.asOf),
    );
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
