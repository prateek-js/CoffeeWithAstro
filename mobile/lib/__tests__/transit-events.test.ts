import {
  detectTransitEvents,
  emptyTransitSnapshot,
  mergeAlerts,
  todayIsoDate,
  type TransitSnapshot,
} from "../transit-events";
import type { RawChartPlanet, RawChartData } from "@/types/chart";

function makePlanet(overrides: Partial<RawChartPlanet> = {}): RawChartPlanet {
  return {
    planet_id: 1,
    name: "Mars",
    longitude: 30.5,
    sign_index: 1,
    sign_name: "Taurus",
    degree_in_sign: 0.5,
    nakshatra_index: 0,
    nakshatra_name: "Krittika",
    pada: 2,
    retrograde: false,
    speed: 0.6,
    ...overrides,
  };
}

function makeChart(transitPlanets: RawChartPlanet[] | null): Pick<RawChartData, "transit_planets"> {
  return { transit_planets: transitPlanets };
}

const OBSERVED = "2026-09-07";

describe("todayIsoDate", () => {
  it("formats local date as YYYY-MM-DD with zero padding", () => {
    expect(todayIsoDate(new Date(2026, 8, 7))).toBe("2026-09-07");
    expect(todayIsoDate(new Date(2026, 0, 1))).toBe("2026-01-01");
  });
});

