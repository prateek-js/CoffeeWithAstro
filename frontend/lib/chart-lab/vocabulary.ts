/**
 * Vocabulary tables for the Chart Lab plain-text chart parser.
 *
 * Pure data — every alias maps to a canonical planet index (into the 9-graha
 * order of `vimshottari.ts`), a `ZODIAC_SIGNS` index, or a `NAKSHATRAS` index.
 * The parser consumes these tables; nothing else should hand-roll sign or
 * nakshatra lists (controller context: reuse `moon-transit-engine.ts`).
 *
 * Sanskrit/vernacular sign names are the standard Jyotish equivalents
 * (Mesha..Meena). Nakshatra aliases cover the spelling variants users type
 * (e.g. "Mrigashira"/"Mrigasira", "Purva Phalguni"/"PurvaPhalguni").
 */

import { NAKSHATRAS, ZODIAC_SIGNS } from "@/lib/moon-transit-engine";

export const CHART_PLANET_ORDER = [
  "Sun",
  "Moon",
  "Mars",
  "Mercury",
  "Jupiter",
  "Venus",
  "Saturn",
  "Rahu",
  "Ketu",
] as const;

export type PlanetName = (typeof CHART_PLANET_ORDER)[number];

export const PLANETS: readonly PlanetName[] = CHART_PLANET_ORDER;

/** Lowercased alias -> canonical planet name. */
export const PLANET_ALIASES: Readonly<Record<string, PlanetName>> = buildPlanetAliases();

function buildPlanetAliases(): Record<string, PlanetName> {
  const aliases: Record<string, PlanetName> = {};
  const add = (planet: PlanetName, ...names: string[]) => {
    for (const name of names) aliases[name.toLowerCase()] = planet;
  };
  add("Sun", "Sun", "Surya", "Ravi");
  add("Moon", "Moon", "Chandra", "Chandrama");
  add("Mars", "Mars", "Mangal", "Mangala");
  add("Mercury", "Mercury", "Budh", "Budha");
  add("Jupiter", "Jupiter", "Guru", "Brihaspati");
  add("Venus", "Venus", "Shukra", "Sukra");
  add("Saturn", "Saturn", "Shani", "Sani");
  add("Rahu", "Rahu");
  add("Ketu", "Ketu");
  return aliases;
}

/** Lowercased alias -> sign index (0 = Aries). */
export const SIGN_ALIASES: Readonly<Record<string, number>> = buildSignAliases();

function buildSignAliases(): Record<string, number> {
  const aliases: Record<string, number> = {};
  const sanskrit = [
    "Mesha", "Vrishabha", "Mithuna", "Karka", "Simha", "Kanya",
    "Tula", "Vrishchika", "Dhanu", "Makara", "Kumbha", "Meena",
  ] as const;
  ZODIAC_SIGNS.forEach((name, index) => {
    aliases[name.toLowerCase()] = index;
    aliases[sanskrit[index].toLowerCase()] = index;
  });
  // Karka is also written "Karkataka"/"Karkata"; Simha as "Singha".
  aliases["karkataka"] = 3;
  aliases["karkata"] = 3;
  aliases["singha"] = 4;
  return aliases;
}

/** Lowercased alias -> nakshatra index (0 = Ashwini). */
export const NAKSHATRA_ALIASES: Readonly<Record<string, number>> = buildNakshatraAliases();

function buildNakshatraAliases(): Record<string, number> {
  const aliases: Record<string, number> = {};
  const variants: Record<number, string[]> = {
    4: ["Mrigashira", "Mrigasira", "Mrigashirsha", "Mrigasira"],
    19: ["Purva Ashadha", "Purvashadha", "Poorvashadha"],
    20: ["Uttara Ashadha", "Uttarashadha", "Uttarashada"],
    10: ["Purva Phalguni", "Purvaphalguni", "Poorva Phalguni", "Pubba"],
    11: ["Uttara Phalguni", "Uttaraphalguni", "Uttara Falguni"],
    24: ["Purva Bhadrapada", "Purvabhadrapada", "Poorva Bhadrapada"],
    25: ["Uttara Bhadrapada", "Uttarabhadrapada", "Poorvabhadra"],
    22: ["Shravana", "Sravana", "Thiruvonam"],
    23: ["Dhanishtha", "Dhanishta", "Avittam"],
    17: ["Jyeshtha", "Jyesta", "Kettai"],
  };
  NAKSHATRAS.forEach((nakshatra, index) => {
    aliases[nakshatra.name.toLowerCase()] = index;
    for (const variant of variants[index] ?? []) {
      aliases[variant.toLowerCase()] = index;
    }
  });
  return aliases;
}

/** Words that introduce the ascendant clause. */
export const ASCENDANT_WORDS = ["ascendant", "lagna", "rising", "asc"] as const;

/** Words that separate clauses besides punctuation and newlines. */
export const CLAUSE_SEPARATORS = [" and ", " with "] as const;

/** Words marking retrograde motion. "retro" is matched as a prefix. */
export const RETROGRADE_WORDS = ["retrograde", "℞", "retro"] as const;

/**
 * "fill the rest" (case-insensitive) — Task 5's `fillTheRest` does the actual
 * placing; here it only sets `ParseResult.fillRest` and is never reported as
 * unrecognised.
 */
export const FILL_REST_PHRASE = "fill the rest" as const;

/** Ordinal words -> 1-based house number. */
export const ORDINAL_WORDS: Readonly<Record<string, number>> = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6,
  seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12,
};

/** "st"/"nd"/"rd"/"th" suffixes accepted after a house numeral. */
export function isOrdinalSuffix(word: string): boolean {
  return /^(1st|2nd|3rd|4th|5th|6th|7th|8th|9th|10th|11th|12th)$/.test(word);
}

export function ordinalSuffixNumber(word: string): number | null {
  const match = word.match(/^(\d+)(st|nd|rd|th)$/);
  if (!match) return null;
  const n = Number(match[1]);
  return n >= 1 && n <= 12 ? n : null;
}

/** "15", "15.5", "15°", "15 deg", "15 degrees" — value in degrees, or null. */
export function parseDegreeToken(word: string): number | null {
  const match = word.match(/^(\d{1,2}(?:\.\d+)?)(?:°|deg(?:rees)?)?$/);
  if (!match) return null;
  const value = Number(match[1]);
  return value >= 0 && value < 30 ? value : null;
}

/** "pada" plus its number; the number is validated by the parser. */
export const PADA_WORD = "pada" as const;
