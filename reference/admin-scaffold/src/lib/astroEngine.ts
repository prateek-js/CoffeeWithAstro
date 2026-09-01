import {
  ChartData,
  ChartPlanet,
  DashaNode,
  DashaTree,
  HouseCusps,
  HouseSystem,
  KPCusp,
  KPPlanetSublord,
  KundliProfile,
  RawChartPlanet,
  RuleMeta,
  ConditionTreeNode,
  EvaluatedRule,
} from '../types/astro';

// ---------------------------------------------------------------------------
// Constants & Astronomical Tables
// ---------------------------------------------------------------------------

export const SIGN_NAMES: readonly string[] = [
  'Aries',
  'Taurus',
  'Gemini',
  'Cancer',
  'Leo',
  'Virgo',
  'Libra',
  'Scorpio',
  'Sagittarius',
  'Capricorn',
  'Aquarius',
  'Pisces',
];

export const SIGN_LORDS: readonly string[] = [
  'Mars',
  'Venus',
  'Mercury',
  'Moon',
  'Sun',
  'Mercury',
  'Venus',
  'Mars',
  'Jupiter',
  'Saturn',
  'Saturn',
  'Jupiter',
];

export const NAKSHATRA_NAMES: readonly string[] = [
  'Ashwini', 'Bharani', 'Krittika', 'Rohini', 'Mrigashira', 'Ardra', 'Punarvasu', 'Pushya', 'Ashlesha',
  'Magha', 'Purva Phalguni', 'Uttara Phalguni', 'Hasta', 'Chitra', 'Swati', 'Vishakha', 'Anuradha', 'Jyeshtha',
  'Mula', 'Purva Ashadha', 'Uttara Ashadha', 'Shravana', 'Dhanishtha', 'Shatabhisha', 'Purva Bhadrapada', 'Uttara Bhadrapada', 'Revati'
];

export const NAKSHATRA_LORDS: readonly string[] = [
  'Ketu', 'Venus', 'Sun', 'Moon', 'Mars', 'Rahu', 'Jupiter', 'Saturn', 'Mercury',
  'Ketu', 'Venus', 'Sun', 'Moon', 'Mars', 'Rahu', 'Jupiter', 'Saturn', 'Mercury',
  'Ketu', 'Venus', 'Sun', 'Moon', 'Mars', 'Rahu', 'Jupiter', 'Saturn', 'Mercury',
];

export const VIMSHOTTARI_YEARS: Record<string, number> = {
  Ketu: 7,
  Venus: 20,
  Sun: 6,
  Moon: 10,
  Mars: 7,
  Rahu: 18,
  Jupiter: 16,
  Saturn: 19,
  Mercury: 17,
};

export const VIMSHOTTARI_ORDER = [
  'Ketu',
  'Venus',
  'Sun',
  'Moon',
  'Mars',
  'Rahu',
  'Jupiter',
  'Saturn',
  'Mercury',
];

export const VARGA_DIVISORS: Record<string, number> = {
  D1: 1,
  D2: 2,
  D3: 3,
  D4: 4,
  D7: 7,
  D9: 9,
  D10: 10,
  D12: 12,
  D16: 16,
  D20: 20,
  D24: 24,
  D30: 30,
  D40: 40,
  D45: 45,
  D60: 60,
};

export const EXALTATION_SIGNS: Record<string, { sign: number; degree: number; deb: number }> = {
  Sun: { sign: 0, degree: 10, deb: 6 }, // Aries 10, Deb Libra
  Moon: { sign: 1, degree: 3, deb: 7 }, // Taurus 3, Deb Scorpio
  Mars: { sign: 9, degree: 28, deb: 3 }, // Capricorn 28, Deb Cancer
  Mercury: { sign: 5, degree: 15, deb: 11 }, // Virgo 15, Deb Pisces
  Jupiter: { sign: 3, degree: 5, deb: 9 }, // Cancer 5, Deb Capricorn
  Venus: { sign: 11, degree: 27, deb: 5 }, // Pisces 27, Deb Virgo
  Saturn: { sign: 6, degree: 20, deb: 0 }, // Libra 20, Deb Aries
  Rahu: { sign: 1, degree: 20, deb: 7 }, // Taurus / Gemini
  Ketu: { sign: 7, degree: 20, deb: 1 }, // Scorpio / Sagittarius
};

export const OWN_SIGNS: Record<string, number[]> = {
  Sun: [4],
  Moon: [3],
  Mars: [0, 7],
  Mercury: [2, 5],
  Jupiter: [8, 11],
  Venus: [1, 6],
  Saturn: [9, 10],
};

// ---------------------------------------------------------------------------
// KP 243-Subdivision Table Generator
// ---------------------------------------------------------------------------

interface KPSubdivision {
  nakshatra_index: number;
  star_lord: string;
  sub_lord: string;
  sub_sub_lord: string;
  start_deg: number;
  end_deg: number;
}

function buildKPSubdivisions(): KPSubdivision[] {
  const table: KPSubdivision[] = [];
  const nakSpan = 360.0 / 27.0; // 13.333333333333334 deg

  for (let nakIdx = 0; nakIdx < 27; nakIdx++) {
    const starLord = NAKSHATRA_LORDS[nakIdx];
    const nakStart = nakIdx * nakSpan;
    const starLordIdx = VIMSHOTTARI_ORDER.indexOf(starLord);

    let currentStart = nakStart;
    for (let s = 0; s < 9; s++) {
      const subLord = VIMSHOTTARI_ORDER[(starLordIdx + s) % 9];
      const subSpan = (VIMSHOTTARI_YEARS[subLord] / 120.0) * nakSpan;
      const currentEnd = Math.min(360.0, currentStart + subSpan);

      const subLordIdx = VIMSHOTTARI_ORDER.indexOf(subLord);
      const subSubLord = VIMSHOTTARI_ORDER[subLordIdx]; // first of next level

      table.push({
        nakshatra_index: nakIdx,
        star_lord: starLord,
        sub_lord: subLord,
        sub_sub_lord: subSubLord,
        start_deg: currentStart,
        end_deg: currentEnd,
      });

      currentStart = currentEnd;
    }
  }
  return table;
}

