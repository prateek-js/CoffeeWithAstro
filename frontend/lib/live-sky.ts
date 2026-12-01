/**
 * Live Sky view-model: turns the browser engine's raw output
 * (lib/moon-transit-engine.ts) into display data for the landing page's
 * Live Sky section. Pure functions, no DOM or React.
 */

import {
  calculateMoonIngressSchedule,
  calculateTransitingPlanets,
} from "./moon-transit-engine";

/** One row of the graha list. The Moon is not a row; it gets its own card. */
export interface GrahaRow {
  name: string;
  glyph: string;
  signIndex: number;
  signName: string;
  nakshatraName: string;
  pada: number;
  retrograde: boolean;
  longitude: number;
}

/** The Moon card above the graha list. */
export interface MoonCardView {
  illuminationPct: number;
  phaseName: string;
  waxing: boolean;
  tithiName: string;
  paksha: "Shukla" | "Krishna";
  signName: string;
  nakshatraName: string;
  pada: number;
  nextSignName: string;
  nextSignAt: Date;
}

/** One planet-body drawn on the orrery wheel (all 9, Moon innermost). */
export interface OrreryOrb {
  name: string;
  glyph: string;
  longitude: number;
  orbit: number;
  signName: string;
  nakshatraName: string;
  pada: number;
}

/** Everything the Live Sky section renders, for one instant. */
export interface LiveSkyView {
  asOf: Date;
  moon: MoonCardView;
  grahas: GrahaRow[];
  orbs: OrreryOrb[];
}

/** Display order of the list; the engine emits a different order. */
const GRAHA_ROW_ORDER = [
  "Sun",
  "Mars",
  "Mercury",
  "Jupiter",
  "Venus",
  "Saturn",
  "Rahu",
  "Ketu",
] as const;

/**
 * Orbit radii index 1-9 in classical Chaldean order outward from Earth:
 * Moon innermost, then Mercury, Venus, Sun, Mars, Jupiter, Saturn, with the
 * nodes on the outermost rings (they are shadow points, not bodies).
 */
const ORBIT_INDEX: Record<string, number> = {
  Moon: 1,
  Mercury: 2,
  Venus: 3,
  Sun: 4,
  Mars: 5,
  Jupiter: 6,
  Saturn: 7,
  Rahu: 8,
  Ketu: 9,
};

/**
 * The mean lunar nodes only ever regress, but the engine hardcodes
 * `isRetrograde: false` for them (it treats retrograde as apparent motion
 * of the body itself). The display carries the classical reading.
 */
const ALWAYS_RETROGRADE = new Set(["Rahu", "Ketu"]);

/**
 * Geocentric zodiac wheel position: longitude 0 (0 deg Aries) at the top
 * (-z), longitude increasing clockwise viewed from above.
 */
export function orbPosition(
  longitudeDeg: number,
  radius: number,
): { x: number; z: number } {
  const angle = (longitudeDeg * Math.PI) / 180;
  return {
    x: radius * Math.sin(angle),
    z: -radius * Math.cos(angle),
  };
}

/**
 * Adds calendar months, clamping the day of month when the target month is
 * shorter (Jan 31 + 1 month = Feb 28, never Mar 2/3 from double rollover).
 */
export function addMonthsClamped(date: Date, months: number): Date {
  const year = date.getFullYear();
  const month = date.getMonth();
  const day = date.getDate();

  const total = year * 12 + month + months;
  const targetYear = Math.floor(total / 12);
  const targetMonth = ((total % 12) + 12) % 12;
  const daysInTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();

  return new Date(
    targetYear,
    targetMonth,
    Math.min(day, daysInTargetMonth),
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
    date.getMilliseconds(),
  );
}

/** Builds the complete Live Sky view for one instant. */
export function buildLiveSky(date: Date): LiveSkyView {
  const { planets, moon } = calculateTransitingPlanets(date);
  const byName = new Map(planets.map((p) => [p.name, p]));

  const grahas: GrahaRow[] = GRAHA_ROW_ORDER.map((name) => {
    const planet = byName.get(name);
    if (!planet) {
      throw new Error(`Engine did not return a position for ${name}`);
    }
    return {
      name: planet.name,
      glyph: planet.symbol,
      signIndex: planet.signIndex,
      signName: planet.signName,
      nakshatraName: planet.nakshatraName,
      pada: planet.pada,
      retrograde:
        ALWAYS_RETROGRADE.has(planet.name) || planet.isRetrograde,
      longitude: planet.longitude,
    };
  });

  // Next Moon sign change: first scheduled ingress strictly after `date`.
  const schedule = calculateMoonIngressSchedule(
    date,
    addMonthsClamped(date, 2),
  );
  const nextIngress = schedule.find((e) => e.ingressTime.getTime() > date.getTime());
  if (!nextIngress) {
    throw new Error("Moon ingress schedule did not yield a future sign change");
  }

  const moonCard: MoonCardView = {
    illuminationPct: moon.illuminationPct,
    phaseName: moon.phaseName,
    waxing: moon.paksha === "Shukla",
    tithiName: moon.tithiName,
    paksha: moon.paksha,
    signName: moon.signName,
    nakshatraName: moon.nakshatraName,
    pada: moon.pada,
    nextSignName: nextIngress.signName,
    nextSignAt: nextIngress.ingressTime,
  };

  // The orrery draws all nine bodies; the list above shows eight.
  const orbs: OrreryOrb[] = planets.map((planet) => {
    const orbit = ORBIT_INDEX[planet.name];
    if (orbit === undefined) {
      throw new Error(
        `No orbit index assigned for ${planet.name}; add it to ORBIT_INDEX`,
      );
    }
    return {
      name: planet.name,
      glyph: planet.symbol,
      longitude: planet.longitude,
      orbit,
      signName: planet.signName,
      nakshatraName: planet.nakshatraName,
      pada: planet.pada,
    };
  });

  return { asOf: date, moon: moonCard, grahas, orbs };
}
