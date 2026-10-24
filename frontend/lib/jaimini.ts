import {
  SIGN_NAMES,
  wholeSignHouseNumber,
  type CharaDasha,
  type CharaKarakaRole,
  type ChartPlanet,
  type DashaNode,
  type DashaTree,
  type JaiminiData,
} from "@/types/chart";

/** Jaimini works with the seven classical grahas plus the nodes. */
const JAIMINI_GRAHAS = new Set([
  "Sun",
  "Moon",
  "Mars",
  "Mercury",
  "Jupiter",
  "Venus",
  "Saturn",
  "Rahu",
  "Ketu",
]);

/** Zodiac glyphs (text presentation) keyed by sign name, for the Chara dasha rows. */
export const SIGN_SYMBOLS: Record<string, string> = Object.fromEntries(
  ["♈", "♉", "♊", "♋", "♌", "♍", "♎", "♏", "♐", "♑", "♒", "♓"].map((glyph, index) => [
    SIGN_NAMES[index],
    `${glyph}︎`,
  ]),
);

export const CHARA_DASHA_LEVEL_NAMES = ["Mahadasha", "Antardasha"];

/** The Ascendant is called the Lagna in Jaimini. */
export function jaiminiBodyLabel(name: string): string {
  return name === "Ascendant" ? "Lagna" : name;
}

/**
 * The nine grahas of a chart with every Jaimini karaka role attached and
 * whole-sign house numbers counted from the Lagna (Jaimini is always whole
 * sign). The Ascendant is left out; the chart draws the Lagna itself.
 */
export function jaiminiDisplayPlanets(
  planets: ChartPlanet[],
  jaimini: JaiminiData,
): ChartPlanet[] {
  const roleByPlanet = new Map<string, CharaKarakaRole>(
    jaimini.karakas.map((karaka) => [karaka.planet, karaka.role]),
  );
  return planets
    .filter((planet) => JAIMINI_GRAHAS.has(planet.name))
    .map((planet) => ({
      ...planet,
      chara_karaka: roleByPlanet.get(planet.name) ?? null,
      house_number: wholeSignHouseNumber(planet.sign_index, jaimini.lagna_sign_index),
    }));
}

/** Body labels ("Lagna" included) grouped by the sign they occupy. */
export function bodiesBySign(jaimini: JaiminiData): Map<number, string[]> {
  const grouped = new Map<number, string[]>();
  const add = (sign: number, label: string) => {
    grouped.set(sign, [...(grouped.get(sign) ?? []), label]);
  };
  add(jaimini.lagna_sign_index, "Lagna");
  for (const planet of jaimini.rashi_drishti.planets) {
    add(planet.sign_index, planet.name);
  }
  return grouped;
}

/** Adapt the Chara dasha to the generic `DashaTimeline` tree (sign name as the "lord"). */
export function charaDashaToTree(chara: CharaDasha): DashaTree {
  return {
    dashas: chara.dashas.map(
      (mahadasha): DashaNode => ({
        lord: mahadasha.sign,
        note: mahadasha.cycle > 1 ? `Cycle ${mahadasha.cycle}` : undefined,
        start_date: mahadasha.start_date,
        end_date: mahadasha.end_date,
        antardashas: mahadasha.antardashas.map((antardasha) => ({
          lord: antardasha.sign,
          start_date: antardasha.start_date,
          end_date: antardasha.end_date,
        })),
      }),
    ),
  };
}

const KARAKA_BADGE_CLASS: Record<string, string> = {
  Atmakaraka: "bg-warning/20 text-warning border-warning/30",
  Amatyakaraka: "bg-accent/20 text-accent border-accent/30",
};

export function karakaBadgeClass(role: CharaKarakaRole): string {
  return KARAKA_BADGE_CLASS[role] ?? "bg-primary/15 text-primary border-primary/30";
}