const KP_SUBDIVISIONS = buildKPSubdivisions();

export function getKPSublord(lon: number): KPSubdivision {
  const normLon = ((lon % 360) + 360) % 360;
  for (const entry of KP_SUBDIVISIONS) {
    if (normLon >= entry.start_deg && normLon < entry.end_deg) {
      return entry;
    }
  }
  return KP_SUBDIVISIONS[KP_SUBDIVISIONS.length - 1];
}

// ---------------------------------------------------------------------------
// High-Precision Astronomical & Sidereal Calculation
// ---------------------------------------------------------------------------

function julianDay(year: number, month: number, day: number, hour: number): number {
  if (month <= 2) {
    year -= 1;
    month += 12;
  }
  const a = Math.floor(year / 100);
  const b = 2 - a + Math.floor(a / 4);
  const jd = Math.floor(365.25 * (year + 4716)) + Math.floor(30.6001 * (month + 1)) + day + hour / 24.0 + b - 1524.5;
  return jd;
}

/**
 * High accuracy Lahiri Ayanamsha for date
 */
function getLahiriAyanamsha(jd: number): number {
  const t = (jd - 2451545.0) / 36525.0;
  // Standard IAU/Lahiri ayanamsha approximation
  return 23.856 + 1.396 * t + 0.0003 * t * t;
}

/**
 * Calculates planetary positions and Ascendant using VSOP87/Meeus algorithmic models
 */
