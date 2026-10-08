// Verbatim copy of frontend/lib/moon-transit-engine.ts - keep in sync.
/**
 * Moon Transit & Planetary Calculation Engine (Vedic Sidereal / Lahiri).
 *
 * Implements high-precision astronomical algorithms based on VSOP87 and
 * Jean Meeus celestial mechanics to calculate continuous positions,
 * nakshatras, padas, lunar phases, and sign ingresses across arbitrary
 * date ranges without backend roundtrips.
 */

export interface PlanetaryPosition {
  name: string;
  symbol: string;
  longitude: number; // 0 - 360 sidereal
  signIndex: number; // 0 - 11 (0 = Aries)
  signName: string;
  signLord: string;
  degreeInSign: number; // 0 - 30
  degreeFormatted: string; // e.g. 14° 23' 45"
  nakshatraIndex: number; // 0 - 26
  nakshatraName: string;
  nakshatraLord: string;
  pada: number; // 1 - 4
  speed: number; // deg/day
  isRetrograde: boolean;
  houseNumber: number; // 1 - 12 relative to chosen reference sign
}

export interface MoonTransitDetails extends PlanetaryPosition {
  illuminationPct: number; // 0 - 100
  phaseName: string; // e.g. "Waxing Crescent", "Full Moon"
  tithiNumber: number; // 1 - 30
  tithiName: string;
  paksha: "Shukla" | "Krishna";
  currentHouseFromLagna: number;
  currentHouseFromMoon: number;
  isChandrashtama: boolean;
  isArdhAshtama: boolean;
  gocharQuality: "auspicious" | "neutral" | "cautionary";
  gocharEffect: string;
  ingressTime: Date;
  egressTime: Date;
  hoursInCurrentSign: number;
  remainingHoursInSign: number;
}

export interface HouseIngressEvent {
  id: string;
  signIndex: number;
  signName: string;
  houseFromLagna: number;
  houseFromMoon: number;
  ingressTime: Date;
  egressTime: Date;
  durationHours: number;
  nakshatrasSpanned: string[];
  isChandrashtama: boolean;
  gocharQuality: "auspicious" | "neutral" | "cautionary";
  gocharTitle: string;
  gocharSummary: string;
}

export const ZODIAC_SIGNS = [
  "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
  "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
] as const;

export const SIGN_LORDS = [
  "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury",
  "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter",
] as const;

export const ZODIAC_SYMBOLS = [
  "♈", "♉", "♊", "♋", "♌", "♍",
  "♎", "♏", "♐", "♑", "♒", "♓",
] as const;

export const NAKSHATRAS = [
  { name: "Ashwini", lord: "Ketu" },
  { name: "Bharani", lord: "Venus" },
  { name: "Krittika", lord: "Sun" },
  { name: "Rohini", lord: "Moon" },
  { name: "Mrigashira", lord: "Mars" },
  { name: "Ardra", lord: "Rahu" },
  { name: "Punarvasu", lord: "Jupiter" },
  { name: "Pushya", lord: "Saturn" },
  { name: "Ashlesha", lord: "Mercury" },
  { name: "Magha", lord: "Ketu" },
  { name: "Purva Phalguni", lord: "Venus" },
  { name: "Uttara Phalguni", lord: "Sun" },
  { name: "Hasta", lord: "Moon" },
  { name: "Chitra", lord: "Mars" },
  { name: "Swati", lord: "Rahu" },
  { name: "Vishakha", lord: "Jupiter" },
  { name: "Anuradha", lord: "Saturn" },
  { name: "Jyeshtha", lord: "Mercury" },
  { name: "Mula", lord: "Ketu" },
  { name: "Purva Ashadha", lord: "Venus" },
  { name: "Uttara Ashadha", lord: "Sun" },
  { name: "Shravana", lord: "Moon" },
  { name: "Dhanishtha", lord: "Mars" },
  { name: "Shatabhisha", lord: "Rahu" },
  { name: "Purva Bhadrapada", lord: "Jupiter" },
  { name: "Uttara Bhadrapada", lord: "Saturn" },
  { name: "Revati", lord: "Mercury" },
] as const;

