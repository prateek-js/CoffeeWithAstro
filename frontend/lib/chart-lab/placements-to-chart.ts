import { NAKSHATRAS, ZODIAC_SIGNS } from "@/lib/moon-transit-engine";
import type { ChartPlanet } from "@/types/chart";
import type { ParseIssue, ParseResult, Placement, PlanetName } from "./parse-chart-text";
import { CHART_PLANET_ORDER } from "./vocabulary";

const NAKSHATRA_SPAN = 360 / 27;
const PADA_SPAN = NAKSHATRA_SPAN / 4;

export interface PracticeChart {
  planets: ChartPlanet[];
  ascSignIndex: number | null;
  moonLongitude: number | null;
  moonApproximate: boolean;
}

function longitudeFor(placement: Placement): number | null {
  if (placement.signIndex === null) return null;
  if (placement.degree !== null) return placement.signIndex * 30 + placement.degree;
  if (placement.approxLongitude !== null && placement.approxLongitude !== undefined) {
    return placement.approxLongitude;
  }
  if (placement.nakshatraIndex !== null) {
    const start = placement.nakshatraIndex * NAKSHATRA_SPAN +
      (placement.pada === null ? 0 : (placement.pada - 1) * PADA_SPAN);
    return start + (placement.pada === null ? NAKSHATRA_SPAN / 2 : PADA_SPAN / 2);
  }
  return placement.signIndex * 30 + 15;
}

function circularSignDistance(a: number, b: number): number {
  return Math.min((a - b + 12) % 12, (b - a + 12) % 12);
}

function opposite(sign: number): number {
  return (sign + 6) % 12;
}

export function placementsToChartPlanets(result: ParseResult): PracticeChart {
  const planets: ChartPlanet[] = [];
  let moonLongitude: number | null = null;
  let moonApproximate = false;

  for (const placement of result.placements) {
    const longitude = longitudeFor(placement);
    if (placement.signIndex === null || longitude === null) continue;

    const nakshatraIndex = placement.nakshatraIndex ?? Math.min(26, Math.floor(longitude / NAKSHATRA_SPAN));
    const pada = placement.pada ?? Math.floor((longitude % NAKSHATRA_SPAN) / PADA_SPAN) + 1;
    const house = placement.house ?? (result.ascendantSignIndex === null
      ? placement.signIndex + 1
      : ((placement.signIndex - result.ascendantSignIndex + 12) % 12) + 1);
    const planetIndex = CHART_PLANET_ORDER.indexOf(placement.planet);

    planets.push({
      planet_id: planetIndex + 1,
      name: placement.planet,
      longitude,
      sign_index: placement.signIndex,
      sign_name: ZODIAC_SIGNS[placement.signIndex],
      degree_in_sign: longitude % 30,
      nakshatra_index: nakshatraIndex,
      nakshatra_name: NAKSHATRAS[nakshatraIndex].name,
      pada,
      retrograde: placement.retrograde,
      speed: 0,
      house_number: house,
      precision: {
        degree: placement.degree !== null || placement.nakshatraIndex !== null,
        house: placement.house !== null || result.ascendantSignIndex !== null,
        nakshatra: placement.nakshatraIndex !== null || placement.degree !== null,
        approximateDegree: placement.degree === null && placement.nakshatraIndex !== null,
      },
    });

    if (placement.planet === "Moon") {
      moonLongitude = placement.degree !== null || placement.nakshatraIndex !== null ? longitude : null;
      moonApproximate = placement.degree === null && placement.nakshatraIndex !== null;
    }
  }

  const order = new Map<PlanetName, number>(CHART_PLANET_ORDER.map((name, index) => [name, index]));
  planets.sort((a, b) =>
    (order.get(a.name as PlanetName) ?? 99) - (order.get(b.name as PlanetName) ?? 99));
  return { planets, ascSignIndex: result.ascendantSignIndex, moonLongitude, moonApproximate };
}

