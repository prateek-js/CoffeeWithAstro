/**
 * TASK-037 tests for `GrahaInspectorSheetNative` — the 3D chart's planet
 * inspector sheet (TASK-031b). Covers the null short-circuit, the
 * rendered field set, badges, and the close callback.
 */
import { fireEvent, render, screen } from "@testing-library/react-native";

import { GrahaInspectorSheetNative } from "../GrahaInspectorSheetNative";
import type { ChartPlanet } from "@/types/chart";

function makePlanet(overrides: Partial<ChartPlanet> = {}): ChartPlanet {
  return {
    planet_id: 0,
    name: "Jupiter",
    longitude: 217.5,
    sign_index: 7,
    sign_name: "Scorpio",
    degree_in_sign: 7.5,
    nakshatra_index: 16,
    nakshatra_name: "Anuradha",
    pada: 1,
    retrograde: false,
    speed: 0.083,
    house_number: 4,
    ...overrides,
  };
}

describe("GrahaInspectorSheetNative", () => {
  it("renders nothing when planet is null (closed state)", () => {
    render(<GrahaInspectorSheetNative planet={null} onClose={() => {}} />);
    expect(screen.queryByTestId("graha-inspector")).toBeNull();
  });

  it("shows the planet's name, Sanskrit name, position, house, and motion", () => {
    render(<GrahaInspectorSheetNative planet={makePlanet()} onClose={() => {}} />);

    expect(screen.getByText("GRAHA INSPECTOR")).toBeTruthy();
    expect(screen.getByText(/Jupiter · Guru/)).toBeTruthy();
    expect(screen.getByText(/Scorpio \(7\.50°\) · House 4/)).toBeTruthy();
    expect(screen.getByText(/Anuradha · Pada 1 · Speed 0\.083°\/day/)).toBeTruthy();
    expect(screen.getByText("Direct")).toBeTruthy();
  });

  it("flags retrograde motion", () => {
    render(
      <GrahaInspectorSheetNative planet={makePlanet({ retrograde: true })} onClose={() => {}} />,
    );
    expect(screen.getByText("Retrograde")).toBeTruthy();
  });

  it("shows the dignity badge for a non-neutral dignity", () => {
    render(
      <GrahaInspectorSheetNative planet={makePlanet({ dignity: "exalted" })} onClose={() => {}} />,
    );
    expect(screen.getByTestId("dignity-Jupiter")).toBeTruthy();
    expect(screen.getByText("Exalted")).toBeTruthy();
  });

  it("shows the chara-karaka badge when present", () => {
    render(
      <GrahaInspectorSheetNative
        planet={makePlanet({ chara_karaka: "Atmakaraka" })}
        onClose={() => {}}
      />,
    );
    expect(screen.getByTestId("karaka-Jupiter")).toBeTruthy();
    expect(screen.getByText("Atmakaraka")).toBeTruthy();
  });

  it("no badges section for a neutral, non-karaka planet", () => {
    render(<GrahaInspectorSheetNative planet={makePlanet({ dignity: "neutral" })} onClose={() => {}} />);
    expect(screen.queryByTestId("dignity-Jupiter")).toBeNull();
    expect(screen.queryByTestId("karaka-Jupiter")).toBeNull();
  });

  it("Close invokes the onClose callback", () => {
    const onClose = jest.fn();
    render(<GrahaInspectorSheetNative planet={makePlanet()} onClose={onClose} />);

    fireEvent.press(screen.getByTestId("graha-inspector-close"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
