/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

import { CosmicBrewLoader } from "./CosmicBrewLoader";

describe("CosmicBrewLoader", () => {
  it("renders with default coffee brewing + astrology copy", () => {
    render(<CosmicBrewLoader />);

    expect(screen.getByTestId("cosmic-brew-loader")).toBeInTheDocument();
    expect(screen.getByTestId("cosmic-solar-system")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    expect(screen.getByText("Brewing Celestial Chart...")).toBeInTheDocument();
    expect(
      screen.getByText("Reading planetary alignments and cosmic coffee grounds"),
    ).toBeInTheDocument();
  });

  it("renders custom title and subtitle", () => {
    render(
      <CosmicBrewLoader
        title="Custom Brewing Title"
        subtitle="Custom astrology subtitle"
      />,
    );

    expect(screen.getByText("Custom Brewing Title")).toBeInTheDocument();
    expect(screen.getByText("Custom astrology subtitle")).toBeInTheDocument();
  });

  it("renders horizontal bar variant with optional progress value", () => {
    render(
      <CosmicBrewLoader
        variant="bar"
        title="Infusing Transit..."
        subtitle="Reading Moon cycle"
        progress={68}
      />,
    );

    expect(screen.getByTestId("cosmic-brew-loader")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "68");
    expect(screen.getByText("68%")).toBeInTheDocument();
  });
});