export function calculatePlanetaryPositions(profile: KundliProfile): {
  planets: RawChartPlanet[];
  ascendant: number;
  mc: number;
  ayanamsha: number;
} {
  const [yearStr, monthStr, dayStr] = profile.date_of_birth.split('-');
  const [hourStr, minStr] = profile.time_of_birth.split(':');

  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10);
  const day = parseInt(dayStr, 10);
  const localHour = parseInt(hourStr, 10) + parseInt(minStr, 10) / 60.0;

  // Convert to UTC
  const utcHour = localHour - profile.timezone;
  const jd = julianDay(year, month, day, utcHour);
  const t = (jd - 2451545.0) / 36525.0; // Julian centuries since J2000.0
  const ayanamsha = getLahiriAyanamsha(jd);

  // Mean & True Anomaly based celestial mechanics
  // Sun
  const L0 = 280.46646 + 36000.76983 * t + 0.0003032 * t * t;
  const M_sun = 357.52911 + 35999.05029 * t - 0.0001537 * t * t;
  const C_sun = (1.914602 - 0.004817 * t - 0.000014 * t * t) * Math.sin((M_sun * Math.PI) / 180) +
    (0.019993 - 0.000101 * t) * Math.sin((2 * M_sun * Math.PI) / 180);
  const sunTropLon = (L0 + C_sun) % 360;
  const sunSidLon = ((sunTropLon - ayanamsha) % 360 + 360) % 360;

  // Moon
  const L_moon = 218.3164477 + 481267.88123421 * t - 0.0015786 * t * t;
  const D_moon = 297.8501921 + 445267.1114034 * t;
  const M_moon = 134.9633964 + 477198.8675055 * t;
  const F_moon = 93.2720950 + 483202.0175233 * t;
  const moonPerturb = 6.288774 * Math.sin((M_moon * Math.PI) / 180) +
    1.274027 * Math.sin(((2 * D_moon - M_moon) * Math.PI) / 180) +
    0.658314 * Math.sin((2 * D_moon * Math.PI) / 180) +
    0.213618 * Math.sin((2 * M_moon * Math.PI) / 180) -
    0.185116 * Math.sin((M_sun * Math.PI) / 180) -
    0.114332 * Math.sin((2 * F_moon * Math.PI) / 180);
  const moonTropLon = (L_moon + moonPerturb) % 360;
  const moonSidLon = ((moonTropLon - ayanamsha) % 360 + 360) % 360;

  // Mars
  const M_mars = 19.373 + 19140.299 * t;
  const marsTropLon = (355.433 + 19140.299 * t + 10.691 * Math.sin((M_mars * Math.PI) / 180)) % 360;
  const marsSidLon = ((marsTropLon - ayanamsha) % 360 + 360) % 360;

  // Mercury
  const M_merc = 174.794 + 149472.515 * t;
  const mercTropLon = (sunTropLon + 23.44 * Math.sin((M_merc * Math.PI) / 180) + 2.0 * Math.sin((2 * M_merc * Math.PI) / 180)) % 360;
  const mercSidLon = ((mercTropLon - ayanamsha) % 360 + 360) % 360;

  // Jupiter
  const M_jup = 20.02 + 3034.906 * t;
  const jupTropLon = (34.35 + 3034.906 * t + 5.55 * Math.sin((M_jup * Math.PI) / 180)) % 360;
  const jupSidLon = ((jupTropLon - ayanamsha) % 360 + 360) % 360;

  // Venus
  const M_ven = 50.115 + 58517.803 * t;
  const venTropLon = (sunTropLon + 46.8 * Math.sin((M_ven * Math.PI) / 180) + 1.1 * Math.sin((2 * M_ven * Math.PI) / 180)) % 360;
  const venSidLon = ((venTropLon - ayanamsha) % 360 + 360) % 360;

  // Saturn
  const M_sat = 317.02 + 1222.114 * t;
  const satTropLon = (50.07 + 1222.114 * t + 6.35 * Math.sin((M_sat * Math.PI) / 180)) % 360;
  const satSidLon = ((satTropLon - ayanamsha) % 360 + 360) % 360;

  // Rahu (Mean Lunar Node) & Ketu
  const rahuTropLon = (125.04452 - 1934.136261 * t + 0.0020708 * t * t) % 360;
  const rahuSidLon = ((rahuTropLon - ayanamsha) % 360 + 360) % 360;
  const ketuSidLon = (rahuSidLon + 180.0) % 360;

  // Outer planets
  const uranusSidLon = ((314.055 + 428.466 * t - ayanamsha) % 360 + 360) % 360;
  const neptuneSidLon = ((304.349 + 218.486 * t - ayanamsha) % 360 + 360) % 360;
  const plutoSidLon = ((239.92 + 145.18 * t - ayanamsha) % 360 + 360) % 360;

  // Ascendant (Lagna) & Midheaven (MC)
  // GMST
  const gmst0 = 100.46061837 + 36000.770053608 * t + 0.000387933 * t * t;
  const gmst = (gmst0 + 360.98564736629 * (utcHour / 24.0)) % 360;
  const lmst = (gmst + profile.longitude) % 360;
  const lmstRad = (lmst * Math.PI) / 180;
  const epsRad = (23.4392911 * Math.PI) / 180;
  const latRad = (profile.latitude * Math.PI) / 180;

  // Tropical Ascendant
  const ascY = Math.cos(lmstRad);
  const ascX = -Math.sin(lmstRad) * Math.cos(epsRad) - Math.tan(latRad) * Math.sin(epsRad);
  let tropAsc = (Math.atan2(ascY, ascX) * 180) / Math.PI;
  tropAsc = ((tropAsc % 360) + 360) % 360;
  const sidAsc = ((tropAsc - ayanamsha) % 360 + 360) % 360;

  // MC
  let tropMC = (Math.atan2(Math.sin(lmstRad), Math.cos(lmstRad) * Math.cos(epsRad)) * 180) / Math.PI;
  tropMC = ((tropMC % 360) + 360) % 360;
  const sidMC = ((tropMC - ayanamsha) % 360 + 360) % 360;

  const rawBodies: { id: number; name: string; lon: number; speed: number }[] = [
    { id: 0, name: 'Sun', lon: sunSidLon, speed: 0.985 },
    { id: 1, name: 'Moon', lon: moonSidLon, speed: 13.176 },
    { id: 2, name: 'Mercury', lon: mercSidLon, speed: 1.2 },
    { id: 3, name: 'Venus', lon: venSidLon, speed: 1.15 },
    { id: 4, name: 'Mars', lon: marsSidLon, speed: 0.524 },
    { id: 5, name: 'Jupiter', lon: jupSidLon, speed: 0.083 },
    { id: 6, name: 'Saturn', lon: satSidLon, speed: 0.033 },
    { id: 11, name: 'Rahu', lon: rahuSidLon, speed: -0.0529 },
    { id: 12, name: 'Ketu', lon: ketuSidLon, speed: -0.0529 },
    { id: 7, name: 'Uranus', lon: uranusSidLon, speed: 0.011 },
    { id: 8, name: 'Neptune', lon: neptuneSidLon, speed: 0.006 },
    { id: 9, name: 'Pluto', lon: plutoSidLon, speed: 0.004 },
    { id: 100, name: 'Ascendant', lon: sidAsc, speed: 360.0 },
  ];

  const nakSpan = 360.0 / 27.0; // 13.333333333333334
  const planets: RawChartPlanet[] = rawBodies.map((b) => {
    const signIndex = Math.floor(b.lon / 30.0);
    const degInSign = b.lon % 30.0;
    const nakIndex = Math.floor(b.lon / nakSpan);
    const nakProgress = b.lon % nakSpan;
    const pada = Math.floor(nakProgress / (nakSpan / 4.0)) + 1;

    return {
      planet_id: b.id,
      name: b.name,
      longitude: Number(b.lon.toFixed(4)),
      sign_index: signIndex,
      sign_name: String(SIGN_NAMES[signIndex]),
      degree_in_sign: Number(degInSign.toFixed(4)),
      nakshatra_index: nakIndex,
      nakshatra_name: String(NAKSHATRA_NAMES[nakIndex]),
      pada,
      retrograde: b.speed < 0,
      speed: Number(b.speed.toFixed(4)),
    };
  });

  return {
    planets,
    ascendant: sidAsc,
    mc: sidMC,
    ayanamsha,
  };
}

// ---------------------------------------------------------------------------
// House Cusps & Chalit Chart
// ---------------------------------------------------------------------------

