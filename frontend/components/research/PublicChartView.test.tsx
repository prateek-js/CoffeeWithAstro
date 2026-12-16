/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import { PublicChartView } from "./PublicChartView";

const detail = {
  id: "public-1", label: "Chart 1234", birthYear: 1990, placeCity: "Mumbai, India",
  ascSignIndex: 0, moonSignIndex: 1, moonNakshatraIndex: 3, birthMahadashaLord: "Moon", mine: true,
  planets: [{ name: "Moon" as const, signIndex: 1, house: 2, nakshatraIndex: 3, pada: 2, retrograde: false }],
};

describe("PublicChartView", () => {
  it("shows only reduced fields and no degree-bearing hover", () => {
    render(<PublicChartView chart={detail} />);
    expect(screen.getByText("Chart 1234")).toBeInTheDocument();
    expect(screen.getByText("Yours")).toBeInTheDocument();
    expect(screen.getByText("1990")).toBeInTheDocument();
    expect(screen.getByText("Mumbai, India")).toBeInTheDocument();
    expect(screen.getByText(/Birth Mahadasha: Moon/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "South Indian" }));
    expect(screen.getByTestId("south-indian-chart")).toBeInTheDocument();
    fireEvent.mouseEnter(screen.getByTestId("planet-Moon"));
    expect(screen.queryByTestId("planet-hover-card")).not.toBeInTheDocument();
    expect(screen.queryByText(/15\.00°/)).not.toBeInTheDocument();
    expect(screen.queryByText(/balance|start_date|end_date|1990-01-01/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /export|download|copy all/i })).not.toBeInTheDocument();
  });
});
