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

  it("draws an arrow from the selected house to each aspected target house", () => {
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

    expect(screen.getByTestId("north-aspect-arrow-7-3")).toBeInTheDocument();
    expect(screen.getByTestId("north-aspect-arrow-7-9")).toBeInTheDocument();
    expect(screen.queryByTestId("north-aspect-arrow-7-5")).not.toBeInTheDocument();
  });

  it("draws arrows from each aspecting house into the selected house when aspectDirection is incoming", () => {
    const aspectedHouses = new Map<number, "positive" | "negative">([
      [3, "positive"],
      [9, "negative"],
    ]);

    render(
      <NorthIndianChart
        planets={[]}
        selectedHouse={7}
        aspectedHouses={aspectedHouses}
        aspectDirection="incoming"
      />,
    );

    expect(screen.getByTestId("north-aspect-arrow-3-7")).toBeInTheDocument();
    expect(screen.getByTestId("north-aspect-arrow-9-7")).toBeInTheDocument();
    expect(screen.queryByTestId("north-aspect-arrow-7-3")).not.toBeInTheDocument();
    expect(screen.queryByTestId("north-aspect-arrow-7-9")).not.toBeInTheDocument();
  });

  it("does not draw arrows when no house is selected", () => {
    const aspectedHouses = new Map<number, "positive" | "negative">([[3, "positive"]]);

    render(<NorthIndianChart planets={[]} aspectedHouses={aspectedHouses} />);

    expect(screen.queryByTestId(/north-aspect-arrow-/)).not.toBeInTheDocument();
  });

  it("shows a ×N count badge only when more than one aspect hits the target house", () => {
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

    expect(screen.getByTestId("north-aspect-arrow-7-3")).toHaveTextContent("×2");
    expect(screen.getByTestId("north-aspect-arrow-7-9")).not.toHaveTextContent("×");
  });

  it("never marks Rahu or Ketu as retrograde even if retrograde flag is true", () => {
    const planets = [
      fakePlanet({ name: "Rahu", house_number: 2, retrograde: true }),
      fakePlanet({ name: "Ketu", house_number: 8, retrograde: true }),
    ];

    render(<NorthIndianChart planets={planets} />);

    expect(screen.getByTestId("planet-Rahu")).not.toHaveTextContent("(R)");
    expect(screen.getByTestId("planet-Ketu")).not.toHaveTextContent("(R)");
  });

  it("displays a hover card with planet name, degree, and status badges on mouse enter", () => {
    const planets = [
      fakePlanet({ name: "Sun", longitude: 10, house_number: 1 }),
      fakePlanet({
        name: "Saturn",
        longitude: 195,
        sign_index: 6,
        sign_name: "Libra",
        degree_in_sign: 15.25,
        house_number: 7,
        retrograde: true,
      }),
      fakePlanet({
        name: "Mercury",
        longitude: 14,
        sign_index: 0,
        sign_name: "Aries",
        degree_in_sign: 14.0,
        house_number: 1,
        retrograde: false,
      }),
    ];

    render(<NorthIndianChart planets={planets} />);

    // Hover Saturn (Retrograde + Exalted)
    fireEvent.mouseEnter(screen.getByTestId("planet-Saturn"));

    const hoverCard = screen.getByTestId("planet-hover-card");
    expect(hoverCard).toBeInTheDocument();
    expect(hoverCard).toHaveTextContent("Saturn");
    expect(hoverCard).toHaveTextContent("15.25°");
    expect(screen.getByTestId("status-retrograde")).toHaveTextContent("Retrograde");
    expect(screen.getByTestId("status-exalted")).toHaveTextContent("Exalted");

    // Hover Mercury (Combust)
    fireEvent.mouseEnter(screen.getByTestId("planet-Mercury"));
    expect(screen.getByTestId("planet-hover-card")).toHaveTextContent("Mercury");
    expect(screen.getByTestId("planet-hover-card")).toHaveTextContent("14.00°");
    expect(screen.getByTestId("status-combust")).toHaveTextContent("Combust");

    // Mouse leave removes card
    fireEvent.mouseLeave(screen.getByTestId("planet-Mercury"));
    expect(screen.queryByTestId("planet-hover-card")).not.toBeInTheDocument();
  });

  it("suppresses degree-bearing hover details when reduced precision is requested", () => {
    render(<NorthIndianChart
      planets={[fakePlanet({ name: "Saturn", degree_in_sign: 15.25, house_number: 7 })]}
      showPlanetHoverDetails={false}
    />);
    fireEvent.mouseEnter(screen.getByTestId("planet-Saturn"));
    expect(screen.queryByTestId("planet-hover-card")).not.toBeInTheDocument();
    expect(screen.queryByText("15.25°")).not.toBeInTheDocument();
  });

  it("simultaneously renders both positive and negative arrows when houseAspectPairs has mixed aspects", () => {
    const aspectedHouses = new Map<number, "mixed">([[7, "mixed"]]);
    const houseAspectPairs = new Map([[7, { positiveCount: 1, negativeCount: 1 }]]);

    render(
      <NorthIndianChart
        planets={[]}
        selectedHouse={1}
        aspectedHouses={aspectedHouses}
        houseAspectPairs={houseAspectPairs}
        aspectDirection="outgoing"
      />,
    );

    const group = screen.getByTestId("north-aspect-arrow-1-7");
    expect(group).toBeInTheDocument();
    expect(screen.getByTestId("north-aspect-arrow-1-7-positive")).toBeInTheDocument();
    expect(screen.getByTestId("north-aspect-arrow-1-7-negative")).toBeInTheDocument();
  });
});
