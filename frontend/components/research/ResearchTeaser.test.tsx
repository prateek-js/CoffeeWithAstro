/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import { ResearchTeaser } from "./ResearchTeaser";

describe("ResearchTeaser", () => {
  it("shows only the public count and an upgrade path when available", () => {
    render(<ResearchTeaser count={42} showUpgrade />);
    expect(screen.getByText(/42 public charts/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Upgrade to Premium" })).toHaveAttribute("href", "/dashboard/upgrade");
    expect(screen.queryByText(/Moon|Ascendant|planet/i)).not.toBeInTheDocument();
  });

  it("does not invent an upgrade link when that feature is off", () => {
    render(<ResearchTeaser count={0} showUpgrade={false} />);
    expect(screen.queryByRole("link", { name: "Upgrade to Premium" })).not.toBeInTheDocument();
  });
});
