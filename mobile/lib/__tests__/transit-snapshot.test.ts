// Verbatim copy of frontend/lib/transit-snapshot.test.ts - keep in sync.
import { calculateTransitingPlanets } from "@/lib/moon-transit-engine";
import {
  applySnapshotToPositions,
  parseTransitSnapshot,
  snapshotTimestamp,
  type RawTransitSnapshot,
} from "@/lib/transit-snapshot";

const RAW: RawTransitSnapshot = {
  timestamp: 1711972800,
  baselines: { lagna_sign_id: 8, moon_sign_id: 1, lagna_degree: 12.5, moon_degree: 3.25 },
  dasha: { maha_lord: "venus", antar_lord: null },
  transits: {
    jupiter: {
      current_sign_id: 2,
      house_from_lagna: 3,
      house_from_moon: 2,
      is_retrograde: true,
      longitude: 41.5,
      degree_in_sign: 11.5,
      bav_score: 5,
      vedha: { is_blocked: true, vedha_house: 12, blocked_by: ["saturn", "nonsense"] },
      dasha_role: "maha",
      interpretation: { lagna_favorable: false, moon_favorable: true, conflict: "resilience" },
    },
  },
};

describe("snapshotTimestamp", () => {
  it("floors to the minute in unix seconds", () => {
    expect(snapshotTimestamp(new Date("2024-04-01T12:00:59.999Z"))).toBe(1711972800);
  });
});

describe("parseTransitSnapshot", () => {
  it("converts 1-based sign ids to 0-based and snake_case to camelCase", () => {
    const parsed = parseTransitSnapshot(RAW);
    expect(parsed.baselines).toEqual({
      lagnaSignIndex: 7,
      moonSignIndex: 0,
      lagnaDegree: 12.5,
      moonDegree: 3.25,
    });
    expect(parsed.dasha).toEqual({ maha: "venus", antar: null });
    expect(parsed.transits.jupiter).toMatchObject({
      signIndex: 1,
      isRetrograde: true,
      longitude: 41.5,
      bavScore: 5,
      dashaRole: "maha",
      vedha: { isBlocked: true, vedhaHouse: 12, blockedBy: ["saturn"] },
    });
  });
});

describe("applySnapshotToPositions", () => {
  const at = new Date("2024-04-01T12:00:00Z");

  it("overrides longitude, sign and retrograde for planets in the snapshot only", () => {
    const { planets } = calculateTransitingPlanets(at, 0);
    const parsed = parseTransitSnapshot(RAW);
    const merged = applySnapshotToPositions(planets, parsed, 0);

    const jupiter = merged.find((p) => p.name === "Jupiter");
    expect(jupiter?.longitude).toBe(41.5);
    expect(jupiter?.signIndex).toBe(1);
    expect(jupiter?.isRetrograde).toBe(true);
    expect(jupiter?.speed).toBe(planets.find((p) => p.name === "Jupiter")?.speed);

    // Everything else is the same object the engine produced.
    for (const name of ["Sun", "Moon", "Saturn"]) {
      expect(merged.find((p) => p.name === name)).toBe(planets.find((p) => p.name === name));
    }
  });

  it("recomputes the house relative to the given reference sign", () => {
    const { planets } = calculateTransitingPlanets(at, 0);
    const parsed = parseTransitSnapshot(RAW);
    const merged = applySnapshotToPositions(planets, parsed, 7);
    // Jupiter in sign 1 counted from sign 7 is house 7.
    expect(merged.find((p) => p.name === "Jupiter")?.houseNumber).toBe(7);
  });
});
