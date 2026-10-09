import {
  buildCosmicAlerts,
  buildRadarCards,
  ordinal,
} from "./cosmic-alerts";
import { buildPlanetPosition, calculateMoonIngressSchedule } from "./moon-transit-engine";
import type { SnapshotPlanet, TransitSnapshot } from "./transit-snapshot";
import type { TransitPlanetKey } from "./transit-lenses";

const NOW = new Date("2026-10-09T06:00:00Z");

function planet(over: Partial<SnapshotPlanet> = {}): SnapshotPlanet {
  return {
    signIndex: 1,
    houseFromLagna: 2,
    houseFromMoon: 7,
    isRetrograde: false,
    longitude: 40,
    degreeInSign: 10,
    bavScore: null,
    vedha: { isBlocked: false, vedhaHouse: null, blockedBy: [] },
    dashaRole: null,
    ...over,
  };
}

function snapshot(
  transits: Partial<Record<TransitPlanetKey, SnapshotPlanet>>,
  moonSignIndex = 0,
): TransitSnapshot {
  return {
    timestamp: 0,
    baselines: { lagnaSignIndex: 0, moonSignIndex, lagnaDegree: 5, moonDegree: 5 },
    dasha: { maha: null, antar: null },
    transits,
  };
}

describe("ordinal", () => {
  it.each([
    [1, "1st"], [2, "2nd"], [3, "3rd"], [4, "4th"], [8, "8th"],
    [11, "11th"], [12, "12th"], [13, "13th"],
  ])("%i -> %s", (n, expected) => {
    expect(ordinal(n)).toBe(expected);
  });
});

describe("buildRadarCards (BUG-018)", () => {
  it("derives sign, nakshatra, dignity and retrograde from the live positions", () => {
    const positions = [
      buildPlanetPosition("Sun", "☉", 130, 1, false, 0), // Leo
      buildPlanetPosition("Moon", "☽", 31, 13, false, 0), // Taurus 1deg: exalted
      buildPlanetPosition("Jupiter", "♃", 40, 0.1, false, 0), // Taurus
      buildPlanetPosition("Saturn", "♄", 330, 0.05, true, 0), // Pisces, retrograde
    ];
    const cards = buildRadarCards(positions, { exact: true });

    expect(cards.map((c) => c.title)).toEqual([
      "Sun in Leo (Simha)",
      "Moon in Taurus (Vrishabha)",
      "Jupiter in Taurus (Vrishabha)",
      "Saturn in Pisces (Meena)",
    ]);
    expect(cards[1].detail).toContain("Exalted");
    expect(cards[3].detail).toContain("Retrograde");
    expect(cards[2].detail).not.toContain("Retrograde");
  });

  it("shows only the sign and its lord when positions are approximate", () => {
    const cards = buildRadarCards(
      [
        buildPlanetPosition("Moon", "☽", 31, 13, false, 0),
        buildPlanetPosition("Saturn", "♄", 330, 0.05, true, 0),
      ],
      { exact: false },
    );
    expect(cards.map((c) => c.title)).toEqual([
      "Moon in Taurus (Vrishabha)",
      "Saturn in Pisces (Meena)",
    ]);
    expect(cards[0].detail).toBe("Ruled by Venus");
    expect(cards[1].detail).toBe("Ruled by Jupiter");
  });

  it("skips bodies that are missing", () => {
    expect(
      buildRadarCards([buildPlanetPosition("Sun", "☉", 130, 1, false, 0)], { exact: true }),
    ).toHaveLength(1);
  });
});

