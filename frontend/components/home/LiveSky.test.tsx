/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { createElement } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";

import { LiveSky } from "./LiveSky";
import { AAKASH_CITIES, DEFAULT_AAKASH_CITY, buildAakashSky } from "@/lib/aakash-sky";

const FIXED_NOW = new Date("2026-12-01T09:15:00Z");

describe("LiveSky (Aakash · The Sky Over You)", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.useFakeTimers({ now: FIXED_NOW });
    global.fetch = jest.fn() as unknown as typeof fetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.useRealTimers();
  });

  it("renders only the SSR skeleton before mount with no time-dependent values", () => {
    const view = buildAakashSky(FIXED_NOW, DEFAULT_AAKASH_CITY);
    const serverMarkup = renderToString(createElement(LiveSky));

    expect(serverMarkup).toContain("live-sky-skeleton");
    expect(serverMarkup).not.toContain("aakash-horizon-view");
    expect(serverMarkup).not.toContain("nakshatra-patti");
    expect(serverMarkup).not.toContain("live-sky-as-of");
    expect(serverMarkup).not.toContain(view.moon.nakshatraName);

    render(createElement(LiveSky));
    expect(screen.queryByTestId("live-sky-skeleton")).not.toBeInTheDocument();
    expect(screen.getByTestId("aakash-horizon-view")).toBeInTheDocument();
    expect(screen.getByTestId("nakshatra-patti")).toBeInTheDocument();
  });

  it("computes the full local sky, horizon dome, 5-fact Panchang, and Nakshatra Patti with zero network calls", () => {
    const expected = buildAakashSky(FIXED_NOW, DEFAULT_AAKASH_CITY);
    render(createElement(LiveSky));

    expect(global.fetch).not.toHaveBeenCalled();

    // Horizon dome plots all 9 bodies
    for (const body of expected.bodies) {
      expect(
        screen.getByTestId(`horizon-body-${body.name.toLowerCase()}`),
      ).toBeInTheDocument();
    }

    // 5-fact Panchang strip includes Vaar, Tithi, Chandra Nakshatra, Lagna Rising, and In-sky summary
    const panchang = screen.getByTestId("aakash-panchang-grid");
    expect(panchang).toHaveTextContent(expected.vaar.sanskrit);
    expect(panchang).toHaveTextContent(expected.moon.tithiName);
    expect(panchang).toHaveTextContent(expected.moon.nakshatraName);
    expect(panchang).toHaveTextContent(expected.lagna.signName);

    // Ephemeris list renders all 9 Vedic grahas
    const rows = screen.getAllByTestId("graha-row");
    expect(rows).toHaveLength(9);
  });

  it("switches cities instantly and updates local time, Lagna, and above-horizon sky without failing", () => {
    const nyc = AAKASH_CITIES.find((c) => c.id === "new-york")!;
    const nycExpected = buildAakashSky(FIXED_NOW, nyc);

    render(createElement(LiveSky));

    const select = screen.getByRole("combobox", { name: /choose city/i });
    fireEvent.change(select, { target: { value: "new-york" } });

    expect(screen.getByTestId("live-sky-as-of")).toHaveTextContent(nycExpected.localTimeText);
    expect(screen.getByTestId("aakash-panchang-grid")).toHaveTextContent(nycExpected.lagna.signName);
    expect(screen.getByTestId("aakash-above-horizon-summary")).toHaveTextContent(
      /Up in New York now/i,
    );
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("supports scrubbing time, stepping +6h, playing animation, and resetting back to Now", () => {
    render(createElement(LiveSky));

    const initialStamp = screen.getByTestId("live-sky-as-of").textContent;
    expect(screen.queryByRole("button", { name: /^Now$/i })).not.toBeInTheDocument();

    // Scrub time forward by +360 minutes (+6h)
    const slider = screen.getByRole("slider", { name: /sky time/i });
    fireEvent.change(slider, { target: { value: "360" } });

    expect(screen.getByTestId("live-sky-as-of").textContent).not.toBe(initialStamp);
    expect(screen.getByRole("button", { name: /^Now$/i })).toBeInTheDocument();

    // Reset back to Now
    fireEvent.click(screen.getByRole("button", { name: /^Now$/i }));
    expect(screen.queryByRole("button", { name: /^Now$/i })).not.toBeInTheDocument();
    expect(screen.getByTestId("live-sky-as-of").textContent).toBe(initialStamp);

    // Play sky animation advances the clock smoothly
    fireEvent.click(screen.getByRole("button", { name: /play sky animation/i }));
    act(() => {
      jest.advanceTimersByTime(360);
    });
    expect(screen.getByTestId("live-sky-as-of").textContent).not.toBe(initialStamp);

    // Pause stops advancing
    fireEvent.click(screen.getByRole("button", { name: /pause sky animation/i }));
    const pausedStamp = screen.getByTestId("live-sky-as-of").textContent;
    act(() => {
      jest.advanceTimersByTime(500);
    });
    expect(screen.getByTestId("live-sky-as-of").textContent).toBe(pausedStamp);
  });

  it("updates the Focused Graha spotlight when clicking a planet on the horizon dome or table", () => {
    render(createElement(LiveSky));

    const spotlight = screen.getByTestId("aakash-planet-spotlight");
    expect(spotlight).toHaveTextContent(/Moon in/i);

    fireEvent.click(screen.getByTestId("horizon-body-jupiter"));
    expect(screen.getByTestId("aakash-planet-spotlight")).toHaveTextContent(/Jupiter in/i);
  });
});
