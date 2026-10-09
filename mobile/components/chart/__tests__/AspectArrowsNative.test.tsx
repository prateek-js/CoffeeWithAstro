import { render, screen } from "@testing-library/react-native";

import { NorthIndianChartNative } from "../NorthIndianChartNative";
import { SouthIndianChartNative } from "../SouthIndianChartNative";

// Mobile's inspector only shows aspects falling ON the selected house, so
// arrows must run from each aspecting house INTO the selected house (BUG-013).
describe("drishti arrows (received)", () => {
  const aspectedHouses = new Map<number, "positive" | "negative">([
    [3, "positive"],
    [9, "negative"],
  ]);

  it.each([
    ["north", NorthIndianChartNative],
    ["south", SouthIndianChartNative],
  ] as const)("%s chart draws aspecting house -> selected house", (prefix, Chart) => {
    render(<Chart planets={[]} selectedHouse={7} aspectedHouses={aspectedHouses} />);

    expect(screen.getByTestId(`${prefix}-aspect-arrow-3-7`)).toBeTruthy();
    expect(screen.getByTestId(`${prefix}-aspect-arrow-9-7`)).toBeTruthy();
    expect(screen.queryByTestId(`${prefix}-aspect-arrow-7-3`)).toBeNull();
    expect(screen.queryByTestId(`${prefix}-aspect-arrow-7-9`)).toBeNull();
  });
});