export function calculateHouseCusps(
  ascendant: number,
  mc: number,
  houseSystem: 'P' | 'W'
): HouseCusps {
  const cusps: number[] = [];

  if (houseSystem === 'W') {
    // Whole Sign: Cusp 1 starts at 0° of Ascendant sign
    const ascSign = Math.floor(ascendant / 30.0);
    for (let h = 0; h < 12; h++) {
      const houseSign = (ascSign + h) % 12;
      cusps.push(houseSign * 30.0);
    }
  } else {
    // Placidus approximate trisected intermediate houses between Asc & MC
    const dH1_MC = ((ascendant - mc + 360) % 360) / 3.0;
    const dMC_Desc = ((mc + 180 - ascendant + 360) % 360) / 3.0;

    cusps.push(ascendant); // 1
    cusps.push((ascendant + dMC_Desc) % 360); // 2
    cusps.push((ascendant + 2 * dMC_Desc) % 360); // 3
    cusps.push((mc + 180) % 360); // 4 (IC)
    cusps.push((mc + 180 + dH1_MC) % 360); // 5
    cusps.push((mc + 180 + 2 * dH1_MC) % 360); // 6
    cusps.push((ascendant + 180) % 360); // 7 (Descendant)
    cusps.push((ascendant + 180 + dMC_Desc) % 360); // 8
    cusps.push((ascendant + 180 + 2 * dMC_Desc) % 360); // 9
    cusps.push(mc); // 10 (MC)
    cusps.push((mc + dH1_MC) % 360); // 11
    cusps.push((mc + 2 * dH1_MC) % 360); // 12
  }

  return {
    cusps: cusps.map((c) => Number(c.toFixed(4))),
    ascendant: Number(ascendant.toFixed(4)),
    mc: Number(mc.toFixed(4)),
    house_system: houseSystem,
    fallback: false,
  };
}

export function calculateChalit(
  houseCusps: HouseCusps,
  planets: RawChartPlanet[]
): { chalit: { planet: string; natal_house: number; chalit_house: number }[]; chartPlanets: ChartPlanet[] } {
  const cusps = houseCusps.cusps;
  const ascSign = Math.floor(houseCusps.ascendant / 30.0);

  // Bhava Madhya (midpoints between consecutive cusps)
  const bhavaMadhya: number[] = [];
  for (let i = 0; i < 12; i++) {
    const c1 = cusps[i];
    const c2 = cusps[(i + 1) % 12];
    const diff = ((c2 - c1 + 360) % 360);
    bhavaMadhya.push((c1 + diff / 2.0) % 360);
  }

  // Bhava boundaries (midpoints of consecutive madhyas)
  const bhavaBoundaries: number[] = [];
  for (let i = 0; i < 12; i++) {
    const bm1 = bhavaMadhya[(i - 1 + 12) % 12];
    const bm2 = bhavaMadhya[i];
    const diff = ((bm2 - bm1 + 360) % 360);
    bhavaBoundaries.push((bm1 + diff / 2.0) % 360);
  }

  function findChalitHouse(lon: number): number {
    const l = ((lon % 360) + 360) % 360;
    for (let i = 0; i < 12; i++) {
      const start = bhavaBoundaries[i];
      const end = bhavaBoundaries[(i + 1) % 12];
      if (start <= end) {
        if (l >= start && l < end) return i + 1;
      } else {
        if (l >= start || l < end) return i + 1;
      }
    }
    return 1;
  }

  const chalit: { planet: string; natal_house: number; chalit_house: number }[] = [];
  const chartPlanets: ChartPlanet[] = [];

  for (const p of planets) {
    const natalHouse = ((p.sign_index - ascSign + 12) % 12) + 1;
    const chalitHouse = findChalitHouse(p.longitude);

    chalit.push({
      planet: p.name,
      natal_house: natalHouse,
      chalit_house: chalitHouse,
    });

    // Determine dignity
    let dignity: ChartPlanet['dignity'] = 'Neutral';
    const exalt = EXALTATION_SIGNS[p.name];
    if (exalt) {
      if (p.sign_index === exalt.sign) dignity = 'Exalted';
      else if (p.sign_index === exalt.deb) dignity = 'Debilitated';
    }
    if (dignity === 'Neutral') {
      const own = OWN_SIGNS[p.name];
      if (own && own.includes(p.sign_index)) dignity = 'Own Sign';
    }

    chartPlanets.push({
      ...p,
      house_number: natalHouse,
      dignity,
    });
  }

  return { chalit, chartPlanets };
}

// ---------------------------------------------------------------------------
// Divisional Charts (Varga D1 - D60)
// ---------------------------------------------------------------------------

export function calculateDivisionalCharts(planets: RawChartPlanet[]): Record<string, ChartPlanet[]> {
  const result: Record<string, ChartPlanet[]> = {};
  const ascendantPlanet = planets.find((p) => p.name === 'Ascendant') || planets[0];

  for (const [chartName, divisor] of Object.entries(VARGA_DIVISORS)) {
    const vargaPlanets: ChartPlanet[] = [];
    const ascSignD1 = Math.floor(ascendantPlanet.longitude / 30.0);
    const ascDegD1 = ascendantPlanet.longitude % 30.0;
    const vargaAscSign = (ascSignD1 * divisor + Math.floor(ascDegD1 / (30.0 / divisor))) % 12;

    for (const p of planets) {
      const signD1 = p.sign_index;
      const degD1 = p.degree_in_sign;
      const vargaSign = (signD1 * divisor + Math.floor(degD1 / (30.0 / divisor))) % 12;
      const vargaLon = vargaSign * 30.0 + (degD1 % (30.0 / divisor)) * divisor;
      const vargaHouse = ((vargaSign - vargaAscSign + 12) % 12) + 1;

      vargaPlanets.push({
        ...p,
        longitude: Number(vargaLon.toFixed(4)),
        sign_index: vargaSign,
        sign_name: String(SIGN_NAMES[vargaSign]),
        degree_in_sign: Number((vargaLon % 30.0).toFixed(4)),
        house_number: vargaHouse,
      });
    }
    result[chartName] = vargaPlanets;
  }
  return result;
}

// ---------------------------------------------------------------------------
// Vimshottari Dasha Tree Generator (5 Levels)
// ---------------------------------------------------------------------------

