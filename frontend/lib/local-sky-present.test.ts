import type { SkyOverheadResponse, SkyPlace } from "@/lib/local-sky-contract";
import {
  UTC_FALLBACK_WARNING,
  compassDirection,
  formatCompassBearing,
  formatHorizonState,
  formatObserverCoordinates,
  formatSignedDegrees,
  formatSkyLocalTime,
  getPlacePrecisionNote,
  skyPlaceKey,
} from "@/lib/local-sky-present";

const PLACE: SkyPlace = {
  label: "Bengaluru, Karnataka, India",
  lat: 12.9715987,
  lng: 77.5945667,
  placeKind: "locality",
};

function payload(overrides: Partial<SkyOverheadResponse> = {}): SkyOverheadResponse {
  const bodies = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"].map(
    (body, index) => ({
      body: body as SkyOverheadResponse["bodies"][number]["body"],
      trueAltitudeDeg: index === 0 ? 18.25 : -8.44,
      azimuthDeg: index === 0 ? 247.5 : 52.04,
      aboveHorizon: index === 0,
    }),
  ) as SkyOverheadResponse["bodies"];
  return {
    asOf: "2026-12-28T17:12:34.123456Z",
    timeZoneName: "Asia/Kolkata",
    timeDisplayBasis: "selected-place",
    altitudeModel: "geometric-sea-level",
    bodies,
    ...overrides,
  };
}

describe("local sky presentation", () => {
  it("rounds observer coordinates to four decimals with correct hemispheres", () => {
    expect(formatObserverCoordinates(12.9715987, 77.5945667)).toBe("12.9716° N, 77.5946° E");
    expect(formatObserverCoordinates(-33.86884, -151.20929)).toBe("33.8688° S, 151.2093° W");
    expect(formatObserverCoordinates(0, -0)).toBe("0.0000° N, 0.0000° E");
    expect(formatObserverCoordinates(-0.000001, -0.000001)).toBe("0.0000° S, 0.0000° W");
  });

  it("gives broad and unknown place kinds explicit representative-point wording", () => {
    expect(getPlacePrecisionNote(PLACE)).toBeNull();
    expect(getPlacePrecisionNote({ ...PLACE, placeKind: "administrative-area" })).toBe(
      "Provider representative point; not representative of the entire region.",
    );
    expect(getPlacePrecisionNote({ ...PLACE, placeKind: "other" })).toMatch(
      /representative point.*precise locality cent(?:re|er) not confirmed/i,
    );
  });

  it("uses stable coordinate-bearing keys even when labels collide", () => {
    const west = { label: "Springfield", lat: 37.2, lng: -93.3, placeKind: "locality" } as const;
    const east = { ...west, lat: 42.1, lng: -72.6 };
    expect(skyPlaceKey(west)).not.toBe(skyPlaceKey(east));
    expect(skyPlaceKey(west)).toBe(skyPlaceKey({ ...west }));
    expect(skyPlaceKey(west)).toContain("37.2");
  });

  it.each([
    [0, "N"],
    [11.24, "N"],
    [11.25, "NNE"],
    [33.74, "NNE"],
    [33.75, "NE"],
    [90, "E"],
    [180, "S"],
    [247.5, "WSW"],
    [348.749, "NNW"],
    [348.75, "N"],
    [359.999, "N"],
  ])("maps bearing %s to %s at 16-point boundaries", (bearing, expected) => {
    expect(compassDirection(bearing)).toBe(expected);
  });

  it("renders one-decimal compass labels and normalizes negative zero", () => {
    expect(formatCompassBearing(247.54)).toBe("WSW (247.5°)");
    expect(formatCompassBearing(359.96)).toBe("N (0.0°)");
    expect(formatSignedDegrees(0)).toBe("0.0°");
    expect(formatSignedDegrees(-0)).toBe("0.0°");
  });

  it("keeps altitude signs and horizon state consistent, including exact zero", () => {
    expect(formatHorizonState({ trueAltitudeDeg: 18.25, aboveHorizon: true })).toBe(
      "+18.3° above horizon",
    );
    expect(formatHorizonState({ trueAltitudeDeg: -8.44, aboveHorizon: false })).toBe(
      "-8.4° below horizon",
    );
    expect(formatHorizonState({ trueAltitudeDeg: 0, aboveHorizon: false })).toBe(
      "0.0° below horizon",
    );
  });

  it("formats the absolute instant in the selected IANA zone", () => {
    const result = formatSkyLocalTime(payload());
    expect(result.timeZone).toBe("Asia/Kolkata");
    expect(result.warning).toBeNull();
    expect(result.text).toContain("2026");
    expect(result.text).toContain("22:42:34");
    expect(result.text).not.toContain("17:12:34");
  });

  it("uses exact UTC and the required warning when local timezone is unavailable", () => {
    const result = formatSkyLocalTime(
      payload({ timeZoneName: null, timeDisplayBasis: "utc-fallback" }),
    );
    expect(result.timeZone).toBe("UTC");
    expect(result.text).toContain("17:12:34");
    expect(result.warning).toBe(UTC_FALLBACK_WARNING);
  });
});
