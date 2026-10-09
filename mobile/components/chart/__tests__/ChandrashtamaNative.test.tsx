import { render, screen } from "@testing-library/react-native";

import type { ThemeColors } from "@/lib/theme";
import type { TransitPlanetAnalytics } from "@/lib/transit-lenses";

import { chandrashtamaHouseFor, type TransitRenderProps } from "../transit/geometry";
import { TransitNorthChartNative } from "../transit/TransitNorthChartNative";

const colors = new Proxy({}, { get: () => "#888888" }) as ThemeColors;

const moon = (houseFromLagna: number, houseFromMoon: number) =>
  ({ houseFromLagna, houseFromMoon }) as TransitPlanetAnalytics;

function renderNorth(chandrashtamaHouse: number | null) {
  const props = {
    viewMode: "lagna",
    baselines: { lagnaSignIndex: 7, moonSignIndex: 0 },
    planets: [],
    moon: {},
    analytics: { moon: moon(8, 3) },
    inspectedHouse: 8,
    chandrashtamaHouse,
    onSelectHouse: () => {},
    colors,
  } as unknown as TransitRenderProps & { colors: ThemeColors };
  return render(<TransitNorthChartNative {...props} />);
}

// BUG-019: Chandrashtama is the 8th from the natal Moon, not from Lagna.
describe("chandrashtamaHouseFor (mobile)", () => {
  it("Moon lens: always house 8", () => {
    expect(chandrashtamaHouseFor("moon", moon(3, 3))).toBe(8);
  });

  it("Lagna lens: only the Moon's own house, and only while 8th from the natal Moon", () => {
    expect(chandrashtamaHouseFor("lagna", moon(8, 3))).toBeNull();
    expect(chandrashtamaHouseFor("lagna", moon(4, 8))).toBe(4);
  });
});

// react-native-svg renders text as native spans, so assert on the rendered tree.
const renderedTree = () => JSON.stringify(screen.toJSON());

describe("TransitNorthChartNative Chandrashtama marking", () => {
  it("marks no house when none is passed (Lagna lens, Moon not in Chandrashtama)", () => {
    renderNorth(null);
    expect(renderedTree()).toContain('"H8"');
    expect(renderedTree()).not.toContain("⚠");
  });

  it("marks exactly the house it is given", () => {
    renderNorth(4);
    expect(renderedTree()).toContain("H4 ⚠");
    expect(renderedTree()).not.toContain("H8 ⚠");
    expect(renderedTree()).toContain('"H8"');
  });
});
