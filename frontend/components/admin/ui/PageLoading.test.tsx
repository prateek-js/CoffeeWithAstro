/**
 * @jest-environment jsdom
 */
/**
 * Tests for `PageLoading` (Task 4 of the admin portal UI cleanup): a
 * skeleton placeholder (pulse-animated blocks) that announces itself as a
 * polite status region with a visually-hidden label — replacing the plain
 * "Loading..." text, which the tests assert is NOT rendered.
 */
import "@testing-library/jest-dom";
import { render, screen, within } from "@testing-library/react";

import { PageLoading } from "./PageLoading";

describe("PageLoading", () => {
  it("renders a status region that is live and politely announced", () => {
    render(<PageLoading />);

    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveAttribute("aria-busy", "true");
  });

  it("carries a visually-hidden label for screen readers", () => {
    render(<PageLoading label="Loading credit packs" />);

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Loading credit packs");
    // The label is visually hidden (sr-only) but present for screen readers.
    const label = within(status).getByText("Loading credit packs");
    expect(label).toHaveClass("sr-only");
  });

  it("has a default visually-hidden label when none is given", () => {
    render(<PageLoading />);

    const label = within(screen.getByRole("status")).getByText("Loading...");
    expect(label).toHaveClass("sr-only");
  });

  it("renders skeleton pulse blocks instead of a visible Loading text", () => {
    const { container } = render(<PageLoading />);

    const skeletonBlocks = container.querySelectorAll(".animate-pulse");
    expect(skeletonBlocks.length).toBeGreaterThan(0);
    for (const block of skeletonBlocks) {
      expect(block).toHaveClass("bg-surface-muted");
    }
    // The only "Loading..." text is the visually-hidden screen-reader label;
    // every other child is a skeleton pulse block.
    const loadingText = within(screen.getByRole("status")).getByText("Loading...");
    expect(loadingText).toHaveClass("sr-only");
    expect(skeletonBlocks.length).toBe(
      screen.getByRole("status").children.length - 1, // minus the sr-only label
    );
  });
});
