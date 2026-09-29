/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";

import type { ChartPlanet } from "@/types/chart";

import { SouthIndianChart } from "./SouthIndianChart";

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

describe("SouthIndianChart", () => {
  it("renders a valid SVG with all 12 fixed-sign cells labeled", () => {
    render(<SouthIndianChart planets={[]} />);

    expect(screen.getByTestId("south-indian-chart")).toBeInTheDocument();
    for (let signIndex = 0; signIndex <= 11; signIndex++) {
      expect(
        screen.getByTestId(`south-sign-${signIndex}`),
      ).toBeInTheDocument();
    }
    expect(screen.getByTestId("south-sign-0")).toHaveTextContent("Aries");
  });

  it("renders a planet in Aries inside the Aries cell, as a real planet icon", () => {
    const planets = [
      fakePlanet({ name: "Mars", sign_index: 0, sign_name: "Aries" }),
    ];

    render(<SouthIndianChart planets={planets} />);

    const ariesCell = screen.getByTestId("south-sign-0");
    expect(ariesCell).toContainElement(screen.getByTestId("planet-Mars"));
    const icon = screen.getByRole("img", { name: "Mars icon" });
    expect(icon).toHaveAttribute("href", "/planets/mars.png");
  });

  it("falls back to the text abbreviation when a planet has no icon (e.g. the Ascendant)", () => {
    const planets = [
      fakePlanet({ name: "Ascendant", sign_index: 0, sign_name: "Aries" }),
    ];

    render(<SouthIndianChart planets={planets} />);

    expect(screen.getByTestId("planet-Ascendant")).toHaveTextContent("As");
  });

  it("falls back to the text abbreviation when the icon fails to load", () => {
    const planets = [
      fakePlanet({ name: "Mars", sign_index: 0, sign_name: "Aries" }),
    ];

    render(<SouthIndianChart planets={planets} />);

    const icon = screen.getByRole("img", { name: "Mars icon" });
    fireEvent.error(icon);

    expect(screen.getByTestId("planet-Mars")).toHaveTextContent("Ma");
  });

  it("does not render a planet in a sign cell it does not belong to", () => {
    const planets = [
      fakePlanet({ name: "Venus", sign_index: 6, sign_name: "Libra" }),
    ];

    render(<SouthIndianChart planets={planets} />);

    const ariesCell = screen.getByTestId("south-sign-0");
    expect(ariesCell).not.toContainElement(screen.queryByTestId("planet-Venus"));
    const libraCell = screen.getByTestId("south-sign-6");
    expect(libraCell).toContainElement(screen.getByTestId("planet-Venus"));
  });

  it("renders a colored glow on aspected houses, keyed by nature", () => {
    // No Ascendant planet present, so house number = sign_index + 1.
    const aspectedHouses = new Map<number, "positive" | "negative">([
      [3, "positive"], // signIndex 2, Gemini
      [9, "negative"], // signIndex 8, Sagittarius
    ]);

    render(<SouthIndianChart planets={[]} aspectedHouses={aspectedHouses} />);

    expect(screen.getByTestId("south-sign-2-aspect-positive")).toBeInTheDocument();
    expect(screen.getByTestId("south-sign-8-aspect-negative")).toBeInTheDocument();
    expect(screen.queryByTestId(/south-sign-4-aspect/)).not.toBeInTheDocument();
  });

  it("draws an arrow from each aspecting house to the selected house", () => {
    // No Ascendant planet present, so house number = sign_index + 1.
    const aspectedHouses = new Map<number, "positive" | "negative">([
      [3, "positive"],
      [9, "negative"],
    ]);

    render(
      <SouthIndianChart
        planets={[]}
        selectedHouse={7}
        aspectedHouses={aspectedHouses}
      />,
    );

    expect(screen.getByTestId("south-aspect-arrow-3-7")).toBeInTheDocument();
    expect(screen.getByTestId("south-aspect-arrow-9-7")).toBeInTheDocument();
    expect(screen.queryByTestId("south-aspect-arrow-5-7")).not.toBeInTheDocument();
  });

  it("does not draw arrows when no house is selected", () => {
    const aspectedHouses = new Map<number, "positive" | "negative">([[3, "positive"]]);

    render(<SouthIndianChart planets={[]} aspectedHouses={aspectedHouses} />);

    expect(screen.queryByTestId(/south-aspect-arrow-/)).not.toBeInTheDocument();
  });

  it("shows a ×N count badge only when more than one planet casts from the source house", () => {
    const aspectedHouses = new Map<number, "positive" | "negative">([
      [3, "negative"],
      [9, "positive"],
    ]);
    const aspectCounts = new Map<number, number>([[3, 2], [9, 1]]);

    render(
      <SouthIndianChart
        planets={[]}
        selectedHouse={7}
        aspectedHouses={aspectedHouses}
        aspectCounts={aspectCounts}
      />,
    );

    expect(screen.getByTestId("south-aspect-arrow-3-7")).toHaveTextContent("×2");
    expect(screen.getByTestId("south-aspect-arrow-9-7")).not.toHaveTextContent("×");
  });
});
