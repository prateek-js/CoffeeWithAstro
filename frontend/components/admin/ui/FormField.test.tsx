/**
 * @jest-environment jsdom
 */
/**
 * Tests for `FormField` (Task 4 of the admin portal UI cleanup): ties the
 * visible label to the control via `htmlFor`, marks required fields, and
 * exposes hint/error to assistive tech by cloning the child control with
 * `aria-describedby` pointing at the hint/error element ids.
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

import { FormField } from "./FormField";

describe("FormField", () => {
  it("ties the visible label to the control id via htmlFor", () => {
    render(
      <FormField label="Pack id" htmlFor="pack-id">
        <input id="pack-id" />
      </FormField>,
    );

    const label = screen.getByText("Pack id", { selector: "label" });
    expect(label).toHaveAttribute("for", "pack-id");
    expect(document.getElementById("pack-id")).not.toBeNull();
  });

  // Justification for updating this assertion: `aria-required` sat on the
  // `<label>`, which is not a form control — the a11y review follow-up
  // moved it onto the cloned control (the label keeps only the visible
  // `*`), so the pinned behaviour was the bug being fixed.
  it("marks required fields on the control, with the label keeping the visible marker", () => {
    render(
      <FormField label="Pack id" htmlFor="pack-id" required>
        <input id="pack-id" />
      </FormField>,
    );

    const label = screen.getByText("Pack id", { selector: "label" });
    expect(label).not.toHaveAttribute("aria-required");
    expect(label).toHaveTextContent("*");
    expect(document.getElementById("pack-id")).toHaveAttribute(
      "aria-required",
      "true",
    );
  });

  it("does not mark optional fields with aria-required", () => {
    render(
      <FormField label="Pack id" htmlFor="pack-id">
        <input id="pack-id" />
      </FormField>,
    );

    expect(document.getElementById("pack-id")).not.toHaveAttribute(
      "aria-required",
    );
  });

  it("appends its ids to an aria-describedby the child already carries", () => {
    render(
      <FormField
        label="Credits"
        htmlFor="pack-credits"
        hint="Minimum 1 credit."
        error="Credits must be a number."
      >
        <input id="pack-credits" aria-describedby="own-error-id" />
      </FormField>,
    );

    const hint = screen.getByText("Minimum 1 credit.");
    const error = screen.getByText("Credits must be a number.");
    // The child's own pointer survives; FormField's ids are appended.
    expect(document.getElementById("pack-credits")).toHaveAttribute(
      "aria-describedby",
      `own-error-id ${error.id} ${hint.id}`,
    );
  });

  it("shows the hint and references it from the control via aria-describedby", () => {
    render(
      <FormField label="Credits" htmlFor="pack-credits" hint="Minimum 1 credit.">
        <input id="pack-credits" />
      </FormField>,
    );

    expect(screen.getByText("Minimum 1 credit.")).toBeInTheDocument();
    const hint = screen.getByText("Minimum 1 credit.");
    const control = document.getElementById("pack-credits");
    expect(control).not.toBeNull();
    expect(control).toHaveAttribute("aria-describedby", hint.id);
  });

  it("shows the error text and references it via aria-describedby", () => {
    render(
      <FormField label="Credits" htmlFor="pack-credits" error="Credits must be a number.">
        <input id="pack-credits" />
      </FormField>,
    );

    const error = screen.getByText("Credits must be a number.");
    expect(document.getElementById("pack-credits")).toHaveAttribute(
      "aria-describedby",
      error.id,
    );
  });

  it("references both hint and error via aria-describedby when both are present", () => {
    render(
      <FormField
        label="Credits"
        htmlFor="pack-credits"
        hint="Minimum 1 credit."
        error="Credits must be a number."
      >
        <input id="pack-credits" />
      </FormField>,
    );

    const hint = screen.getByText("Minimum 1 credit.");
    const error = screen.getByText("Credits must be a number.");
    const control = document.getElementById("pack-credits");
    expect(control).not.toBeNull();
    expect(control).toHaveAttribute(
      "aria-describedby",
      expect.stringContaining(hint.id),
    );
    expect(control?.getAttribute("aria-describedby")).toContain(error.id);
  });

  it("works when the child is not directly addressable by cloning a wrapper", () => {
    render(
      <FormField label="Price" htmlFor="pack-price" hint="In INR.">
        <div>
          <span>Wrapped control</span>
          <input id="pack-price" />
        </div>
      </FormField>,
    );

    // The wrapper (the cloned child) carries the aria-describedby pointer.
    const described = document.querySelector("[aria-describedby]");
    expect(described).not.toBeNull();
    const describedBy = described?.getAttribute("aria-describedby") ?? "";
    const hint = screen.getByText("In INR.");
    expect(describedBy).toContain(hint.id);
  });
});
