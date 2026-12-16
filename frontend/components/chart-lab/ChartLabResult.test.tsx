/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ChartPlanet } from "@/types/chart";
import { ChartLabResult } from "./ChartLabResult";
import { parseChartText } from "@/lib/chart-lab/parse-chart-text";
import { placementsToChartPlanets } from "@/lib/chart-lab/placements-to-chart";

const planets: ChartPlanet[] = [
  {
    planet_id: 1, name: "Moon", longitude: 45, sign_index: 1, sign_name: "Taurus",
    degree_in_sign: 15, nakshatra_index: 3, nakshatra_name: "Rohini", pada: 2,
    retrograde: false, speed: 12, house_number: 2,
  },
  {
    planet_id: 6, name: "Saturn", longitude: 195, sign_index: 6, sign_name: "Libra",
    degree_in_sign: 15, nakshatra_index: 14, nakshatra_name: "Swati", pada: 3,
    retrograde: true, speed: -1, house_number: 5,
  },
];

const dasha = {
  startLord: "Moon",
  balanceYears: 6.25,
  approximate: true,
  sequence: [
    { lord: "Moon", years: 10 },
    { lord: "Mars", years: 7 },
  ],
};

describe("ChartLabResult", () => {
  it("shows chart orientation, summaries, placements and approximate dasha", () => {
    render(<ChartLabResult
      planets={planets}
      ascSignIndex={0}
      dasha={dasha}
      unplaced={["Sun"]}
      profile="ASTROLOGER"
    />);

    expect(screen.getByTestId("north-indian-chart")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "South Indian" }));
    expect(screen.getByTestId("south-indian-chart")).toBeInTheDocument();
    expect(screen.getByText("Lagna")).toBeInTheDocument();
    expect(screen.getByTestId("chart-ascendant-sign")).toHaveTextContent("Aries");
    expect(screen.getByText(/Rohini \(Pada 2\)/)).toBeInTheDocument();
    expect(screen.getByRole("table")).toHaveTextContent("Saturn");
    expect(screen.getByRole("table")).toHaveTextContent("5th Bhava");
    expect(screen.getByRole("table")).toHaveTextContent("℞");
    expect(screen.getByText(/6.25 years/)).toBeInTheDocument();
    expect(screen.getByText(/approximate/i)).toBeInTheDocument();
    expect(screen.getByText(/Mars.*7 years/)).toBeInTheDocument();
    expect(screen.getByText(/Not placed yet: Sun/)).toBeInTheDocument();
  });

  it("keeps sign-only precision and unset-ascendant state out of charts and hover", () => {
    const parsed = parseChartText("Moon in Taurus");
    const converted = placementsToChartPlanets(parsed);
    const { container } = render(<ChartLabResult
      planets={converted.planets}
      ascSignIndex={converted.ascSignIndex}
      dasha={null}
      profile="ASTROLOGER"
    />);
    expect(screen.getByTestId("chart-ascendant-sign")).toHaveTextContent("Not set");
    expect(screen.getByTestId("north-indian-chart-wrapper")).toHaveAttribute("data-ascendant-unset", "true");
    expect(screen.getByRole("table")).not.toHaveTextContent("2nd Bhava");
    expect(screen.getByRole("table")).not.toHaveTextContent("Rohini");
    fireEvent.mouseEnter(screen.getByTestId("planet-Moon"));
    expect(container.querySelectorAll("title").length).toBeGreaterThan(0);
    for (const title of Array.from(container.querySelectorAll("title"))) {
      expect(title).not.toHaveTextContent("15.00°");
    }
    fireEvent.click(screen.getByRole("button", { name: "South Indian" }));
    expect(screen.getByTestId("south-indian-chart-wrapper")).toHaveAttribute("data-ascendant-unset", "true");
  });

  it("uses plain labels and shows a dasha hint when unavailable", () => {
    render(<ChartLabResult
      planets={planets}
      ascSignIndex={0}
      dasha={null}
      dashaHint="Add the Moon's nakshatra to see the dasha"
      profile="GENERAL"
    />);
    expect(screen.getByText("Rising sign (Ascendant)")).toBeInTheDocument();
    expect(screen.getByText("Appearing to move backward")).toBeInTheDocument();
    expect(screen.getByText("Add the Moon's nakshatra to see the dasha")).toBeInTheDocument();
  });
});
