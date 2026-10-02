/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

import type { ChartPlanet } from "@/types/chart";

import { PlanetTable } from "./PlanetTable";

function fakePlanet(overrides: Partial<ChartPlanet>): ChartPlanet {
  return {
    planet_id: 0,
    name: "Sun",
    longitude: 10,
    sign_index: 0,
    sign_name: "Aries",
    degree_in_sign: 10.5,
    nakshatra_index: 0,
    nakshatra_name: "Ashwini",
    pada: 1,
    retrograde: false,
    speed: 1,
    house_number: 1,
    ...overrides,
  };
}

describe("PlanetTable", () => {
  it("renders planetary positions and degrees correctly", () => {
    const planets = [
      fakePlanet({ name: "Sun", degree_in_sign: 15.24 }),
      fakePlanet({ name: "Moon", sign_name: "Taurus", degree_in_sign: 8.75 }),
    ];

    render(<PlanetTable planets={planets} />);

    expect(screen.getByText("Sun")).toBeInTheDocument();
    expect(screen.getByText("15.24°")).toBeInTheDocument();
    expect(screen.getByText("Moon")).toBeInTheDocument();
    expect(screen.getByText("8.75°")).toBeInTheDocument();
  });

  it("never displays Retrograde badge for Rahu or Ketu even if retrograde is true", () => {
    const planets = [
      fakePlanet({ name: "Rahu", retrograde: true }),
      fakePlanet({ name: "Ketu", retrograde: true }),
    ];

    render(<PlanetTable planets={planets} />);

    expect(screen.queryByText("Retrograde")).not.toBeInTheDocument();
  });

  it("displays Retrograde badge for normal retrograde planets like Saturn", () => {
    const planets = [fakePlanet({ name: "Saturn", retrograde: true })];

    render(<PlanetTable planets={planets} />);

    expect(screen.getByText("Retrograde")).toBeInTheDocument();
  });

  it("displays Combust badge when a planet is within 8° of Sun", () => {
    const sun = fakePlanet({ name: "Sun", longitude: 40 });
    const mercury = fakePlanet({ name: "Mercury", longitude: 44 }); // 4° diff => Combust
    const mars = fakePlanet({ name: "Mars", longitude: 80 }); // 40° diff => Not combust

    render(<PlanetTable planets={[sun, mercury, mars]} />);

    expect(screen.getByText("Combust")).toBeInTheDocument();
  });
});