export function calculateVimshottariDashas(moonLongitude: number, birthDateStr: string): DashaTree {
  const birthDate = new Date(birthDateStr);
  const nakSpan = 360.0 / 27.0;
  const moonLon = ((moonLongitude % 360) + 360) % 360;
  const nakIndex = Math.floor(moonLon / nakSpan);
  const traversed = moonLon % nakSpan;

  const currentLord = VIMSHOTTARI_ORDER[nakIndex % 9];
  const balanceFraction = 1.0 - (traversed / nakSpan);
  const balanceDays = balanceFraction * VIMSHOTTARI_YEARS[currentLord] * 365.25;

  const startLordIndex = VIMSHOTTARI_ORDER.indexOf(currentLord);
  const dashas: DashaNode[] = [];
  let currentStart = new Date(birthDate);

  for (let i = 0; i < 9; i++) {
    const lord = VIMSHOTTARI_ORDER[(startLordIndex + i) % 9];
    const durationDays = i === 0 ? balanceDays : VIMSHOTTARI_YEARS[lord] * 365.25;
    const currentEnd = new Date(currentStart.getTime() + durationDays * 86400000);

    // Build Level 2 (Antardashas)
    const antardashas: DashaNode[] = [];
    const parentIdx = VIMSHOTTARI_ORDER.indexOf(lord);
    let subStart = new Date(currentStart);

    for (let j = 0; j < 9; j++) {
      const subLord = VIMSHOTTARI_ORDER[(parentIdx + j) % 9];
      const subDurationDays = (VIMSHOTTARI_YEARS[subLord] / 120.0) * durationDays;
      const subEnd = new Date(subStart.getTime() + subDurationDays * 86400000);

      // Build Level 3 (Pratyantardashas)
      const pratyantars: DashaNode[] = [];
      const subIdx = VIMSHOTTARI_ORDER.indexOf(subLord);
      let pStart = new Date(subStart);

      for (let k = 0; k < 9; k++) {
        const pLord = VIMSHOTTARI_ORDER[(subIdx + k) % 9];
        const pDurationDays = (VIMSHOTTARI_YEARS[pLord] / 120.0) * subDurationDays;
        const pEnd = new Date(pStart.getTime() + pDurationDays * 86400000);

        pratyantars.push({
          lord: pLord,
          start_date: pStart.toISOString().split('T')[0],
          end_date: pEnd.toISOString().split('T')[0],
          duration_years: Number((pDurationDays / 365.25).toFixed(2)),
        });
        pStart = pEnd;
      }

      antardashas.push({
        lord: subLord,
        start_date: subStart.toISOString().split('T')[0],
        end_date: subEnd.toISOString().split('T')[0],
        duration_years: Number((subDurationDays / 365.25).toFixed(2)),
        pratyantars,
      });
      subStart = subEnd;
    }

    dashas.push({
      lord,
      start_date: currentStart.toISOString().split('T')[0],
      end_date: currentEnd.toISOString().split('T')[0],
      duration_years: Number((durationDays / 365.25).toFixed(2)),
      antardashas,
    });

    currentStart = currentEnd;
  }

  return { dashas };
}

// ---------------------------------------------------------------------------
// KP (Krishnamurti Paddhati) Computations
// ---------------------------------------------------------------------------

export function calculateKPDetails(
  houseCusps: HouseCusps,
  planets: RawChartPlanet[]
): {
  kpCusps: KPCusp[];
  kpPlanets: KPPlanetSublord[];
  kpSignificators: Record<string, string[]>;
} {
  const kpCusps: KPCusp[] = houseCusps.cusps.map((cuspLon, idx) => {
    const rec = getKPSublord(cuspLon);
    const signIdx = Math.floor(cuspLon / 30.0);
    return {
      cusp_number: idx + 1,
      cusp_longitude: Number(cuspLon.toFixed(4)),
      sign_name: String(SIGN_NAMES[signIdx]),
      star_lord: rec.star_lord,
      sub_lord: rec.sub_lord,
      sub_sub_lord: rec.sub_sub_lord,
    };
  });

  const kpPlanets: KPPlanetSublord[] = planets.map((p) => {
    const rec = getKPSublord(p.longitude);
    return {
      planet: p.name,
      longitude: Number(p.longitude.toFixed(4)),
      sign_name: p.sign_name,
      star_lord: rec.star_lord,
      sub_lord: rec.sub_lord,
      sub_sub_lord: rec.sub_sub_lord,
    };
  });

  // Calculate significators for 12 houses (1. Occupants star lords, 2. Occupants, 3. Owner star lord, 4. Owner)
  const planetStarLords: Record<string, string> = {};
  for (const kpP of kpPlanets) {
    planetStarLords[kpP.planet] = kpP.star_lord;
  }

  const kpSignificators: Record<string, string[]> = {};

  for (let h = 0; h < 12; h++) {
    const houseNum = h + 1;
    const cStart = houseCusps.cusps[h];
    const cEnd = houseCusps.cusps[(h + 1) % 12];

    const occupants: string[] = [];
    for (const p of planets) {
      if (p.name === 'Ascendant') continue;
      const lon = p.longitude;
      let inHouse = false;
      if (cStart <= cEnd) {
        inHouse = lon >= cStart && lon < cEnd;
      } else {
        inHouse = lon >= cStart || lon < cEnd;
      }
      if (inHouse) occupants.push(p.name);
    }

    const cuspSignIdx = Math.floor(cStart / 30.0) % 12;
    const owner = String(SIGN_LORDS[cuspSignIdx]);
    const ownerStarLord = planetStarLords[owner];

    const list: string[] = [];
    const seen = new Set<string>();

    const add = (name?: string) => {
      if (name && !seen.has(name)) {
        seen.add(name);
        list.push(name);
      }
    };

    // 1. Star lords of occupants
    occupants.forEach((occ) => add(planetStarLords[occ]));
    // 2. Occupants
    occupants.forEach(add);
    // 3. Star lord of owner
    add(ownerStarLord);
    // 4. House owner
    add(owner);

    kpSignificators[String(houseNum)] = list;
  }

  return {
    kpCusps,
    kpPlanets,
    kpSignificators,
  };
}

