import { addMonthsClamped, buildLiveSky, orbPosition } from "./live-sky";

// Several well-separated dates (including a leap day) so the time-dependent
// derivations (retrograde flags, Moon phase, next sign ingress) are exercised
// across the ephemeris rather than at a single instant.
const SAMPLE_DATES = [
  "2026-12-01T00:00:00Z",
  "2026-10-09T06:00:00Z",
  "2027-06-15T12:00:00Z",
  "2028-02-29T18:00:00Z",
];

// The Moon is deliberately absent: it gets its own card.
const GRAHA_ROW_ORDER = [
  "Sun",
  "Mars",
  "Mercury",
  "Jupiter",
  "Venus",
  "Saturn",
  "Rahu",
  "Ketu",
];

describe("buildLiveSky", () => {
  it.each(SAMPLE_DATES)(
    "rows exactly the 8 grahas in display order with no Moon row (%s)",
    (iso) => {
      const view = buildLiveSky(new Date(iso));

      expect(view.asOf).toEqual(new Date(iso));
      expect(view.grahas.map((g) => g.name)).toEqual(GRAHA_ROW_ORDER);
      expect(view.grahas).toHaveLength(8);
      expect(view.grahas.some((g) => g.name === "Moon")).toBe(false);

      for (const row of view.grahas) {
        expect(row.glyph).not.toBe("");
        expect(row.longitude).toBeGreaterThanOrEqual(0);
        expect(row.longitude).toBeLessThan(360);
        expect(row.signIndex).toBeGreaterThanOrEqual(0);
        expect(row.signIndex).toBeLessThanOrEqual(11);
        expect(row.signName).not.toBe("");
        expect(row.nakshatraName).not.toBe("");
        expect(row.pada).toBeGreaterThanOrEqual(1);
        expect(row.pada).toBeLessThanOrEqual(4);
      }
    },
  );

  it.each(SAMPLE_DATES)(
    "forces Rahu/Ketu retrograde and never the Sun (%s)",
    (iso) => {
      const view = buildLiveSky(new Date(iso));
      const rahu = view.grahas.find((g) => g.name === "Rahu")!;
      const ketu = view.grahas.find((g) => g.name === "Ketu")!;
      const sun = view.grahas.find((g) => g.name === "Sun")!;

      // The mean lunar nodes only ever move backwards, even though the engine
      // hardcodes isRetrograde: false for them.
      expect(rahu.retrograde).toBe(true);
      expect(ketu.retrograde).toBe(true);
      expect(sun.retrograde).toBe(false);
    },
  );

  it.each(SAMPLE_DATES)("places Ketu exactly opposite Rahu (%s)", (iso) => {
    const view = buildLiveSky(new Date(iso));
    const rahu = view.grahas.find((g) => g.name === "Rahu")!;
    const ketu = view.grahas.find((g) => g.name === "Ketu")!;

    expect(ketu.longitude).toBeCloseTo((rahu.longitude + 180) % 360, 6);
  });

  it.each(SAMPLE_DATES)(
    "keeps sub-degree precision in every row's longitude (%s)",
    (iso) => {
      const view = buildLiveSky(new Date(iso));

      // Rounding longitudes for display would break components that format
      // degrees/minutes/seconds later.
      for (const row of view.grahas) {
        expect(Number.isInteger(row.longitude)).toBe(false);
      }
    },
  );

  it.each(SAMPLE_DATES)(
    "derives the Moon card with waxing tied to paksha and a future sign change (%s)",
    (iso) => {
      const view = buildLiveSky(new Date(iso));
      const asOf = new Date(iso);

      expect(view.moon.illuminationPct).toBeGreaterThanOrEqual(0);
      expect(view.moon.illuminationPct).toBeLessThanOrEqual(100);
      expect(view.moon.phaseName).not.toBe("");
      expect(view.moon.tithiName).not.toBe("");
      expect(["Shukla", "Krishna"]).toContain(view.moon.paksha);
      expect(view.moon.waxing).toBe(view.moon.paksha === "Shukla");
      expect(view.moon.signName).not.toBe("");
      expect(view.moon.nakshatraName).not.toBe("");
      expect(view.moon.pada).toBeGreaterThanOrEqual(1);
      expect(view.moon.pada).toBeLessThanOrEqual(4);
      expect(view.moon.nextSignAt.getTime()).toBeGreaterThan(asOf.getTime());
      expect(view.moon.nextSignName).not.toBe(view.moon.signName);
    },
  );

  it("mirrors the graha rows into 9 orbs with the Moon on the innermost orbit", () => {
    const view = buildLiveSky(new Date("2026-12-01T00:00:00Z"));

    expect(view.orbs).toHaveLength(9);
    expect(view.orbs.filter((o) => o.name === "Moon")).toHaveLength(1);

    for (const graha of view.grahas) {
      const orb = view.orbs.find((o) => o.name === graha.name)!;
      expect(orb.longitude).toBe(graha.longitude);
      expect(orb.signName).toBe(graha.signName);
      expect(orb.nakshatraName).toBe(graha.nakshatraName);
      expect(orb.pada).toBe(graha.pada);
    }

    const moonOrb = view.orbs.find((o) => o.name === "Moon")!;
    expect(moonOrb.orbit).toBe(1);
    expect(moonOrb.signName).toBe(view.moon.signName);
    expect(new Set(view.orbs.map((o) => o.orbit))).toEqual(
      new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]),
    );
  });

  it("assigns orbits in Chaldean order outward from Earth", () => {
    // Classical Chaldean sequence (Moon innermost, then the bodies by
    // increasing geocentric distance), nodes outermost.
    const CHALDEAN_ORDER = [
      "Moon",
      "Mercury",
      "Venus",
      "Sun",
      "Mars",
      "Jupiter",
      "Saturn",
      "Rahu",
      "Ketu",
    ];

    const view = buildLiveSky(new Date("2026-12-01T00:00:00Z"));

    CHALDEAN_ORDER.forEach((name, index) => {
      const orb = view.orbs.find((o) => o.name === name)!;
      expect(orb.orbit).toBe(index + 1);
    });
  });
});

