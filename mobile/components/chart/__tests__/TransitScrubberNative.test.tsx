import { fireEvent, render, screen } from "@testing-library/react-native";

import { TransitScrubberNative } from "../transit/TransitScrubberNative";

describe("TransitScrubberNative", () => {
  it("is an adjustable control reporting its position", () => {
    render(<TransitScrubberNative value={42.4} onChange={() => {}} />);
    const el = screen.getByTestId("transit-scrubber");
    expect(el.props.accessibilityRole).toBe("adjustable");
    expect(el.props.accessibilityValue).toEqual({ min: 0, max: 100, now: 42 });
  });

  it("steps with screen-reader increment/decrement and clamps at the ends", () => {
    const onChange = jest.fn();
    const { rerender } = render(<TransitScrubberNative value={50} step={5} onChange={onChange} />);
    const act = (actionName: string) =>
      fireEvent(screen.getByTestId("transit-scrubber"), "accessibilityAction", {
        nativeEvent: { actionName },
      });

    act("increment");
    expect(onChange).toHaveBeenLastCalledWith(55);
    act("decrement");
    expect(onChange).toHaveBeenLastCalledWith(45);

    rerender(<TransitScrubberNative value={99} step={5} onChange={onChange} />);
    act("increment");
    expect(onChange).toHaveBeenLastCalledWith(100);
    rerender(<TransitScrubberNative value={1} step={5} onChange={onChange} />);
    act("decrement");
    expect(onChange).toHaveBeenLastCalledWith(0);
  });
});