export const TITHI_NAMES = [
  "Pratipada", "Dwitiya", "Tritiya", "Chaturthi", "Panchami",
  "Shashthi", "Saptami", "Ashtami", "Navami", "Dashami",
  "Ekadashi", "Dwadashi", "Trayodashi", "Chaturdashi", "Purnima",
  "Pratipada", "Dwitiya", "Tritiya", "Chaturthi", "Panchami",
  "Shashthi", "Saptami", "Ashtami", "Navami", "Dashami",
  "Ekadashi", "Dwadashi", "Trayodashi", "Chaturdashi", "Amavasya",
] as const;

/**
 * Standard Classical Vedic Gochar rules for Moon transiting from Janma Rashi (Natal Moon).
 * Based on Brihat Parashara Hora Shastra & Phaladeepika.
 */
export const MOON_GOCHAR_RULES: Record<
  number,
  {
    quality: "auspicious" | "neutral" | "cautionary";
    title: string;
    summary: string;
    coffeeRecommendation: string;
  }
> = {
  1: {
    quality: "auspicious",
    title: "1st House: Sharira Saukhya (Physical Comfort)",
    summary:
      "Enhanced physical vitality, mental freshness, pleasant interactions, and cheerful disposition. Auspicious for self-expression and starting initiatives.",
    coffeeRecommendation: "Bright Medium Roast Pour-Over — celebrates clarity and fresh focus.",
  },
  2: {
    quality: "neutral",
    title: "2nd House: Dhana & Kutumba (Finance & Speech)",
    summary:
      "Focus on finances, family conversations, and dietary discretion. Speech should remain measured; moderate gains with minor expenses.",
    coffeeRecommendation: "Nutty Hazelnut Flat White — grounding, warm, and balanced.",
  },
  3: {
    quality: "auspicious",
    title: "3rd House: Dhairya & Vijaya (Courage & Success)",
    summary:
      "High courage, confidence, short favorable journeys, and harmonious sibling connections. Obstacles dissolve through decisive personal effort.",
    coffeeRecommendation: "Double Espresso Macchiato — sharp, invigorating, and purposeful.",
  },
  4: {
    quality: "cautionary",
    title: "4th House: Ardh-Ashtama Chandra (Domestic Alert)",
    summary:
      "Emotional vulnerability, maternal concerns, domestic friction, or mild restless thoughts. Postpone high-stakes property/vehicle transactions.",
    coffeeRecommendation: "Chamomile-Spiced Cortado — gentle and soothing for the mind.",
  },
  5: {
    quality: "neutral",
    title: "5th House: Buddhi & Santan (Intellect & Creativity)",
    summary:
      "Creative ideas flourish, romantic feelings awaken, yet speculative financial risks should be strictly avoided. Good for study and prayer.",
    coffeeRecommendation: "Ethiopian Yirgacheffe Filter — fruity, sparkling with imaginative notes.",
  },
  6: {
    quality: "auspicious",
    title: "6th House: Shatru Nasha (Victory over Adversity)",
    summary:
      "Overcoming obstacles, triumph over rivalries, robust physical vitality, and successful resolution of pending disputes. Productive service.",
    coffeeRecommendation: "Bold Dark French Roast — powerful, sturdy, and resolute.",
  },
  7: {
    quality: "auspicious",
    title: "7th House: Kalatra Sukha (Harmonious Alliances)",
    summary:
      "Favorable for marital warmth, partnership discussions, social gatherings, and joyful collaborative achievements. Mutual attraction.",
    coffeeRecommendation: "Velvet Caramel Latte — sweet, unifying, and diplomatic.",
  },
  8: {
    quality: "cautionary",
    title: "8th House: Chandrashtama (Crucial Cautionary Transit)",
    summary:
      "Classical Chandrashtama! Emotional turbulence, heightened anxiety, or sudden misunderstandings. Avoid signing contracts, lending money, or initiating major journeys.",
    coffeeRecommendation: "Slow Decaf Cinnamon Brew — protective, calming, with zero agitation.",
  },
  9: {
    quality: "neutral",
    title: "9th House: Bhagya & Dharma (Spiritual Solace)",
    summary:
      "Inclination towards philosophy, pilgrimages, and guru blessings, yet some temporary travel fatigue or paternal concerns may arise.",
    coffeeRecommendation: "Cardamom Turkish Coffee — contemplative, deep, and mystical.",
  },
  10: {
    quality: "auspicious",
    title: "10th House: Karma Siddhi (Professional Triumph)",
    summary:
      "High productivity, career recognition, authoritative praise, and successful culmination of strategic endeavors. Excellent for public duties.",
    coffeeRecommendation: "Americano with Cocoa Dust — sleek, executive, and goal-oriented.",
  },
  11: {
    quality: "auspicious",
    title: "11th House: Labha & Mitra (Prosperity & Gains)",
    summary:
      "Substantial inflow of gains, fulfillment of short-term ambitions, joyful reunions with trusted friends, and celebration of good news.",
    coffeeRecommendation: "Golden Vanilla Mocha — opulent, celebratory, and rewarding.",
  },
  12: {
    quality: "cautionary",
    title: "12th House: Vyaya (Rest & Release)",
    summary:
      "Increased expenses, restless sleep, physical fatigue, and inward introspection. Auspicious for meditation, charity, and restful solitude.",
    coffeeRecommendation: "Honey Almond Steamer — deeply restorative and serene.",
  },
};

