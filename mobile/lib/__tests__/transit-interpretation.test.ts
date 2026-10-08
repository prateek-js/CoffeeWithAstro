// Verbatim copy of frontend/lib/transit-interpretation.test.ts - keep in sync.
import {
  TRANSIT_CONTENT,
  getConflictText,
  getTransitInterpretation,
} from "@/lib/transit-interpretation";
import { TRANSIT_PLANET_KEYS } from "@/lib/transit-lenses";

describe("transit interpretation content", () => {
  it("has a non-empty entry for every [planet][house 1-12][lens]", () => {
    for (const planet of TRANSIT_PLANET_KEYS) {
      for (let house = 1; house <= 12; house++) {
        for (const lens of ["lagna", "moon"] as const) {
          const text = TRANSIT_CONTENT.planets[planet]?.[String(house)]?.[lens];
          expect(typeof text).toBe("string");
          expect((text ?? "").trim().length).toBeGreaterThan(0);
        }
      }
    }
  });

  it("has no extra planets or houses beyond the schema", () => {
    expect(Object.keys(TRANSIT_CONTENT.planets).sort()).toEqual([...TRANSIT_PLANET_KEYS].sort());
    for (const planet of TRANSIT_PLANET_KEYS) {
      expect(Object.keys(TRANSIT_CONTENT.planets[planet])).toHaveLength(12);
    }
  });

  it("keeps the two lenses distinct for the same planet and house", () => {
    expect(getTransitInterpretation("saturn", 11, "lagna")).not.toBe(
      getTransitInterpretation("saturn", 11, "moon"),
    );
  });

  it("returns an empty string for an unknown house", () => {
    expect(getTransitInterpretation("sun", 13, "moon")).toBe("");
  });

  it("carries the exact conflict-resolution strings", () => {
    expect(getConflictText("bittersweet")).toBe(
      "Bittersweet: External success with internal pressure.",
    );
    expect(getConflictText("resilience")).toBe(
      "Resilience: Material challenges with strong mental peace.",
    );
  });
});