function clonePlacement(placement: Placement): Placement {
  return { ...placement };
}

function generatedPlacement(planet: PlanetName, signIndex: number, ascendant: number | null): Placement {
  return {
    planet,
    signIndex,
    house: ascendant === null ? null : ((signIndex - ascendant + 12) % 12) + 1,
    degree: null,
    nakshatraIndex: null,
    pada: null,
    retrograde: false,
    source: "fill the rest",
  };
}

function allowedSigns(planet: PlanetName, placed: Map<PlanetName, Placement>): number[] {
  let signs = Array.from({ length: 12 }, (_, index) => index);
  const constrain = (other: PlanetName, maximum: number) => {
    const sign = placed.get(other)?.signIndex;
    if (sign !== null && sign !== undefined) {
      signs = signs.filter((candidate) => circularSignDistance(candidate, sign) <= maximum);
    }
  };

  if (planet === "Sun") {
    constrain("Mercury", 1);
    constrain("Venus", 2);
  } else if (planet === "Mercury") {
    constrain("Sun", 1);
  } else if (planet === "Venus") {
    constrain("Sun", 2);
  } else if (planet === "Rahu" || planet === "Ketu") {
    const other = placed.get(planet === "Rahu" ? "Ketu" : "Rahu")?.signIndex;
    if (other !== null && other !== undefined) signs = [opposite(other)];
  }
  return signs;
}

export function fillTheRest(result: ParseResult, random: () => number = Math.random): ParseResult {
  const previousFilled = new Set(result.filled ?? []);
  const generatedNames = new Set<PlanetName>([
    ...previousFilled,
    ...CHART_PLANET_ORDER.filter((name) =>
      !result.placements.some((placement) => placement.planet === name)),
  ]);
  const placed = new Map<PlanetName, Placement>(
    result.placements
      .filter((placement) => !generatedNames.has(placement.planet))
      .map((placement) => [placement.planet, clonePlacement(placement)]),
  );
  const conflicts: ParseIssue[] = result.conflicts.map((issue) => ({ ...issue }));
  const addConflict = (issue: ParseIssue) => {
    if (!conflicts.some((existing) => existing.message === issue.message)) conflicts.push(issue);
  };

  const sun = placed.get("Sun")?.signIndex;
  for (const [planet, maximum] of [["Mercury", 1], ["Venus", 2]] as const) {
    const sign = placed.get(planet)?.signIndex;
    if (sun !== null && sun !== undefined && sign !== null && sign !== undefined &&
        circularSignDistance(sun, sign) > maximum) {
      addConflict({
        text: `Sun and ${planet}`,
        message: `Typed ${planet} is too far from the Sun; fill the rest will not move typed placements`,
      });
    }
  }

  for (const planet of CHART_PLANET_ORDER) {
    if (!generatedNames.has(planet) || placed.has(planet)) continue;
    const options = allowedSigns(planet, placed);
    if (options.length === 0) {
      addConflict({
        text: planet,
        message: `No sign for ${planet} can satisfy the typed Sun/Mercury/Venus constraints`,
      });
      continue;
    }
    const randomIndex = Math.min(options.length - 1, Math.max(0, Math.floor(random() * options.length)));
    placed.set(planet, generatedPlacement(planet, options[randomIndex], result.ascendantSignIndex));
  }

  const placements = CHART_PLANET_ORDER.filter((name) => placed.has(name)).map((name) => placed.get(name)!);
  const filled = CHART_PLANET_ORDER.filter((name) =>
    generatedNames.has(name) && placed.has(name));
  return {
    ...result,
    placements,
    conflicts,
    unrecognised: result.unrecognised.map((issue) => ({ ...issue })),
    missing: result.missing.map((issue) => ({ ...issue })),
    unplaced: CHART_PLANET_ORDER.filter((name) => !placed.has(name)),
    fillRest: true,
    filled,
  };
}