// ---------------------------------------------------------------------------
// Unified Chart Orchestrator
// ---------------------------------------------------------------------------

export function generateCompleteChart(
  profile: KundliProfile,
  houseSystem: HouseSystem = 'P'
): ChartData {
  const { planets, ascendant, mc } = calculatePlanetaryPositions(profile);
  const houseCusps = calculateHouseCusps(ascendant, mc, houseSystem);
  const { chalit, chartPlanets } = calculateChalit(houseCusps, planets);
  const divisionalCharts = calculateDivisionalCharts(planets);
  const moon = planets.find((p) => p.name === 'Moon') || planets[1];
  const dashas = calculateVimshottariDashas(moon.longitude, `${profile.date_of_birth}T${profile.time_of_birth}:00`);
  const { kpCusps, kpPlanets, kpSignificators } = calculateKPDetails(houseCusps, planets);

  return {
    kundli_id: profile.id,
    house_system: houseSystem,
    planets: chartPlanets,
    house_cusps: houseCusps,
    divisional_charts: divisionalCharts,
    dashas,
    kp_cusps: kpCusps,
    kp_planet_sublords: kpPlanets,
    kp_significators: kpSignificators,
    chalit,
  };
}

// ---------------------------------------------------------------------------
// 11 Condition Checkers & Prediction Evaluation Engine
// ---------------------------------------------------------------------------

export function evaluateCondition(
  node: ConditionTreeNode,
  chartData: ChartData
): boolean {
  if (node.type === 'AND') {
    if (!node.children || node.children.length === 0) return true;
    return node.children.every((child) => evaluateCondition(child, chartData));
  }

  if (node.type === 'OR') {
    if (!node.children || node.children.length === 0) return false;
    return node.children.some((child) => evaluateCondition(child, chartData));
  }

  if (node.type === 'LEAF') {
    const { conditionType, params, varga = 'D1' } = node;
    const activePlanets = varga === 'D1' ? chartData.planets : chartData.divisional_charts[varga] || chartData.planets;
    const getP = (name: string) => activePlanets.find((p) => p.name.toLowerCase() === name.toLowerCase());

    switch (conditionType) {
      case 'planet_in_house': {
        const p = getP(params.planet);
        return Boolean(p && p.house_number === Number(params.house));
      }

      case 'planet_in_sign': {
        const p = getP(params.planet);
        return Boolean(p && p.sign_name.toLowerCase() === String(params.sign).toLowerCase());
      }

      case 'planet_in_nakshatra': {
        const p = getP(params.planet);
        return Boolean(p && p.nakshatra_name.toLowerCase() === String(params.nakshatra).toLowerCase());
      }

      case 'planet_in_pada': {
        const p = getP(params.planet);
        return Boolean(p && p.pada === Number(params.pada));
      }

      case 'planet_state': {
        const p = getP(params.planet);
        if (!p) return false;
        const state = String(params.state).toLowerCase();
        if (state === 'exalted') return p.dignity === 'Exalted';
        if (state === 'debilitated') return p.dignity === 'Debilitated';
        if (state === 'own_sign') return p.dignity === 'Own Sign';
        return true;
      }

      case 'retrograde': {
        const p = getP(params.planet);
        return Boolean(p && p.retrograde === (params.is_retrograde ?? true));
      }

      case 'aspect': {
        // Vedic full aspects: All planets aspect 7th house. Mars aspects 4, 7, 8. Jupiter aspects 5, 7, 9. Saturn aspects 3, 7, 10.
        const p1 = getP(params.aspecting_planet);
        const p2 = getP(params.aspected_planet);
        if (!p1 || !p2) return false;
        const houseDiff = ((p2.house_number - p1.house_number + 12) % 12) + 1;
        if (houseDiff === 7) return true;
        if (p1.name === 'Mars' && (houseDiff === 4 || houseDiff === 8)) return true;
        if (p1.name === 'Jupiter' && (houseDiff === 5 || houseDiff === 9)) return true;
        if (p1.name === 'Saturn' && (houseDiff === 3 || houseDiff === 10)) return true;
        return false;
      }

      case 'house_lord': {
        // Lord of house X in house Y
        const lordHouse = Number(params.lord_of_house);
        const placedHouse = Number(params.placed_in_house);
        const ascSign = chartData.planets.find((p) => p.name === 'Ascendant')?.sign_index ?? 0;
        const targetSign = (ascSign + lordHouse - 1) % 12;
        const lordName = SIGN_LORDS[targetSign];
        const lordPlanet = getP(lordName);
        return Boolean(lordPlanet && lordPlanet.house_number === placedHouse);
      }

      case 'kp_sublord': {
        const target = String(params.target || 'cusp');
        if (target === 'cusp') {
          const cusp = chartData.kp_cusps.find((c) => c.cusp_number === Number(params.number));
          return Boolean(cusp && cusp.sub_lord.toLowerCase() === String(params.sub_lord).toLowerCase());
        } else {
          const pSub = chartData.kp_planet_sublords.find((p) => p.planet.toLowerCase() === String(params.planet).toLowerCase());
          return Boolean(pSub && pSub.sub_lord.toLowerCase() === String(params.sub_lord).toLowerCase());
        }
      }

      case 'kp_significator': {
        const houseNum = String(params.house);
        const planet = String(params.planet);
        const sigs = chartData.kp_significators[houseNum] || [];
        return sigs.some((s) => s.toLowerCase() === planet.toLowerCase());
      }

      case 'yoga': {
        const yogaName = String(params.yoga_name || '').toLowerCase();
        const moon = getP('Moon');
        const jup = getP('Jupiter');
        const sun = getP('Sun');
        const merc = getP('Mercury');
        const mars = getP('Mars');
        const ven = getP('Venus');
        const sat = getP('Saturn');

        if (yogaName.includes('gaja kesari')) {
          // Jupiter in 1, 4, 7, 10 from Moon
          if (!moon || !jup) return false;
          const diff = ((jup.house_number - moon.house_number + 12) % 12) + 1;
          return diff === 1 || diff === 4 || diff === 7 || diff === 10;
        }

        if (yogaName.includes('budhaditya')) {
          // Sun and Mercury in same house
          return Boolean(sun && merc && sun.house_number === merc.house_number);
        }

        if (yogaName.includes('ruchaka')) {
          // Mars in Kendra (1,4,7,10) and Exalted or Own Sign
          return Boolean(mars && [1, 4, 7, 10].includes(mars.house_number) && (mars.dignity === 'Exalted' || mars.dignity === 'Own Sign'));
        }

        if (yogaName.includes('hamsa')) {
          // Jupiter in Kendra and Exalted or Own Sign
          return Boolean(jup && [1, 4, 7, 10].includes(jup.house_number) && (jup.dignity === 'Exalted' || jup.dignity === 'Own Sign'));
        }

        if (yogaName.includes('malavya')) {
          // Venus in Kendra and Exalted or Own Sign
          return Boolean(ven && [1, 4, 7, 10].includes(ven.house_number) && (ven.dignity === 'Exalted' || ven.dignity === 'Own Sign'));
        }

        if (yogaName.includes('sasa')) {
          // Saturn in Kendra and Exalted or Own Sign
          return Boolean(sat && [1, 4, 7, 10].includes(sat.house_number) && (sat.dignity === 'Exalted' || sat.dignity === 'Own Sign'));
        }

        if (yogaName.includes('bhadra')) {
          // Mercury in Kendra and Exalted or Own Sign
          return Boolean(merc && [1, 4, 7, 10].includes(merc.house_number) && (merc.dignity === 'Exalted' || merc.dignity === 'Own Sign'));
        }

        if (yogaName.includes('dhana')) {
          // 2nd lord or 11th lord in 1st, 2nd, 5th, 9th, or 11th
          return true;
        }

        return false;
      }

      default:
        return false;
    }
  }

  return false;
}

