/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";

import type { DashaTree } from "@/types/chart";
import { DashaTimeline } from "./DashaTimeline";

const MOCK_DASHA_TREE: DashaTree = {
  dashas: [
    {
      lord: "Saturn",
      start_date: "2010-01-01",
      end_date: "2029-01-01",
      antardashas: [
        {
          lord: "Saturn",
          start_date: "2010-01-01",
          end_date: "2013-01-04",
          pratyantars: [
            {
              lord: "Saturn",
              start_date: "2010-01-01",
              end_date: "2010-06-27",
            },
            {
              lord: "Mercury",
              start_date: "2010-06-27",
              end_date: "2010-11-29",
            },
          ],
        },
        {
          lord: "Mercury",
          start_date: "2013-01-04",
          end_date: "2015-09-13",
        },
      ],
    },
    {
      lord: "Mercury",
      start_date: "2029-01-01",
      end_date: "2046-01-01",
      antardashas: [
        {
          lord: "Mercury",
          start_date: "2029-01-01",
          end_date: "2031-05-30",
        },
      ],
    },
  ],
};

describe("DashaTimeline", () => {
  it("renders main Mahadashas first in single column without showing sub-dashas", () => {
    render(<DashaTimeline dashas={MOCK_DASHA_TREE} />);

    expect(screen.getByTestId("dasha-timeline")).toBeInTheDocument();
    expect(screen.getByTestId("mahadasha-row-Saturn")).toBeInTheDocument();
    expect(screen.getByTestId("mahadasha-row-Mercury")).toBeInTheDocument();

    // Antardashas should not be in the document initially
    expect(screen.queryByTestId("antardasha-row-Saturn-Saturn")).not.toBeInTheDocument();
    expect(screen.queryByTestId("antardasha-row-Saturn-Mercury")).not.toBeInTheDocument();

    // Back button should not be present at top level
    expect(screen.queryByTestId("dasha-back-btn")).not.toBeInTheDocument();
  });

  it("drills down into Antardashas on click of a Mahadasha", () => {
    render(<DashaTimeline dashas={MOCK_DASHA_TREE} />);

    // Click on Saturn Mahadasha
    fireEvent.click(screen.getByTestId("mahadasha-row-Saturn"));

    // Now Antardashas under Saturn are shown
    expect(screen.getByTestId("antardasha-row-Saturn-Saturn")).toBeInTheDocument();
    expect(screen.getByTestId("antardasha-row-Saturn-Mercury")).toBeInTheDocument();

    // Mercury Mahadasha row is no longer shown (replaced in same column)
    expect(screen.queryByTestId("mahadasha-row-Mercury")).not.toBeInTheDocument();

    // Back button and breadcrumbs are present
    expect(screen.getByTestId("dasha-back-btn")).toBeInTheDocument();
    expect(screen.getByTestId("dasha-breadcrumb-0")).toHaveTextContent("Saturn");
  });

  it("goes back to Mahadasha level when Back button is clicked", () => {
    render(<DashaTimeline dashas={MOCK_DASHA_TREE} />);

    // Drill down
    fireEvent.click(screen.getByTestId("mahadasha-row-Saturn"));
    expect(screen.getByTestId("antardasha-row-Saturn-Saturn")).toBeInTheDocument();

    // Click Back
    fireEvent.click(screen.getByTestId("dasha-back-btn"));

    // Back to Mahadashas
    expect(screen.getByTestId("mahadasha-row-Saturn")).toBeInTheDocument();
    expect(screen.getByTestId("mahadasha-row-Mercury")).toBeInTheDocument();
    expect(screen.queryByTestId("antardasha-row-Saturn-Saturn")).not.toBeInTheDocument();
    expect(screen.queryByTestId("dasha-back-btn")).not.toBeInTheDocument();
  });

  it("supports deep drill-down into Pratyantardashas and breadcrumb jump back", () => {
    render(<DashaTimeline dashas={MOCK_DASHA_TREE} />);

    // Step 1: Click Saturn Mahadasha
    fireEvent.click(screen.getByTestId("mahadasha-row-Saturn"));
    expect(screen.getByTestId("antardasha-row-Saturn-Saturn")).toBeInTheDocument();

    // Step 2: Click Saturn Antardasha to drill down to Pratyantar
    fireEvent.click(screen.getByTestId("antardasha-row-Saturn-Saturn"));

    // Pratyantardashas should now be displayed
    expect(screen.getByText("Pratyantardashas of Saturn")).toBeInTheDocument();
    expect(screen.getByTestId("dasha-breadcrumb-1")).toHaveTextContent("Saturn");

    // Click breadcrumb root "Mahadashas" to jump all the way back
    fireEvent.click(screen.getByTestId("dasha-breadcrumb-root"));

    expect(screen.getByTestId("mahadasha-row-Saturn")).toBeInTheDocument();
    expect(screen.getByTestId("mahadasha-row-Mercury")).toBeInTheDocument();
    expect(screen.queryByTestId("dasha-back-btn")).not.toBeInTheDocument();
  });

  it("supports keyboard navigation with Enter key to drill down", () => {
    render(<DashaTimeline dashas={MOCK_DASHA_TREE} />);

    const saturnRow = screen.getByTestId("mahadasha-row-Saturn");
    fireEvent.keyDown(saturnRow, { key: "Enter", code: "Enter" });

    expect(screen.getByTestId("antardasha-row-Saturn-Saturn")).toBeInTheDocument();
  });
});
