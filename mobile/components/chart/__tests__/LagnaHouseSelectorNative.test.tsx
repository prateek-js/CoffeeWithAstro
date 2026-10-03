import { fireEvent, render, screen } from "@testing-library/react-native";

import { LagnaHouseSelectorNative } from "../LagnaHouseSelectorNative";

describe("LagnaHouseSelectorNative", () => {
  it("labels the natal lagna and hides Reset when house 1 is selected", () => {
    render(<LagnaHouseSelectorNative value={1} natalAscSignIndex={1} onChange={() => {}} />);

    expect(screen.getByText(/House 1 \(Taurus\) · natal/)).toBeTruthy();
    expect(screen.queryByTestId("lagna-house-reset")).toBeNull();
  });

  it("labels the sign of the chosen house and offers Reset when rotated", () => {
    render(<LagnaHouseSelectorNative value={7} natalAscSignIndex={1} onChange={() => {}} />);

    expect(screen.getByText(/House 7 \(Scorpio\)/)).toBeTruthy();
    expect(screen.getByTestId("lagna-house-reset")).toBeTruthy();
  });

  it("reports the tapped house and resets to house 1", () => {
    const onChange = jest.fn();
    render(<LagnaHouseSelectorNative value={4} natalAscSignIndex={0} onChange={onChange} />);

    fireEvent.press(screen.getByTestId("lagna-house-9"));
    expect(onChange).toHaveBeenLastCalledWith(9);

    fireEvent.press(screen.getByTestId("lagna-house-reset"));
    expect(onChange).toHaveBeenLastCalledWith(1);
  });
});
