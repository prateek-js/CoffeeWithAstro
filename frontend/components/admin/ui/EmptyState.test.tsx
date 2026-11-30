/**
 * @jest-environment jsdom
 */
/**
 * Tests for `EmptyState` (Task 4 of the admin portal UI cleanup): the
 * "No ... yet." replacement — a title, optional description and an optional
 * call-to-action slot, with `data-testid` on the root for smoke tests.
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

import { EmptyState } from "./EmptyState";

describe("EmptyState", () => {
  it("renders the title", () => {
    render(<EmptyState title="No packs yet." />);

    expect(screen.getByText("No packs yet.")).toBeInTheDocument();
  });

  it("renders the optional description", () => {
    render(
      <EmptyState
        title="No packs yet."
        description="Create the first token pack to make it appear in the Buy tokens modal."
      />,
    );

    expect(
      screen.getByText("Create the first token pack to make it appear in the Buy tokens modal."),
    ).toBeInTheDocument();
  });

  it("renders the action slot", () => {
    render(
      <EmptyState title="No packs yet." action={<button type="button">Add New</button>} />,
    );

    expect(screen.getByRole("button", { name: "Add New" })).toBeInTheDocument();
  });

  it("passes data-testid to the root element", () => {
    const { container } = render(
      <EmptyState data-testid="packs-empty" title="No packs yet." />,
    );

    expect(container.firstElementChild).toHaveAttribute("data-testid", "packs-empty");
  });
});