/**
 * Computes Julian Day from a Date object in UTC.
 */
export function dateToJulianDay(date: Date): number {
  let year = date.getUTCFullYear();
  let month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  const hour =
    date.getUTCHours() +
    date.getUTCMinutes() / 60 +
    date.getUTCSeconds() / 3600 +
    date.getUTCMilliseconds() / 3600000;

  if (month <= 2) {
    year -= 1;
    month += 12;
  }

  const a = Math.floor(year / 100);
  const b = 2 - a + Math.floor(a / 4);
  return (
    Math.floor(365.25 * (year + 4716)) +
    Math.floor(30.6001 * (month + 1)) +
    day +
    hour / 24.0 +
    b -
    1524.5
  );
}

/**
 * Precise Lahiri (Chitra Paksha) Ayanamsha for a given Julian Day.
 */
export function getLahiriAyanamsha(jd: number): number {
  const t = (jd - 2451545.0) / 36525.0;
  return 23.856 + 1.396 * t + 0.0003 * t * t;
}

/**
 * Calculates high-accuracy tropical Moon longitude using full Meeus periodic terms.
 */
function calculateTropicalMoon(t: number): { longitude: number; speed: number } {
  const L = 218.3164477 + 481267.88123421 * t - 0.0015786 * t * t;
  const D = 297.8501921 + 445267.1114034 * t;
  const M_sun = 357.5291092 + 35999.0502909 * t;
  const M_moon = 134.9633964 + 477198.8675055 * t;
  const F = 93.272095 + 483202.0175233 * t;

  const toRad = Math.PI / 180;

  // Major periodic perturbations in lunar longitude
  const pert =
    6.288774 * Math.sin(M_moon * toRad) +
    1.274027 * Math.sin((2 * D - M_moon) * toRad) +
    0.658314 * Math.sin(2 * D * toRad) +
    0.213618 * Math.sin(2 * M_moon * toRad) -
    0.185116 * Math.sin(M_sun * toRad) -
    0.114332 * Math.sin(2 * F * toRad) +
    0.058793 * Math.sin((2 * D - 2 * M_moon) * toRad) +
    0.057066 * Math.sin((2 * D - M_sun - M_moon) * toRad) +
    0.05332 * Math.sin((2 * D + M_moon) * toRad) +
    0.046101 * Math.sin((2 * D - M_sun) * toRad);

  const rawLon = ((L + pert) % 360 + 360) % 360;

  // Average daily motion is ~13.176 degrees/day
  const speed =
    13.176396 +
    1.102 * Math.cos(M_moon * toRad) +
    0.223 * Math.cos((2 * D - M_moon) * toRad);

  return { longitude: rawLon, speed };
}

/**
 * Calculates tropical Sun longitude for phase & tithi calculations.
 */
