/**
 * @jest-environment jsdom
 *
 * Tests for `DualBlend` (TASK-006): the synastry coffee-pairing synthesis
 * card — bean side from partner A's Sun, roast side from partner B's Moon,
 * combined note, and the optional partner-name labels.
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

import { DualBlend } from "./DualBlend";

const BLEND = {
  bean_archetype: "Sun-Kissed Full Roast",
  bean_flavor_notes: ["golden honey", "roasted almond", "orange blossom"],
  roast_style: "Quick-Fire Medium",
  combined_note: "The bean and the roast agree — this blend comes together with little bitterness.",
};

describe("DualBlend (TASK-006)", () => {
  it("renders both partners' source profiles and the combined recipe", () => {
    render(<DualBlend blend={BLEND} nameA="Neha" nameB="Arjun" />);

    expect(screen.getByTestId("dual-blend")).toBeInTheDocument();
    expect(screen.getByText("Dual Blend")).toBeInTheDocument();

    // Bean side: A's name + archetype + flavor notes.
    expect(screen.getByTestId("dual-blend-bean")).toHaveTextContent("Neha · Sun bean");
    expect(screen.getByText("Sun-Kissed Full Roast")).toBeInTheDocument();
    expect(
      screen.getByText("golden honey · roasted almond · orange blossom")
    ).toBeInTheDocument();

    // Roast side: B's name + style.
    expect(screen.getByTestId("dual-blend-roast")).toHaveTextContent("Arjun · Moon roast");
    expect(screen.getByText("Quick-Fire Medium")).toBeInTheDocument();

    expect(screen.getByTestId("dual-blend-note")).toHaveTextContent(
      "comes together with little bitterness"
    );
  });

  it("falls back to generic labels when names are omitted", () => {
    render(<DualBlend blend={BLEND} />);

    expect(screen.getByTestId("dual-blend-bean")).toHaveTextContent("Sun bean");
    expect(screen.getByTestId("dual-blend-roast")).toHaveTextContent("Moon roast");
  });
});
