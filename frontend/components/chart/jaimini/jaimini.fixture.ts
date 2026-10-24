import type { ChartPlanet, JaiminiData } from "@/types/chart";

/**
 * Hand-built Jaimini payload (shape of `compute_jaimini`): Lagna Taurus,
 * Sun in Taurus (AK), Moon in Leo (AmK), Mars in Capricorn (BK).
 * Rashi drishti: Taurus sees Cancer/Libra/Capricorn; Capricorn sees Taurus/Leo/Scorpio.
 */
export const JAIMINI_FIXTURE: JaiminiData = {
  karaka_scheme: 7,
  lagna_sign_index: 1,
  lagna_sign_name: "Taurus",
  karakas: [
    {
      role: "Atmakaraka",
      abbr: "AK",
      planet: "Sun",
      sign_index: 1,
      sign_name: "Taurus",
      degree_in_sign: 25.5,
      signifies: "Self, soul and overall destiny",
      aspects_signs: [3, 6, 9],
      aspects_planets: ["Mars"],
    },
    {
      role: "Amatyakaraka",
      abbr: "AmK",
      planet: "Moon",
      sign_index: 4,
      sign_name: "Leo",
      degree_in_sign: 18.25,
      signifies: "Career, advisers and profession",
      aspects_signs: [0, 6, 9],
      aspects_planets: ["Mars"],
    },
    {
      role: "Bhratrikaraka",
      abbr: "BK",
      planet: "Mars",
      sign_index: 9,
      sign_name: "Capricorn",
      degree_in_sign: 7.75,
      signifies: "Siblings, courage and mentors",
      aspects_signs: [1, 4, 7],
      aspects_planets: ["Sun", "Ascendant", "Moon"],
    },
  ],
  karakamsa: { sign_index: 11, sign_name: "Pisces", planets: ["Sun"] },
  rashi_drishti: {
    sign_aspects: [
      [4, 7, 10], [3, 6, 9], [5, 8, 11], [1, 7, 10], [0, 6, 9], [2, 8, 11],
      [1, 4, 10], [0, 3, 9], [2, 5, 11], [1, 4, 7], [0, 3, 6], [2, 5, 8],
    ],
    planets: [
      { name: "Sun", sign_index: 1, sign_name: "Taurus", aspects_signs: [3, 6, 9], aspects_planets: ["Mars"] },
      { name: "Moon", sign_index: 4, sign_name: "Leo", aspects_signs: [0, 6, 9], aspects_planets: ["Mars"] },
      { name: "Mars", sign_index: 9, sign_name: "Capricorn", aspects_signs: [1, 4, 7], aspects_planets: ["Sun", "Ascendant", "Moon"] },
    ],
  },
  chara_dasha: {
    direction: "reverse",
    dashas: [
      {
        sign_index: 1,
        sign: "Taurus",
        cycle: 1,
        years: 8,
        start_date: "1990-01-01",
        end_date: "1998-01-01",
        antardashas: [
          { sign_index: 0, sign: "Aries", start_date: "1990-01-01", end_date: "1990-09-01" },
          { sign_index: 1, sign: "Taurus", start_date: "1990-09-01", end_date: "1998-01-01" },
        ],
      },
      {
        sign_index: 0,
        sign: "Aries",
        cycle: 1,
        years: 4,
        start_date: "1998-01-01",
        end_date: "2002-01-01",
        antardashas: [
          { sign_index: 1, sign: "Taurus", start_date: "1998-01-01", end_date: "2000-01-01" },
          { sign_index: 0, sign: "Aries", start_date: "2000-01-01", end_date: "2002-01-01" },
        ],
      },
    ],
  },
};

export function fixturePlanet(
  name: string,
  signIndex: number,
  signName: string,
  degree: number,
  extra: Partial<ChartPlanet> = {},
): ChartPlanet {
  return {
    planet_id: 0,
    name,
    longitude: signIndex * 30 + degree,
    sign_index: signIndex,
    sign_name: signName,
    degree_in_sign: degree,
    nakshatra_index: 0,
    nakshatra_name: "Ashwini",
    pada: 1,
    retrograde: false,
    speed: 1,
    dignity: "neutral",
    house_number: 1,
    ...extra,
  };
}