describe("orbPosition", () => {
  it("places longitude 0 (0° Aries) at the top of the wheel", () => {
    expect(orbPosition(0, 10)).toEqual({ x: 0, z: -10 });
  });

  it("advances clockwise: longitude 90 (0° Cancer) sits at +x", () => {
    const position = orbPosition(90, 10);
    expect(position.x).toBeCloseTo(10, 9);
    expect(position.z).toBeCloseTo(0, 9);
  });

  it("wraps longitudes beyond 360° onto the same wheel position", () => {
    const direct = orbPosition(30, 10);
    const wrapped = orbPosition(390, 10);
    expect(wrapped.x).toBeCloseTo(direct.x, 9);
    expect(wrapped.z).toBeCloseTo(direct.z, 9);
  });
});

describe("addMonthsClamped", () => {
  it("clamps Jan 31 + 1 month to Feb 28 2027 (plan example)", () => {
    expect(addMonthsClamped(new Date(2027, 0, 31), 1)).toEqual(
      new Date(2027, 1, 28),
    );
  });

  it("clamps leap day + 12 months to Feb 28 2029 (plan example)", () => {
    expect(addMonthsClamped(new Date(2028, 1, 29), 12)).toEqual(
      new Date(2029, 1, 28),
    );
  });

  it("keeps ordinary day-of-month and time of day intact", () => {
    expect(addMonthsClamped(new Date(2027, 2, 15, 9, 30, 15), 1)).toEqual(
      new Date(2027, 3, 15, 9, 30, 15),
    );
  });

  it("clamps across a year boundary onto leap day", () => {
    expect(addMonthsClamped(new Date(2027, 10, 30), 3)).toEqual(
      new Date(2028, 1, 29),
    );
  });
});
