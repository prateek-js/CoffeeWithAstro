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
import type { SkyOverheadResponse } from "@/lib/local-sky-contract";
import { formatSkyLocalTime } from "@/lib/local-sky-present";

const mockDateStates: Array<{ date: Date | null; isLive: boolean }> = [];
const mockLocalSkyProps: Array<{ date: Date | null; isLive: boolean }> = [];
const mockOrreryProps: Array<{ orbs: LiveSkyView["orbs"] }> = [];

// Instrument props at the component boundaries without replacing the real
// components. The integrated empty/search states below therefore exercise the
// actual LocalCosmicSky tree rather than a mount-only test double.
jest.mock("@/hooks/useLiveSkyDate", () => {
  const actual = jest.requireActual<typeof import("@/hooks/useLiveSkyDate")>(
    "@/hooks/useLiveSkyDate",
  );
  return {
    ...actual,
    useLiveSkyDate: () => {
      const state = actual.useLiveSkyDate();
      mockDateStates.push({ date: state.date, isLive: state.isLive });
      return state;
    },
  };
});

jest.mock("@/lib/live-sky", () => {
  const actual = jest.requireActual<typeof import("@/lib/live-sky")>("@/lib/live-sky");
  return { ...actual, buildLiveSky: jest.fn(actual.buildLiveSky) };
});

jest.mock("./LocalCosmicSky", () => {
  const actual = jest.requireActual<typeof import("./LocalCosmicSky")>("./LocalCosmicSky");
  const React = jest.requireActual<typeof import("react")>("react");
  return {
    ...actual,
    LocalCosmicSky: (props: { date: Date | null; isLive: boolean }) => {
      mockLocalSkyProps.push(props);
      return React.createElement(actual.LocalCosmicSky, props);
    },
  };
});

jest.mock("./SkyOrrery", () => {
  const actual = jest.requireActual<typeof import("./SkyOrrery")>("./SkyOrrery");
  const React = jest.requireActual<typeof import("react")>("react");
  return {
    ...actual,
    SkyOrrery: (props: { orbs: LiveSkyView["orbs"] }) => {
      mockOrreryProps.push(props);
      return React.createElement(actual.SkyOrrery, props);
    },
  };
});

// The engine (via buildLiveSky) reads the wall clock at render time; fake
// timers pin that clock so the rendered sky is deterministic. Expectations
// are computed from buildLiveSky(FIXED_NOW) with the same formatters the
// components use, so the tests hold in every timezone and locale.
const FIXED_NOW = new Date(2026, 11, 1, 9, 15, 0);

let VIEW: LiveSkyView;