describe("detectTransitEvents", () => {
  it("returns empty events and a populated snapshot on first observation (baseline)", () => {
    const chart = makeChart([makePlanet({ name: "Mars", sign_index: 3 }), makePlanet({ name: "Saturn", sign_index: 10, retrograde: true })]);

    const { events, snapshot } = detectTransitEvents(chart, null, OBSERVED);

    expect(events).toEqual([]);
    expect(snapshot).not.toBeNull();
    expect(snapshot!.signIndices).toEqual({ Mars: 3, Saturn: 10 });
    expect(snapshot!.retrograde).toEqual({ Mars: false, Saturn: true });
    expect(snapshot!.observedOn).toBe(OBSERVED);
  });

  it("returns snapshot=null (previous passed through) when chart has no transit data", () => {
    const previous: TransitSnapshot = emptyTransitSnapshot("2026-09-06");
    previous.signIndices = { Mars: 1 };

    const { events, snapshot } = detectTransitEvents(makeChart(null), previous, OBSERVED);

    expect(events).toEqual([]);
    expect(snapshot).toBe(previous);
  });

  it("returns snapshot=previous when transit_planets is an empty array", () => {
    const previous: TransitSnapshot = emptyTransitSnapshot("2026-09-06");

    const { events, snapshot } = detectTransitEvents(makeChart([]), previous, OBSERVED);

    expect(events).toEqual([]);
    expect(snapshot).toBe(previous);
  });

  it("detects an ingress when a planet's transit sign changes", () => {
    const previous: TransitSnapshot = emptyTransitSnapshot("2026-09-06");
    previous.signIndices = { Mars: 1 };
    previous.retrograde = { Mars: false };
    const chart = makeChart([makePlanet({ name: "Mars", sign_index: 2, sign_name: "Gemini" })]);

    const { events } = detectTransitEvents(chart, previous, OBSERVED);

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      id: "ingress:Mars",
      kind: "ingress",
      planet: "Mars",
      detail: "Mars enters Gemini",
      severity: "info",
      observedOn: OBSERVED,
    });
  });

  it("emits no event when the transit sign is unchanged", () => {
    const previous: TransitSnapshot = emptyTransitSnapshot("2026-09-06");
    previous.signIndices = { Mars: 1 };
    previous.retrograde = { Mars: false };
    const chart = makeChart([makePlanet({ name: "Mars", sign_index: 1 })]);

    const { events } = detectTransitEvents(chart, previous, OBSERVED);
    expect(events).toEqual([]);
  });

  it("detects direct->retrograde stationing as a warning", () => {
    const previous: TransitSnapshot = emptyTransitSnapshot("2026-09-06");
    previous.signIndices = { Saturn: 10 };
    previous.retrograde = { Saturn: false };
    const chart = makeChart([makePlanet({ name: "Saturn", sign_index: 10, retrograde: true })]);

    const { events } = detectTransitEvents(chart, previous, OBSERVED);

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      id: "retrograde:Saturn",
      kind: "retrograde",
      planet: "Saturn",
      detail: "Saturn stations retrograde",
      severity: "warning",
    });
  });

  it("detects retrograde->direct stationing as success", () => {
    const previous: TransitSnapshot = emptyTransitSnapshot("2026-09-06");
    previous.signIndices = { Jupiter: 4 };
    previous.retrograde = { Jupiter: true };
    const chart = makeChart([makePlanet({ name: "Jupiter", sign_index: 4, retrograde: false })]);

    const { events } = detectTransitEvents(chart, previous, OBSERVED);

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      id: "retrograde:Jupiter",
      kind: "retrograde",
      planet: "Jupiter",
      detail: "Jupiter stations direct",
      severity: "success",
    });
  });

  it("emits both ingress and retrograde when both change for one planet", () => {
    const previous: TransitSnapshot = emptyTransitSnapshot("2026-09-06");
    previous.signIndices = { Mercury: 0 };
    previous.retrograde = { Mercury: false };
    const chart = makeChart([makePlanet({ name: "Mercury", sign_index: 11, sign_name: "Pisces", retrograde: true })]);

    const { events } = detectTransitEvents(chart, previous, OBSERVED);

    expect(events.map((e) => e.id).sort()).toEqual(["ingress:Mercury", "retrograde:Mercury"]);
  });

  it("never emits for a planet absent from the previous snapshot (new body appears)", () => {
    const previous: TransitSnapshot = emptyTransitSnapshot("2026-09-06");
    previous.signIndices = {};
    previous.retrograde = {};
    const chart = makeChart([makePlanet({ name: "Pluto", sign_index: 8, retrograde: true })]);

    const { events } = detectTransitEvents(chart, previous, OBSERVED);
    expect(events).toEqual([]);
  });

  it("excludes Ascendant, Rahu and Ketu from detection and snapshot", () => {
    const previous: TransitSnapshot = emptyTransitSnapshot("2026-09-06");
    previous.signIndices = { Sun: 5 };
    previous.retrograde = { Sun: false };
    const chart = makeChart([
      makePlanet({ name: "Sun", sign_index: 5 }),
      makePlanet({ name: "Ascendant", sign_index: 7, planet_id: 99 }),
      makePlanet({ name: "Rahu", sign_index: 2, planet_id: 10, retrograde: true }),
      makePlanet({ name: "Ketu", sign_index: 8, planet_id: 11, retrograde: true }),
    ]);

    const { events, snapshot } = detectTransitEvents(chart, previous, OBSERVED);

    // Ascendant "moves" a sign every ~2h; Rahu/Ketu are always retrograde —
    // none of these changes may produce events.
    expect(events).toEqual([]);
    expect(Object.keys(snapshot!.signIndices).sort()).toEqual(["Sun"]);
  });

  it("round-trips: events found against snapshot A, none against snapshot B", () => {
    const first = makeChart([makePlanet({ name: "Venus", sign_index: 0 })]);
    const { snapshot } = detectTransitEvents(first, null, "2026-09-05");

    const secondSame = makeChart([makePlanet({ name: "Venus", sign_index: 0 })]);
    expect(detectTransitEvents(secondSame, snapshot, "2026-09-06").events).toEqual([]);

    const thirdIngress = makeChart([makePlanet({ name: "Venus", sign_index: 1, sign_name: "Taurus" })]);
    const { events } = detectTransitEvents(thirdIngress, snapshot!, "2026-09-07");
    expect(events).toHaveLength(1);
    expect(events[0].id).toBe("ingress:Venus");
  });
});

describe("mergeAlerts", () => {
  const a: Parameters<typeof mergeAlerts>[0][number] = {
    id: "ingress:Mars",
    kind: "ingress",
    planet: "Mars",
    detail: "Mars enters Gemini",
    severity: "info",
    observedOn: "2026-09-06",
  };
  const b = { ...a, id: "retrograde:Saturn", planet: "Saturn", detail: "Saturn stations retrograde", severity: "warning" as const };

  it("appends new events to the existing list", () => {
    expect(mergeAlerts([a], [b])).toEqual([a, b]);
  });

  it("dedupes by id — re-detected events are not duplicated", () => {
    expect(mergeAlerts([a], [{ ...a, observedOn: "2026-09-07" }])).toEqual([a]);
  });

  it("returns the existing list unchanged when nothing new arrives", () => {
    expect(mergeAlerts([a], [])).toEqual([a]);
  });

  it("handles empty existing list", () => {
    expect(mergeAlerts([], [a])).toEqual([a]);
  });
});
