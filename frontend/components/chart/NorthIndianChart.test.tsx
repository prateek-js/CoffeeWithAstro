/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";

import type { ChartPlanet } from "@/types/chart";

import { NorthIndianChart } from "./NorthIndianChart";

function fakePlanet(overrides: Partial<ChartPlanet>): ChartPlanet {
  return {
    planet_id: 0,
    name: "Sun",
    longitude: 0,
    sign_index: 0,
    sign_name: "Aries",
    degree_in_sign: 0,
    nakshatra_index: 0,
    nakshatra_name: "Ashwini",
    pada: 1,
    retrograde: false,
    speed: 1,
    house_number: 1,
    ...overrides,
  };
}

describe("NorthIndianChart", () => {
  it("renders a valid SVG with all 12 house cells", () => {
    render(<NorthIndianChart planets={[]} />);

    expect(screen.getByTestId("north-indian-chart")).toBeInTheDocument();
    for (let house = 1; house <= 12; house++) {
      expect(screen.getByTestId(`north-house-${house}`)).toBeInTheDocument();
    }
  });

  it("renders a planet in house 1 inside the Lagna cell, as a real planet icon", () => {
    const planets = [fakePlanet({ name: "Sun", house_number: 1 })];

    render(<NorthIndianChart planets={planets} />);

    const lagnaCell = screen.getByTestId("north-house-1");
    expect(lagnaCell).toContainElement(screen.getByTestId("planet-Sun"));
    const icon = screen.getByRole("img", { name: "Sun icon" });
    expect(icon).toHaveAttribute("href", "/planets/sun.png");
  });

  it("falls back to the text abbreviation when a planet has no icon (e.g. the Ascendant)", () => {
    const planets = [fakePlanet({ name: "Ascendant", house_number: 1 })];

    render(<NorthIndianChart planets={planets} />);

    expect(screen.getByTestId("planet-Ascendant")).toHaveTextContent("As");
  });

  it("falls back to the text abbreviation when the icon fails to load", () => {
    const planets = [fakePlanet({ name: "Sun", house_number: 1 })];

    render(<NorthIndianChart planets={planets} />);

    const icon = screen.getByRole("img", { name: "Sun icon" });
    fireEvent.error(icon);

    expect(screen.getByTestId("planet-Sun")).toHaveTextContent("Su");
  });

  it("does not render a planet in a house it does not belong to", () => {
    const planets = [fakePlanet({ name: "Moon", house_number: 7 })];

    render(<NorthIndianChart planets={planets} />);

    const lagnaCell = screen.getByTestId("north-house-1");
    expect(lagnaCell).not.toContainElement(screen.queryByTestId("planet-Moon"));
    const seventhCell = screen.getByTestId("north-house-7");
    expect(seventhCell).toContainElement(screen.getByTestId("planet-Moon"));
  });

  it("marks retrograde planets with a (R) badge next to the icon", () => {
    const planets = [
      fakePlanet({ name: "Saturn", house_number: 5, retrograde: true }),
    ];

    render(<NorthIndianChart planets={planets} />);

    expect(screen.getByTestId("planet-Saturn")).toHaveTextContent("(R)");
  });

  it("renders a colored glow on aspected houses, keyed by nature", () => {
    const aspectedHouses = new Map<number, "positive" | "negative">([
      [3, "positive"],
      [9, "negative"],
    ]);

    render(<NorthIndianChart planets={[]} aspectedHouses={aspectedHouses} />);

    expect(screen.getByTestId("north-house-3-aspect-positive")).toBeInTheDocument();
    expect(screen.getByTestId("north-house-9-aspect-negative")).toBeInTheDocument();
    expect(screen.queryByTestId(/north-house-5-aspect/)).not.toBeInTheDocument();
  });

  it("draws an arrow from each aspecting house to the selected house", () => {
    const aspectedHouses = new Map<number, "positive" | "negative">([
      [3, "positive"],
      [9, "negative"],
    ]);

    render(
      <NorthIndianChart
        planets={[]}
        selectedHouse={7}
        aspectedHouses={aspectedHouses}
      />,
    );

    expect(screen.getByTestId("north-aspect-arrow-3-7")).toBeInTheDocument();
    expect(screen.getByTestId("north-aspect-arrow-9-7")).toBeInTheDocument();
    expect(screen.queryByTestId("north-aspect-arrow-5-7")).not.toBeInTheDocument();
  });

  it("does not draw arrows when no house is selected", () => {
    const aspectedHouses = new Map<number, "positive" | "negative">([[3, "positive"]]);

    render(<NorthIndianChart planets={[]} aspectedHouses={aspectedHouses} />);

    expect(screen.queryByTestId(/north-aspect-arrow-/)).not.toBeInTheDocument();
  });

  it("shows a ×N count badge only when more than one planet casts from the source house", () => {
    const aspectedHouses = new Map<number, "positive" | "negative">([
      [3, "negative"],
      [9, "positive"],
    ]);
    const aspectCounts = new Map<number, number>([[3, 2], [9, 1]]);

    render(
      <NorthIndianChart
        planets={[]}
        selectedHouse={7}
        aspectedHouses={aspectedHouses}
        aspectCounts={aspectCounts}
      />,
    );

    expect(screen.getByTestId("north-aspect-arrow-3-7")).toHaveTextContent("×2");
    expect(screen.getByTestId("north-aspect-arrow-9-7")).not.toHaveTextContent("×");
  });
});
