/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";

import { Input } from "./Input";

describe("Input", () => {
  it("renders a label wired to the input via htmlFor/id", () => {
    render(<Input label="Name" value="" onChange={() => {}} />);

    const input = screen.getByLabelText("Name");
    expect(input).toBeInTheDocument();
  });

  it("forwards value changes", () => {
    const onChange = jest.fn();
    render(<Input label="Name" value="" onChange={onChange} />);

    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Ada" } });
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("shows an error message and marks the input invalid", () => {
    render(<Input label="Name" value="" onChange={() => {}} error="Required" />);

    expect(screen.getByText("Required")).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveAttribute("aria-invalid", "true");
  });

  it("omits aria-invalid when there is no error", () => {
    render(<Input label="Name" value="" onChange={() => {}} />);
    expect(screen.getByLabelText("Name")).not.toHaveAttribute("aria-invalid");
  });

  it("shows helper text when there is no error", () => {
    render(<Input label="Name" value="" onChange={() => {}} helperText="Please enter your full name" />);
    expect(screen.getByText("Please enter your full name")).toBeInTheDocument();
  });

  it("prioritizes error message over helper text", () => {
    render(
      <Input
        label="Name"
        value=""
        onChange={() => {}}
        helperText="Please enter your full name"
        error="Required"
      />
    );
    expect(screen.getByText("Required")).toBeInTheDocument();
    expect(screen.queryByText("Please enter your full name")).not.toBeInTheDocument();
  });
});