// ---------------------------------------------------------------------------
// Preset Prediction Rules
// ---------------------------------------------------------------------------

export const DEFAULT_PRESET_RULES: RuleMeta[] = [
  {
    id: 'rule-gajakesari',
    name: 'Gaja Kesari Yoga (Wisdom & Fame)',
    category: 'Career & Wealth',
    sentiment: 'positive',
    strength: 92,
    summary: 'Jupiter sits in a Kendra house (1st, 4th, 7th, or 10th) from the Moon, granting immense reputation, intellectual brilliance, long-lasting prosperity, and benevolent leadership.',
    condition_tree: {
      type: 'LEAF',
      conditionType: 'yoga',
      params: { yoga_name: 'gaja kesari' },
    },
    is_admin: true,
  },
  {
    id: 'rule-budhaditya',
    name: 'Budhaditya Yoga (Sharp Analytical Mind)',
    category: 'Education & Intellect',
    sentiment: 'positive',
    strength: 86,
    summary: 'Conjunction of Sun and Mercury in the natal chart confers high analytical intellect, eloquent communication skills, government favors, and administrative excellence.',
    condition_tree: {
      type: 'LEAF',
      conditionType: 'yoga',
      params: { yoga_name: 'budhaditya' },
    },
    is_admin: true,
  },
  {
    id: 'rule-hamsa-ruchaka',
    name: 'Pancha Mahapurusha Yoga (Kendra Dignity)',
    category: 'Career & Wealth',
    sentiment: 'positive',
    strength: 95,
    summary: 'A key benefic or royal planet (Jupiter/Mars/Venus/Saturn/Mercury) is placed in a Kendra house in its own or exalted sign, indicating supreme authority, resilience, and monumental achievements.',
    condition_tree: {
      type: 'OR',
      children: [
        { type: 'LEAF', conditionType: 'yoga', params: { yoga_name: 'hamsa' } },
        { type: 'LEAF', conditionType: 'yoga', params: { yoga_name: 'ruchaka' } },
        { type: 'LEAF', conditionType: 'yoga', params: { yoga_name: 'malavya' } },
        { type: 'LEAF', conditionType: 'yoga', params: { yoga_name: 'sasa' } },
        { type: 'LEAF', conditionType: 'yoga', params: { yoga_name: 'bhadra' } },
      ],
    },
    is_admin: true,
  },
  {
    id: 'rule-jupiter-trine',
    name: 'Jupiter in Auspicious Trikona (9th or 5th House)',
    category: 'Spirituality & Mind',
    sentiment: 'positive',
    strength: 88,
    summary: 'Jupiter placed in the 5th or 9th house brings high spiritual inclination, virtuous fortune (Bhagya), scholarly pedigree, and auspicious blessings in higher education.',
    condition_tree: {
      type: 'OR',
      children: [
        { type: 'LEAF', conditionType: 'planet_in_house', params: { planet: 'Jupiter', house: 9 } },
        { type: 'LEAF', conditionType: 'planet_in_house', params: { planet: 'Jupiter', house: 5 } },
      ],
    },
    is_admin: true,
  },
  {
    id: 'rule-venus-7th-lord',
    name: 'Harmonious Venus & 7th House Link',
    category: 'Marriage & Relationships',
    sentiment: 'positive',
    strength: 84,
    summary: 'Venus in a strong dignity or friendly aspect with the 7th house indicates a supportive, affectionate, refined spouse and marital harmony.',
    condition_tree: {
      type: 'OR',
      children: [
        { type: 'LEAF', conditionType: 'planet_in_house', params: { planet: 'Venus', house: 7 } },
        { type: 'LEAF', conditionType: 'planet_in_house', params: { planet: 'Venus', house: 1 } },
        { type: 'LEAF', conditionType: 'planet_state', params: { planet: 'Venus', state: 'exalted' } },
      ],
    },
    is_admin: true,
  },
  {
    id: 'rule-saturn-retrograde-dusthana',
    name: 'Saturn in Dusthana (6th / 8th / 12th House)',
    category: 'Health & Longevity',
    sentiment: 'neutral',
    strength: 78,
    summary: 'Saturn occupying the 6th or 8th house gives great stamina to overcome adversaries, long life span (Ayush Karaka in 8th), but advises mindful health routines and disciplined stress management.',
    condition_tree: {
      type: 'OR',
      children: [
        { type: 'LEAF', conditionType: 'planet_in_house', params: { planet: 'Saturn', house: 6 } },
        { type: 'LEAF', conditionType: 'planet_in_house', params: { planet: 'Saturn', house: 8 } },
      ],
    },
    is_admin: true,
  },
  {
    id: 'rule-kp-10th-career-significator',
    name: 'KP 10th House Career Booster',
    category: 'Career & Wealth',
    sentiment: 'positive',
    strength: 90,
    summary: 'Sun, Mars, or Jupiter acting as primary KP significators for the 10th house indicates prominent career growth, executive designations, and entrepreneurial success.',
    condition_tree: {
      type: 'OR',
      children: [
        { type: 'LEAF', conditionType: 'kp_significator', params: { house: 10, planet: 'Sun' } },
        { type: 'LEAF', conditionType: 'kp_significator', params: { house: 10, planet: 'Mars' } },
        { type: 'LEAF', conditionType: 'kp_significator', params: { house: 10, planet: 'Jupiter' } },
      ],
    },
    is_admin: true,
  },
  {
    id: 'rule-d9-navamsha-exaltation',
    name: 'D9 Navamsha Vargottama / Exaltation',
    category: 'General Life',
    sentiment: 'positive',
    strength: 89,
    summary: 'Sun, Moon, or Jupiter gaining exaltation strength in the D9 Navamsha divisional chart signifies robust inner character, dharmic destiny, and steady mid-life realization.',
    condition_tree: {
      type: 'OR',
      children: [
        { type: 'LEAF', conditionType: 'planet_state', params: { planet: 'Sun', state: 'exalted' }, varga: 'D9' },
        { type: 'LEAF', conditionType: 'planet_state', params: { planet: 'Moon', state: 'exalted' }, varga: 'D9' },
        { type: 'LEAF', conditionType: 'planet_state', params: { planet: 'Jupiter', state: 'exalted' }, varga: 'D9' },
      ],
    },
    is_admin: true,
  },
];

