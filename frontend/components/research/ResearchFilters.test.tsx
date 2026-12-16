/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import { ResearchFilters } from "./ResearchFilters";

describe("ResearchFilters", () => {
  it("serializes combined sign, Moon, dasha and placement filters", () => {
    const onApply = jest.fn();
    render(<ResearchFilters onApply={onApply} />);
    fireEvent.change(screen.getByLabelText("Ascendant"), { target: { value: "4" } });
    fireEvent.change(screen.getByLabelText("Moon sign"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Moon nakshatra"), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText("Birth Mahadasha"), { target: { value: "Saturn" } });
    fireEvent.change(screen.getByLabelText("Planet"), { target: { value: "Saturn" } });
    fireEvent.change(screen.getByLabelText("Sign or house"), { target: { value: "6" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply filters" }));
    const params = new URLSearchParams(onApply.mock.calls[0][0]);
    expect(Object.fromEntries(params)).toEqual({
      ascSign: "4", moonSign: "1", moonNakshatra: "3", dashaLord: "Saturn",
      placement: "Saturn:sign:6",
    });
  });

  it("validates a placement number on blur and clears the error on focus", () => {
    render(<ResearchFilters onApply={jest.fn()} />);
    const input = screen.getByLabelText("Sign or house");
    fireEvent.change(input, { target: { value: "banana" } });
    fireEvent.blur(input);
    expect(screen.getByRole("alert")).toHaveTextContent("0–11");
    fireEvent.focus(input);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("resets the controls as well as the list", () => {
    const onApply = jest.fn();
    render(<ResearchFilters onApply={onApply} />);
    fireEvent.change(screen.getByLabelText("Ascendant"), { target: { value: "4" } });
    fireEvent.change(screen.getByLabelText("Moon sign"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Moon nakshatra"), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText("Birth Mahadasha"), { target: { value: "Saturn" } });
    fireEvent.change(screen.getByLabelText("Planet"), { target: { value: "Saturn" } });
    fireEvent.change(screen.getByLabelText("Placement type"), { target: { value: "house" } });
    fireEvent.change(screen.getByLabelText("Sign or house"), { target: { value: "7" } });
    fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(onApply).toHaveBeenCalledWith("");
    expect(screen.getByLabelText("Ascendant")).toHaveValue("");
    expect(screen.getByLabelText("Moon sign")).toHaveValue("");
    expect(screen.getByLabelText("Moon nakshatra")).toHaveValue("");
    expect(screen.getByLabelText("Birth Mahadasha")).toHaveValue("");
    expect(screen.getByLabelText("Planet")).toHaveValue("Sun");
    expect(screen.getByLabelText("Placement type")).toHaveValue("sign");
    expect(screen.getByLabelText("Sign or house")).toHaveValue("");
  });
});
