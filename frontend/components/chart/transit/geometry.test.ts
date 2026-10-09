import { chandrashtamaHouseFor } from "./geometry";
import type { TransitPlanetAnalytics } from "@/lib/transit-lenses";

const moon = (houseFromLagna: number, houseFromMoon: number) =>
  ({ houseFromLagna, houseFromMoon }) as TransitPlanetAnalytics;

describe("chandrashtamaHouseFor (BUG-019)", () => {
  it("Moon lens: always house 8 (the 8th from the natal Moon)", () => {
    expect(chandrashtamaHouseFor("moon", moon(3, 3))).toBe(8);
    expect(chandrashtamaHouseFor("moon", moon(5, 8))).toBe(8);
  });

  it("Lagna lens: nothing is marked unless the Moon is 8th from the natal Moon", () => {
    expect(chandrashtamaHouseFor("lagna", moon(8, 3))).toBeNull();
    expect(chandrashtamaHouseFor("lagna", moon(1, 12))).toBeNull();
  });

  it("Lagna lens: marks the Moon's own Lagna house while it is in Chandrashtama", () => {
    expect(chandrashtamaHouseFor("lagna", moon(4, 8))).toBe(4);
    expect(chandrashtamaHouseFor("lagna", moon(8, 8))).toBe(8);
  });
});