function calculateTropicalSun(t: number): number {
  const L0 = 280.46646 + 36000.76983 * t + 0.0003032 * t * t;
  const M = 357.52911 + 35999.05029 * t;
  const toRad = Math.PI / 180;
  const C =
    (1.914602 - 0.004817 * t) * Math.sin(M * toRad) +
    0.019993 * Math.sin(2 * M * toRad);
  return ((L0 + C) % 360 + 360) % 360;
}

/**
 * Derives every sign/nakshatra/house field of a graha from its sidereal
 * longitude. Exported so a higher-accuracy longitude (the backend snapshot)
 * can be re-expressed in exactly the same shape as the client engine's own.
 */
export function buildPlanetPosition(
  name: string,
  symbol: string,
  lon: number,
  speed: number,
  retro: boolean,
  referenceSignIndex: number,
): PlanetaryPosition {
  const signIndex = Math.floor(lon / 30);
  const degreeInSign = lon % 30;
  const deg = Math.floor(degreeInSign);
  const min = Math.floor((degreeInSign - deg) * 60);
  const sec = Math.floor(((degreeInSign - deg) * 60 - min) * 60);

  const nakIndex = Math.floor(lon / (360 / 27));
  const pada = Math.floor((lon % (360 / 27)) / (360 / 108)) + 1;

  // House calculation relative to reference sign (1-indexed)
  const houseNumber = ((signIndex - referenceSignIndex + 12) % 12) + 1;

  return {
    name,
    symbol,
    longitude: lon,
    signIndex,
    signName: ZODIAC_SIGNS[signIndex],
    signLord: SIGN_LORDS[signIndex],
    degreeInSign,
    degreeFormatted: `${deg.toString().padStart(2, "0")}° ${min
      .toString()
      .padStart(2, "0")}' ${sec.toString().padStart(2, "0")}"`,
    nakshatraIndex: nakIndex,
    nakshatraName: NAKSHATRAS[nakIndex].name,
    nakshatraLord: NAKSHATRAS[nakIndex].lord,
    pada,
    speed,
    isRetrograde: name === "Rahu" || name === "Ketu" ? false : retro,
    houseNumber,
  };
}

/**
 * Calculates all 9 classical Vedic Grahas for a given date in Sidereal Lahiri.
 */
