/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";

import { Button } from "./Button";

/**
 * `isLoading` is the one piece of behavior `Button` introduces that no
 * prior component-level test already covers (plan.md Task 26 is otherwise
 * a pure presentation pass) — covering it here per the task's own
 * "use your judgment" testing note, without over-building coverage for a
 * presentation-only primitive.
 */
describe("Button", () => {
  it("renders its children and forwards clicks when not loading", () => {
    const onClick = jest.fn();
    render(<Button onClick={onClick}>Save</Button>);

    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toBeEnabled();

    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("disables the button and sets aria-busy when isLoading is true", () => {
    const onClick = jest.fn();
    render(
      <Button isLoading onClick={onClick}>
        Saving...
      </Button>,
    );

    const button = screen.getByRole("button", { name: "Saving..." });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");

    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("does not override children with a generic loading label", () => {
    render(<Button isLoading>Deleting...</Button>);
    expect(screen.getByRole("button")).toHaveTextContent("Deleting...");
  });
});
