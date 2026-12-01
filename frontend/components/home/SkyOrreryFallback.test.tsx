/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

import { buildLiveSky, orbPosition, type OrreryOrb } from "@/lib/live-sky";
import { ZODIAC_SIGNS, ZODIAC_SYMBOLS } from "@/lib/moon-transit-engine";
import {
  RASHI_LABEL_RADIUS,
  RASHI_RING_RADIUS,
  WHEEL_CENTER,
  SkyOrreryFallback,
  fallbackOrbitRadius,
  orbAriaLabel,
} from "./SkyOrreryFallback";

// The engine is deterministic for a given instant, so a fixed Date makes the
// rendered wheel fully predictable without fake timers.
const FIXED_NOW = new Date(2026, 11, 1, 9, 15, 0);
const VIEW = buildLiveSky(FIXED_NOW);

/**
 * Scene-space orbPosition result mapped into the SVG's pixel space: the
 * wheel centre is the viewBox centre, and -z (0 deg Aries) points up.
 */
function svgPoint(longitudeDeg: number, radius: number): { x: number; y: number } {
  const { x, z } = orbPosition(longitudeDeg, radius);
  return { x: WHEEL_CENTER + x, y: WHEEL_CENTER + z };
}

describe("SkyOrreryFallback", () => {
  it("renders exactly one marker per orb, each at its orbPosition coordinate", () => {
    render(<SkyOrreryFallback orbs={VIEW.orbs} />);

    const markers = screen.getAllByTestId("sky-orb");
    expect(markers).toHaveLength(VIEW.orbs.length);

    for (const orb of VIEW.orbs) {
      const marker = markers.find((m) => m.getAttribute("data-orb") === orb.name);
      expect(marker).toBeDefined();
      // The marker shows the engine glyph, same as the graha list.
      expect(marker).toHaveTextContent(orb.glyph);

      const circle = marker!.querySelector("circle");
      expect(circle).not.toBeNull();
      const expected = svgPoint(orb.longitude, fallbackOrbitRadius(orb.orbit));
      expect(Number(circle!.getAttribute("cx"))).toBeCloseTo(expected.x, 5);
      expect(Number(circle!.getAttribute("cy"))).toBeCloseTo(expected.y, 5);
    }
  });

  it("draws the outer ring of 12 rashi labels at their sign midpoints", () => {
    render(<SkyOrreryFallback orbs={VIEW.orbs} />);

    const labels = screen.getAllByTestId("sky-rashi-label");
    expect(labels).toHaveLength(12);
    labels.forEach((label, i) => {
      expect(label).toHaveTextContent(ZODIAC_SIGNS[i]);
      expect(label).toHaveTextContent(ZODIAC_SYMBOLS[i]);
      const expected = svgPoint(i * 30 + 15, RASHI_LABEL_RADIUS);
      expect(Number(label.getAttribute("x"))).toBeCloseTo(expected.x, 5);
      expect(Number(label.getAttribute("y"))).toBeCloseTo(expected.y, 5);
    });
  });

  it("gives every orb an accessible label in the graha-list wording", () => {
    render(<SkyOrreryFallback orbs={VIEW.orbs} />);

    for (const orb of VIEW.orbs) {
      expect(screen.getByRole("img", { name: orbAriaLabel(orb) })).toBeInTheDocument();
    }
  });

  it("labels an orb as 'Name, Rashi, Nakshatra pada N'", () => {
    const orb: OrreryOrb = {
      name: "Saturn",
      glyph: "♄",
      longitude: 5.7,
      orbit: 7,
      signName: "Pisces",
      nakshatraName: "Uttara Bhadrapada",
      pada: 3,
    };
    // The exact format the plan brief pins, independent of any instant.
    expect(orbAriaLabel(orb)).toBe("Saturn, Pisces, Uttara Bhadrapada pada 3");
    render(<SkyOrreryFallback orbs={[orb]} />);
    expect(
      screen.getByRole("img", { name: "Saturn, Pisces, Uttara Bhadrapada pada 3" }),
    ).toBeInTheDocument();
  });
});