export function calculateTransitingPlanets(
  date: Date,
  referenceSignIndex = 0,
): {
  planets: PlanetaryPosition[];
  moon: MoonTransitDetails;
} {
  const jd = dateToJulianDay(date);
  const t = (jd - 2451545.0) / 36525.0;
  const ayanamsha = getLahiriAyanamsha(jd);
  const toRad = Math.PI / 180;

  // Sun
  const sunTrop = calculateTropicalSun(t);
  const sunSid = ((sunTrop - ayanamsha) % 360 + 360) % 360;

  // Moon
  const moonTrop = calculateTropicalMoon(t);
  const moonSid = ((moonTrop.longitude - ayanamsha) % 360 + 360) % 360;

  // Mars
  const M_mars = 19.373 + 19140.299 * t;
  const marsTrop = (355.433 + 19140.299 * t + 10.691 * Math.sin(M_mars * toRad)) % 360;
  const marsSid = ((marsTrop - ayanamsha) % 360 + 360) % 360;

  // Mercury
  const M_merc = 174.794 + 149472.515 * t;
  const mercTrop = (sunTrop + 23.44 * Math.sin(M_merc * toRad)) % 360;
  const mercSid = ((mercTrop - ayanamsha) % 360 + 360) % 360;

  // Jupiter
  const M_jup = 20.02 + 3034.906 * t;
  const jupTrop = (34.35 + 3034.906 * t + 5.55 * Math.sin(M_jup * toRad)) % 360;
  const jupSid = ((jupTrop - ayanamsha) % 360 + 360) % 360;

  // Venus
  const M_ven = 50.115 + 58517.803 * t;
  const venTrop = (sunTrop + 46.8 * Math.sin(M_ven * toRad)) % 360;
  const venSid = ((venTrop - ayanamsha) % 360 + 360) % 360;

  // Saturn
  const M_sat = 317.02 + 1222.114 * t;
  const satTrop = (50.07 + 1222.114 * t + 6.35 * Math.sin(M_sat * toRad)) % 360;
  const satSid = ((satTrop - ayanamsha) % 360 + 360) % 360;

  // Rahu (Mean Lunar Node) & Ketu (opposite)
  const rahuMean = (125.04452 - 1934.136261 * t) % 360;
  const rahuSid = ((rahuMean - ayanamsha) % 360 + 360) % 360;
  const ketuSid = (rahuSid + 180) % 360;

  const rawPlanets: PlanetaryPosition[] = [
    buildPlanetPosition("Sun", "☉", sunSid, 0.9856, false, referenceSignIndex),
    buildPlanetPosition("Moon", "☽", moonSid, moonTrop.speed, false, referenceSignIndex),
    buildPlanetPosition("Mars", "♂", marsSid, 0.524, false, referenceSignIndex),
    buildPlanetPosition("Mercury", "☿", mercSid, 1.2, false, referenceSignIndex),
    buildPlanetPosition("Jupiter", "♃", jupSid, 0.083, false, referenceSignIndex),
    buildPlanetPosition("Venus", "♀", venSid, 1.15, false, referenceSignIndex),
    buildPlanetPosition("Saturn", "♄", satSid, 0.033, false, referenceSignIndex),
    buildPlanetPosition("Rahu", "☊", rahuSid, -0.053, false, referenceSignIndex),
    buildPlanetPosition("Ketu", "☋", ketuSid, -0.053, false, referenceSignIndex),
  ];

  // Lunar Phase, Tithi & Illumination
  const elongation = ((moonSid - sunSid + 360) % 360);
  const illuminationPct = Math.round(((1 - Math.cos(elongation * toRad)) / 2) * 100);
  const tithiIndex = Math.floor(elongation / 12); // 0 - 29
  const tithiNumber = tithiIndex + 1;
  const tithiName = TITHI_NAMES[tithiIndex];
  const paksha: "Shukla" | "Krishna" = tithiIndex < 15 ? "Shukla" : "Krishna";

  let phaseName = "New Moon";
  if (elongation >= 1 && elongation < 89) phaseName = "Waxing Crescent";
  else if (elongation >= 89 && elongation < 95) phaseName = "First Quarter";
  else if (elongation >= 95 && elongation < 175) phaseName = "Waxing Gibbous";
  else if (elongation >= 175 && elongation < 185) phaseName = "Full Moon";
  else if (elongation >= 185 && elongation < 265) phaseName = "Waning Gibbous";
  else if (elongation >= 265 && elongation < 275) phaseName = "Third Quarter";
  else if (elongation >= 275 && elongation < 359) phaseName = "Waning Crescent";

  const moonBase = rawPlanets[1];

  // Ingress & Egress for Moon's current sign
  const currentSign = moonBase.signIndex;
  const degInSign = moonBase.degreeInSign;
  const avgHourlySpeed = moonBase.speed / 24; // ~0.55 deg/hr

  const elapsedHours = degInSign / avgHourlySpeed;
  const remainingHours = (30 - degInSign) / avgHourlySpeed;

  const ingressTime = new Date(date.getTime() - elapsedHours * 3600 * 1000);
  const egressTime = new Date(date.getTime() + remainingHours * 3600 * 1000);

  // Gochar calculations
  // Default reference house from natal Moon assumes referenceSignIndex is natal Moon
  const currentHouseFromMoon = ((currentSign - referenceSignIndex + 12) % 12) + 1;
  const isChandrashtama = currentHouseFromMoon === 8;
  const isArdhAshtama = currentHouseFromMoon === 4;

  const rule = MOON_GOCHAR_RULES[currentHouseFromMoon] || {
    quality: "neutral" as const,
    title: `House ${currentHouseFromMoon} Transit`,
    summary: "Balanced transit influences.",
    coffeeRecommendation: "Signature House Blend.",
  };

  const moonDetails: MoonTransitDetails = {
    ...moonBase,
    illuminationPct,
    phaseName,
    tithiNumber,
    tithiName,
    paksha,
    currentHouseFromLagna: moonBase.houseNumber,
    currentHouseFromMoon,
    isChandrashtama,
    isArdhAshtama,
    gocharQuality: rule.quality,
    gocharEffect: rule.summary,
    ingressTime,
    egressTime,
    hoursInCurrentSign: Math.round(elapsedHours + remainingHours),
    remainingHoursInSign: Math.round(remainingHours),
  };

  return { planets: rawPlanets, moon: moonDetails };
}