describe("LiveSky", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.useFakeTimers({ now: FIXED_NOW });
    mockDateStates.length = 0;
    mockLocalSkyProps.length = 0;
    mockOrreryProps.length = 0;
    jest.mocked(buildLiveSky).mockClear();
    VIEW = buildLiveSky(FIXED_NOW);
  });

  afterEach(() => {
    global.fetch = originalFetch;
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

  function scrubWithRealArrowRight() {
    const slider = screen.getByRole("slider", { name: /sky time/i });
    slider.focus();
    fireEvent.keyDown(slider, { key: "ArrowRight", code: "ArrowRight" });
    // JSDOM does not synthesize a range's native value change after ArrowRight.
    // Supply its resulting native input event; actual Chromium sends the key.
    fireEvent.change(slider, { target: { value: "1" } });
  }

  it("reflows the full long scrub stamp without a local card or sky request, then restores short live text", () => {
    global.fetch = jest.fn() as unknown as typeof fetch;
    renderLiveSky();

    const liveText = `As of ${formatSkyTime(VIEW.asOf)}`;
    expect(screen.getByTestId("live-sky-as-of")).toHaveTextContent(liveText);
    expect(screen.queryByRole("heading", { name: /^Sky at / })).not.toBeInTheDocument();

    act(() => scrubWithRealArrowRight());

    const scrubbed = addMonthsClamped(FIXED_NOW, 1);
    const completeText = `As of ${formatSkyDate(scrubbed)} at ${formatSkyTime(scrubbed)} · scrubbed`;
    const stamp = screen.getByTestId("live-sky-as-of");
    expect(stamp).toHaveTextContent(completeText);
    expect(stamp.parentElement).toHaveClass(
      "flex-col",
      "min-w-0",
      "gap-1",
      "sm:flex-row",
      "sm:items-baseline",
      "sm:justify-between",
    );
    expect(stamp).toHaveClass("min-w-0", "max-w-full", "break-words", "tabular-nums", "text-foreground/80", "sm:shrink-0");
    expect(stamp).not.toHaveClass("shrink-0");
    expect(mockLocalSkyProps.at(-1)?.date).toBe(mockDateStates.at(-1)?.date);
    expect(jest.mocked(buildLiveSky).mock.calls.at(-1)?.[0]).toBe(mockLocalSkyProps.at(-1)?.date);
    expect(global.fetch).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /back to today/i }));
    expect(screen.getByTestId("live-sky-as-of")).toHaveTextContent(liveText);
    expect(screen.getByTestId("live-sky-as-of")).not.toHaveTextContent(completeText);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("mounts the real no-place local panel below the global scrubber on the exact shared instant", () => {
    global.fetch = jest.fn() as unknown as typeof fetch;

    renderLiveSky();

    const localHeading = screen.getByRole("heading", {
      name: "The sky over your chosen place",
    });
    const slider = screen.getByRole("slider", { name: /sky time/i });
    expect(slider.compareDocumentPosition(localHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "City, state or country" })).toBeInTheDocument();
    expect(screen.getByText(/Global rashi and nakshatra positions do not change with place/i)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /^Sky at / })).not.toBeInTheDocument();
    expect(screen.queryAllByTestId("overhead-body-row")).toHaveLength(0);
    expect(global.fetch).not.toHaveBeenCalled();
    expect(mockLocalSkyProps.at(-1)?.date).toBe(mockDateStates.at(-1)?.date);
    expect(mockLocalSkyProps.at(-1)?.isLive).toBe(true);
  });

  it("hands the exact scrubbed and returned-to-today date/live state to the local panel", () => {
    renderLiveSky();

    act(() => scrubToScrubbedInstant());
    expect(mockLocalSkyProps.at(-1)?.date).toBe(mockDateStates.at(-1)?.date);
    expect(mockLocalSkyProps.at(-1)?.isLive).toBe(false);
    expect(mockLocalSkyProps.at(-1)?.date).toEqual(addMonthsClamped(FIXED_NOW, 1));

    fireEvent.click(screen.getByRole("button", { name: /back to today/i }));
    expect(mockLocalSkyProps.at(-1)?.date).toBe(mockDateStates.at(-1)?.date);
    expect(mockLocalSkyProps.at(-1)?.isLive).toBe(true);
    expect(mockLocalSkyProps.at(-1)?.date).toEqual(FIXED_NOW);
  });

  it("keeps the global engine payload and orrery props untouched when a real place is selected", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            label: "Bengaluru, Karnataka, India",
            lat: 12.9715987,
            lng: 77.5945667,
            placeKind: "locality",
          },
          {
            label: "Karnataka, India",
            lat: 15.3172775,
            lng: 75.7138884,
            placeKind: "administrative-area",
          },
        ],
      }),
    }) as unknown as typeof fetch;

    renderLiveSky();
    const pristinePayload = JSON.stringify({
      orbs: VIEW.orbs,
      grahas: VIEW.grahas,
      moon: VIEW.moon,
    });
    const initialOrbs = mockOrreryProps.at(-1)?.orbs;
    const pristineGlobalText = screen.getAllByTestId("graha-row").map((row) => row.textContent);

    fireEvent.change(screen.getByRole("textbox", { name: "City, state or country" }), {
      target: { value: "Bengaluru" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Find places" }));
    const choice = await screen.findByRole("button", {
      name: "Use Bengaluru, Karnataka, India",
    });
    await act(async () => fireEvent.click(choice));

    expect(screen.getByRole("heading", { name: "Sky at Bengaluru, Karnataka, India" })).toBeInTheDocument();
    const builtView = jest.mocked(buildLiveSky).mock.results.at(-1)?.value as LiveSkyView;
    expect(JSON.stringify({ orbs: builtView.orbs, grahas: builtView.grahas, moon: builtView.moon })).toBe(pristinePayload);
    expect(mockOrreryProps.at(-1)?.orbs).toBe(initialOrbs);
    expect(mockOrreryProps.at(-1)?.orbs).toEqual(VIEW.orbs);
    expect(screen.getAllByTestId("graha-row").map((row) => row.textContent)).toEqual(pristineGlobalText);

    fireEvent.click(screen.getByRole("button", { name: "Find places" }));
    const administrativeChoice = await screen.findByRole("button", { name: "Use Karnataka, India" });
    await act(async () => fireEvent.click(administrativeChoice));
    expect(screen.getByText("Provider representative point; not representative of the entire region.")).toBeInTheDocument();
    expect(screen.getByText("Observer: 15.3173° N, 75.7139° E")).toBeInTheDocument();
    expect(mockOrreryProps.at(-1)?.orbs).toBe(initialOrbs);
    expect(screen.getByText(/Global rashi and nakshatra positions do not change with place/i)).toBeInTheDocument();
    expect(screen.getAllByTestId("graha-row").map((row) => row.textContent)).toEqual(pristineGlobalText);
  });

  it("keeps one actual selected-place shared Date between global/local views while the long stamp reflows", async () => {
    const overheadResponses: SkyOverheadResponse[] = [];
    global.fetch = jest.fn(async (url: string, options: RequestInit) => {
      if (url === "/api/sky/places/search") {
        return {
          ok: true, status: 200,
          json: async () => ({ candidates: [{ label: "Bengaluru, Karnataka, India", lat: 12.9715987, lng: 77.5945667, placeKind: "locality" }] }),
        } as Response;
      }
      const body = JSON.parse(String(options.body)) as { asOf: string };
      const names = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
      const response: SkyOverheadResponse = {
        asOf: body.asOf,
        timeZoneName: "Asia/Kolkata",
        timeDisplayBasis: "selected-place",
        altitudeModel: "geometric-sea-level",
        bodies: names.map((bodyName, index) => ({
          body: bodyName as SkyOverheadResponse["bodies"][number]["body"],
          trueAltitudeDeg: index - 3,
          azimuthDeg: index * 15,
          aboveHorizon: index > 3,
        })) as SkyOverheadResponse["bodies"],
      };
      overheadResponses.push(response);
      return { ok: true, status: 200, json: async () => response } as Response;
    }) as unknown as typeof fetch;

    renderLiveSky();
    fireEvent.change(screen.getByRole("textbox", { name: "City, state or country" }), { target: { value: "Bengaluru" } });
    fireEvent.click(screen.getByRole("button", { name: "Find places" }));
    const choice = await screen.findByRole("button", { name: "Use Bengaluru, Karnataka, India" });
    await act(async () => fireEvent.click(choice));
    expect(await screen.findAllByTestId("overhead-body-row")).toHaveLength(7);

    act(() => scrubWithRealArrowRight());

    const scrubbed = addMonthsClamped(FIXED_NOW, 1);
    const sharedDate = mockLocalSkyProps.at(-1)?.date;
    expect(sharedDate).toBe(mockDateStates.at(-1)?.date);
    expect(sharedDate).toEqual(scrubbed);
    expect(jest.mocked(buildLiveSky).mock.calls.at(-1)?.[0]).toBe(sharedDate);
    expect(screen.getByTestId("live-sky-as-of")).toHaveTextContent(
      `As of ${formatSkyDate(scrubbed)} at ${formatSkyTime(scrubbed)} · scrubbed`,
    );

    await act(async () => jest.advanceTimersByTime(250));
    const settled = overheadResponses.at(-1);
    if (settled === undefined) throw new Error("The controlled selected-place response was not exercised");
    expect(settled.asOf).toBe(scrubbed.toISOString());
    expect(screen.getByText(formatSkyLocalTime(settled).text, { exact: false })).toBeInTheDocument();
    expect(screen.getAllByTestId("graha-row")).toHaveLength(8);

    fireEvent.click(screen.getByRole("button", { name: /back to today/i }));
    expect(mockLocalSkyProps.at(-1)?.date).toBe(mockDateStates.at(-1)?.date);
    expect(mockLocalSkyProps.at(-1)?.date).toBe(jest.mocked(buildLiveSky).mock.calls.at(-1)?.[0]);
    expect(mockLocalSkyProps.at(-1)?.isLive).toBe(true);
    expect(screen.getByTestId("live-sky-as-of")).toHaveTextContent(`As of ${formatSkyTime(VIEW.asOf)}`);

    await act(async () => jest.advanceTimersByTime(250));
    const returnedResponse = overheadResponses.at(-1);
    if (returnedResponse === undefined) throw new Error("The return-to-today response was not exercised");
    const returnedDate = mockLocalSkyProps.at(-1)?.date;
    expect(returnedDate).toBeInstanceOf(Date);
    if (returnedDate === null || returnedDate === undefined) throw new Error("The shared return-to-today Date was not exercised");
    expect(returnedResponse.asOf).toBe(returnedDate.toISOString());
    expect(await screen.findByText(formatSkyLocalTime(returnedResponse).text, { exact: false })).toBeInTheDocument();
  });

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