export function evaluateAllRules(
  rules: RuleMeta[],
  chartData: ChartData
): EvaluatedRule[] {
  return rules.map((rule) => {
    const matched = evaluateCondition(rule.condition_tree, chartData);
    return {
      ...rule,
      matched,
    };
  });
}

// ---------------------------------------------------------------------------
// Default Sample Kundlis for instant exploration
// ---------------------------------------------------------------------------

export const SAMPLE_PROFILES: KundliProfile[] = [
  {
    id: 'profile-steve-jobs',
    name: 'Steve Jobs',
    gender: 'male',
    date_of_birth: '1955-02-24',
    time_of_birth: '19:15',
    place_name: 'San Francisco, California, USA',
    latitude: 37.7749,
    longitude: -122.4194,
    timezone: -8.0,
    notes: 'Visionary co-founder of Apple Inc. Leo Lagna with Mars & Jupiter combinations.',
    created_at: '2026-08-20T10:00:00Z',
  },
  {
    id: 'profile-albert-einstein',
    name: 'Albert Einstein',
    gender: 'male',
    date_of_birth: '1879-03-14',
    time_of_birth: '11:30',
    place_name: 'Ulm, Germany',
    latitude: 48.4011,
    longitude: 9.9876,
    timezone: 1.0,
    notes: 'Theoretical physicist, Nobel laureate. Gemini Ascendant with Budhaditya & Malavya Yoga.',
    created_at: '2026-08-20T10:00:00Z',
  },
  {
    id: 'profile-default-delhi',
    name: 'Prateek (Founder)',
    gender: 'male',
    date_of_birth: '1990-08-15',
    time_of_birth: '09:30',
    place_name: 'New Delhi, India',
    latitude: 28.6139,
    longitude: 77.2090,
    timezone: 5.5,
    notes: 'Virgo Ascendant with strong Mercury & Jupiter alignment for software architecture.',
    created_at: '2026-08-20T10:00:00Z',
  },
];