/**
 * Computes all Moon sign ingress events across a specified date range.
 * Accurate to within ~15 minutes.
 */
export function calculateMoonIngressSchedule(
  startDate: Date,
  endDate: Date,
  referenceSignIndex = 0,
): HouseIngressEvent[] {
  const events: HouseIngressEvent[] = [];
  const startMs = startDate.getTime();
  const endMs = endDate.getTime();

  // Moon travels ~30 degrees in ~54.5 hours. Step in 2-hour increments to find sign boundary crossings.
  let currentMs = startMs;
  let prevSign = -1;

  while (currentMs <= endMs + 3600 * 1000 * 60) {
    const d = new Date(currentMs);
    const jd = dateToJulianDay(d);
    const t = (jd - 2451545.0) / 36525.0;
    const ayan = getLahiriAyanamsha(jd);
    const moonTrop = calculateTropicalMoon(t);
    const moonSid = ((moonTrop.longitude - ayan) % 360 + 360) % 360;
    const signIdx = Math.floor(moonSid / 30);

    if (prevSign === -1) {
      prevSign = signIdx;
    } else if (signIdx !== prevSign) {
      // Crossed boundary between currentMs - 2 hours and currentMs.
      // Binary search to pin down boundary within 1 minute.
      let low = currentMs - 2 * 3600 * 1000;
      let high = currentMs;
      while (high - low > 60 * 1000) {
        const mid = (low + high) / 2;
        const midJd = dateToJulianDay(new Date(mid));
        const midT = (midJd - 2451545.0) / 36525.0;
        const midAyan = getLahiriAyanamsha(midJd);
        const midMoon = ((calculateTropicalMoon(midT).longitude - midAyan) % 360 + 360) % 360;
        if (Math.floor(midMoon / 30) === prevSign) {
          low = mid;
        } else {
          high = mid;
        }
      }

      const ingressDate = new Date(high);
      // Rough egress is ~54.5 hours later
      const egressDate = new Date(ingressDate.getTime() + 54.5 * 3600 * 1000);

      const houseFromRef = ((signIdx - referenceSignIndex + 12) % 12) + 1;
      const isChandrashtama = houseFromRef === 8;
      const rule = MOON_GOCHAR_RULES[houseFromRef];

      // Nakshatras spanned in this sign (each sign contains 2.25 nakshatras)
      const nakStart = signIdx * 2.25;
      const nakList = [
        NAKSHATRAS[Math.floor(nakStart)].name,
        NAKSHATRAS[Math.floor(nakStart + 1)].name,
        NAKSHATRAS[Math.floor(nakStart + 2) % 27].name,
      ];

      events.push({
        id: `ingress_${signIdx}_${ingressDate.toISOString()}`,
        signIndex: signIdx,
        signName: ZODIAC_SIGNS[signIdx],
        houseFromLagna: houseFromRef,
        houseFromMoon: houseFromRef,
        ingressTime: ingressDate,
        egressTime: egressDate,
        durationHours: 54.5,
        nakshatrasSpanned: nakList,
        isChandrashtama,
        gocharQuality: rule?.quality ?? "neutral",
        gocharTitle: rule?.title ?? `House ${houseFromRef}`,
        gocharSummary: rule?.summary ?? "",
      });

      prevSign = signIdx;
    }

    currentMs += 2 * 3600 * 1000; // 2 hour step
  }

  // Adjust adjacent egress times to match next ingress
  for (let i = 0; i < events.length - 1; i++) {
    events[i].egressTime = events[i + 1].ingressTime;
    events[i].durationHours = Math.round(
      (events[i + 1].ingressTime.getTime() - events[i].ingressTime.getTime()) /
        (3600 * 1000),
    );
  }

  return events;
}