describe("buildCosmicAlerts (BUG-018)", () => {
  it("states the Moon's sign and its house from Lagna and from the natal Moon", () => {
    const alerts = buildCosmicAlerts(snapshot({ moon: planet({ signIndex: 1, houseFromLagna: 2, houseFromMoon: 7 }) }), NOW);
    const moon = alerts.find((a) => a.id === "moon");

    expect(moon?.text).toBe("Moon is in Taurus: your 2nd house, 7th from your natal Moon.");
    expect(moon?.tone).toBe("good");
    expect(alerts.find((a) => a.id === "chandrashtama")).toBeUndefined();
  });

  it("flags Chandrashtama only for the 8th from the natal Moon, not from Lagna", () => {
    const fromLagnaOnly = buildCosmicAlerts(
      snapshot({ moon: planet({ houseFromLagna: 8, houseFromMoon: 3 }) }),
      NOW,
    );
    expect(fromLagnaOnly.find((a) => a.id === "chandrashtama")).toBeUndefined();

    const fromMoon = buildCosmicAlerts(
      snapshot({ moon: planet({ houseFromLagna: 3, houseFromMoon: 8 }) }),
      NOW,
    );
    expect(fromMoon.find((a) => a.id === "chandrashtama")?.tone).toBe("caution");
    expect(fromMoon.find((a) => a.id === "moon")?.tone).toBe("caution");
  });

  it("announces the next Moon sign change with a countdown", () => {
    const alerts = buildCosmicAlerts(snapshot({ moon: planet() }), NOW);
    expect(alerts.find((a) => a.id === "ingress")?.text).toMatch(
      /^Moon enters [A-Z][a-z]+ in (\d+ min|\d+h \d+m|\d+d \d+h), your \d+(st|nd|rd|th) house\.$/,
    );
  });

  it("warns when the next ingress starts Chandrashtama", () => {
    const next = calculateMoonIngressSchedule(NOW, new Date(NOW.getTime() + 3 * 86400000), 0).find(
      (e) => e.ingressTime > NOW,
    )!;
    // natal Moon seven signs before the next sign -> next sign is the 8th from it
    const natalMoon = (next.signIndex - 7 + 12) % 12;
    const alerts = buildCosmicAlerts(snapshot({ moon: planet() }, natalMoon), NOW);

    const ingress = alerts.find((a) => a.id === "ingress");
    expect(ingress?.tone).toBe("caution");
    expect(ingress?.text).toContain("Chandrashtama begins");
  });

  it("reports Jupiter as favourable when unblocked, and blocked when Vedha applies", () => {
    const good = buildCosmicAlerts(
      snapshot({ jupiter: planet({ signIndex: 1, houseFromMoon: 2 }) }),
      NOW,
    ).find((a) => a.id === "jupiter");
    expect(good).toEqual({
      id: "jupiter",
      tone: "good",
      text: "Jupiter in Taurus, 2nd from your Moon: a favourable transit.",
    });

    const blocked = buildCosmicAlerts(
      snapshot({
        jupiter: planet({
          signIndex: 1,
          houseFromMoon: 2,
          vedha: { isBlocked: true, vedhaHouse: 12, blockedBy: ["saturn"] },
        }),
      }),
      NOW,
    ).find((a) => a.id === "jupiter");
    expect(blocked?.tone).toBe("caution");
    expect(blocked?.text).toBe(
      "Jupiter in Taurus, 2nd from your Moon: favourable placement, but blocked by Vedha from Saturn.",
    );
  });

  it("describes a non-favourable slow planet neutrally and marks retrograde", () => {
    const alert = buildCosmicAlerts(
      snapshot({ jupiter: planet({ signIndex: 4, houseFromMoon: 4, isRetrograde: true }) }),
      NOW,
    ).find((a) => a.id === "jupiter");
    expect(alert).toEqual({
      id: "jupiter",
      tone: "info",
      text: "Jupiter in Leo (retrograde), 4th from your Moon.",
    });
  });

  it.each([
    [12, "rising"],
    [1, "peak"],
    [2, "setting"],
  ])("flags Sade Sati when Saturn is %ith from the Moon (%s phase)", (house, phase) => {
    const alert = buildCosmicAlerts(
      snapshot({ saturn: planet({ signIndex: 11, houseFromMoon: house }) }),
      NOW,
    ).find((a) => a.id === "saturn");
    expect(alert?.tone).toBe("caution");
    expect(alert?.text).toContain(`Sade Sati (${phase} phase)`);
  });

  it("returns no alerts for an empty snapshot", () => {
    expect(buildCosmicAlerts(snapshot({}), NOW)).toEqual([]);
  });
});
