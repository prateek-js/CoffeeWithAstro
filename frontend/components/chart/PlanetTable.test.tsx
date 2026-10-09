/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen, within } from "@testing-library/react";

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

// BUG-015: a compact single card by default, with the outer planets collapsed
// and a toggle back to the original card grid.
describe("PlanetTable layouts (BUG-015)", () => {
  const BODIES = [
    "Ascendant", "Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn",
    "Rahu", "Ketu", "Uranus", "Neptune", "Pluto",
  ];
  const planets = BODIES.map((name, i) =>
    fakePlanet({ name, planet_id: i, sign_name: `Sign-${name}`, nakshatra_name: `Nak-${name}` }),
  );
  const rowNames = () =>
    screen.getAllByTestId(/^planet-row-/).map((row) => row.getAttribute("data-testid")!.replace("planet-row-", ""));

  it("defaults to one compact card: Ascendant first, then the nine grahas, outer planets collapsed", () => {
    render(<PlanetTable planets={planets} />);

    expect(screen.getByTestId("planet-compact-card")).toBeInTheDocument();
    expect(rowNames()).toEqual(BODIES.slice(0, 10));
    expect(screen.queryByTestId("planet-row-Uranus")).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Compact" })).toHaveAttribute("aria-selected", "true");
  });

  it("keeps every column of the old cards in each compact row", () => {
    render(<PlanetTable planets={[fakePlanet({ name: "Moon", sign_name: "Taurus", degree_in_sign: 8.75, nakshatra_name: "Rohini", pada: 3 })]} />);

    const row = within(screen.getByTestId("planet-row-Moon"));
    expect(row.getByText("Taurus")).toBeInTheDocument();
    expect(row.getByText("8.75°")).toBeInTheDocument();
    expect(row.getByText(/Rohini/)).toBeInTheDocument();
    expect(row.getByText(/pada 3/)).toBeInTheDocument();
  });

  it("keeps the dignity, karaka, retrograde and combust badges in the compact rows", () => {
    const sun = fakePlanet({ name: "Sun", longitude: 40 });
    const mercury = fakePlanet({ name: "Mercury", longitude: 44, retrograde: true, dignity: "exalted", chara_karaka: "Atmakaraka" });
    render(<PlanetTable planets={[sun, mercury]} />);

    const row = within(screen.getByTestId("planet-row-Mercury"));
    for (const text of ["Retrograde", "Combust", "exalted", "AK"]) {
      expect(row.getByText(text)).toBeInTheDocument();
    }
  });

  it("reveals and hides the outer planets with the collapsed row", () => {
    render(<PlanetTable planets={planets} />);
    const toggle = screen.getByTestId("planet-outer-toggle");

    expect(toggle).toHaveTextContent("Outer planets (Uranus, Neptune, Pluto)");
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(rowNames()).toEqual(BODIES);

    fireEvent.click(toggle);
    expect(screen.queryByTestId("planet-row-Pluto")).not.toBeInTheDocument();
  });

  it("omits the outer-planets row when the chart has none", () => {
    render(<PlanetTable planets={planets.slice(0, 10)} />);
    expect(screen.queryByTestId("planet-outer-toggle")).not.toBeInTheDocument();
  });

  it("toggles to the original card grid (every body as a card) and back", () => {
    render(<PlanetTable planets={planets} />);

    fireEvent.click(screen.getByRole("tab", { name: "Cards" }));
    expect(screen.queryByTestId("planet-compact-card")).not.toBeInTheDocument();
    expect(screen.getAllByText("Nakshatra")).toHaveLength(BODIES.length);
    expect(screen.getByText("Pluto")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Cards" })).toHaveAttribute("aria-selected", "true");

    fireEvent.click(screen.getByRole("tab", { name: "Compact" }));
    expect(screen.getByTestId("planet-compact-card")).toBeInTheDocument();
  });
});
