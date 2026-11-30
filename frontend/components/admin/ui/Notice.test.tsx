/**
 * @jest-environment jsdom
 */
/**
 * Tests for `Notice` (Task 4 of the admin portal UI cleanup): a tone-styled
 * inline message whose accessibility role follows the tone — `role="alert"`
 * for warning and danger (assertive), `role="status"` for info and success
 * (polite). `data-testid` flows to the root element for page smoke tests.
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

import { Notice } from "./Notice";

describe("Notice", () => {
  it("renders an info notice with role status", () => {
    render(<Notice tone="info">Loading settings.</Notice>);

    const notice = screen.getByText("Loading settings.").closest("[role]");
    expect(notice).toHaveAttribute("role", "status");
  });

  it("renders a success notice with role status", () => {
    render(<Notice tone="success">Saved.</Notice>);

    const notice = screen.getByText("Saved.").closest("[role]");
    expect(notice).toHaveAttribute("role", "status");
  });

  it("renders a warning notice with role alert", () => {
    render(<Notice tone="warning">This cannot be undone lightly.</Notice>);

    const notice = screen
      .getByText("This cannot be undone lightly.")
      .closest("[role]");
    expect(notice).toHaveAttribute("role", "alert");
  });

  it("renders a danger notice with role alert", () => {
    render(<Notice tone="danger">Failed to create pack.</Notice>);

    const notice = screen.getByText("Failed to create pack.").closest("[role]");
    expect(notice).toHaveAttribute("role", "alert");
  });

  it("passes data-testid to the root element", () => {
    render(
      <Notice tone="danger" data-testid="pack-error">
        Failed to create pack.
      </Notice>,
    );

    expect(screen.getByTestId("pack-error")).toBeInTheDocument();
    expect(screen.getByTestId("pack-error")).toHaveTextContent("Failed to create pack.");
  });
});
