import { fireEvent, render } from "@testing-library/react-native";

import type { DashaTree } from "@/types/chart";

import { DashaListNative } from "../DashaListNative";

const TREE: DashaTree = {
  dashas: [
    {
      lord: "Saturn",
      start_date: "2000-01-01",
      end_date: "2019-01-01",
      antardashas: [
        {
          lord: "Saturn",
          start_date: "2000-01-01",
          end_date: "2003-01-04",
          pratyantars: [{ lord: "Saturn", start_date: "2000-01-01", end_date: "2000-06-27" }],
        },
        { lord: "Mercury", start_date: "2003-01-04", end_date: "2005-09-13" },
      ],
    },
    { lord: "Mercury", start_date: "2019-01-01", end_date: "2036-01-01" },
  ],
};

const renderTree = () =>
  render(
    <DashaListNative dashas={TREE} />,
  );

describe("DashaListNative", () => {
  it("lists Mahadashas first and hides sub-periods", () => {
    const { getByTestId, queryByTestId } = renderTree();
    expect(getByTestId("mahadasha-row-Saturn")).toBeTruthy();
    expect(getByTestId("mahadasha-row-Mercury")).toBeTruthy();
    expect(queryByTestId("antardasha-row-Saturn-Mercury")).toBeNull();
  });

  it("drills into Antardashas and back out", () => {
    const { getByTestId, queryByTestId } = renderTree();
    fireEvent.press(getByTestId("mahadasha-row-Saturn"));
    expect(getByTestId("antardasha-row-Saturn-Mercury")).toBeTruthy();
    expect(queryByTestId("mahadasha-row-Mercury")).toBeNull();
    fireEvent.press(getByTestId("dasha-back-btn"));
    expect(getByTestId("mahadasha-row-Mercury")).toBeTruthy();
  });

  it("drills further to Pratyantars and jumps home via the breadcrumb", () => {
    const { getByTestId, queryByTestId } = renderTree();
    fireEvent.press(getByTestId("mahadasha-row-Saturn"));
    fireEvent.press(getByTestId("antardasha-row-Saturn-Saturn"));
    expect(getByTestId("dasha-row-Saturn")).toBeTruthy();
    fireEvent.press(getByTestId("dasha-breadcrumb-root"));
    expect(getByTestId("mahadasha-row-Mercury")).toBeTruthy();
    expect(queryByTestId("dasha-back-btn")).toBeNull();
  });

  it("does not drill into a leaf period", () => {
    const { getByTestId, queryByTestId } = renderTree();
    fireEvent.press(getByTestId("mahadasha-row-Mercury"));
    expect(queryByTestId("dasha-back-btn")).toBeNull();
  });
});
