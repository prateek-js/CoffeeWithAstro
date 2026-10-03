import {
  rotateChart,
  rotatedHouseNumber,
  signIndexOfHouse,
} from "@/lib/chart-rotation";
import type { ChartPlanet } from "@/types/chart";

function planet(name: string, sign_index: number, house_number: number): ChartPlanet {
  return {
    planet_id: 0,
    name,
    longitude: sign_index * 30 + 10,
    sign_index,
    sign_name: "",
    degree_in_sign: 10,
    nakshatra_index: 0,
    nakshatra_name: "",
    pada: 1,
    retrograde: false,
    speed: 1,
    house_number,
  };
}

// Taurus lagna (sign 1): Sun in Taurus (H1), Moon in Libra (H6), Saturn in Aries (H12).
const planets = [
  planet("Ascendant", 1, 1),
  planet("Sun", 1, 1),
  planet("Moon", 6, 6),
  planet("Saturn", 0, 12),
];

describe("chart rotation", () => {
  it("leaves the chart untouched when house 1 is the origin", () => {
    const result = rotateChart(planets, 1);
    expect(result.planets).toBe(planets);
    expect(result.ascSignIndex).toBe(1);
  });

  it("renumbers houses so the chosen house becomes house 1", () => {
    const result = rotateChart(planets, 7);
    const byName = Object.fromEntries(result.planets.map((p) => [p.name, p.house_number]));
    expect(byName.Moon).toBe(12); // natal H6 is one house before H7
    expect(byName.Sun).toBe(7); // natal H1 is the 7th house from H7
    expect(byName.Saturn).toBe(6);
  });

  it("re-labels the lagna sign from the chosen house (Taurus lagna, H7 = Scorpio)", () => {
    expect(rotateChart(planets, 7).ascSignIndex).toBe(7);
    expect(signIndexOfHouse(1, 12)).toBe(0);
  });

  it("does not mutate the input planets", () => {
    rotateChart(planets, 4);
    expect(planets[1].house_number).toBe(1);
  });

  it("keeps the natal Ascendant's own sign", () => {
    const asc = rotateChart(planets, 4).planets.find((p) => p.name === "Ascendant");
    expect(asc?.sign_index).toBe(1);
    expect(asc?.house_number).toBe(10);
  });

  it("wraps house arithmetic for every origin", () => {
    for (let origin = 1; origin <= 12; origin++) {
      expect(rotatedHouseNumber(origin, origin)).toBe(1);
      expect(rotatedHouseNumber(((origin + 10) % 12) + 1, origin)).toBe(12);
    }
  });
});
