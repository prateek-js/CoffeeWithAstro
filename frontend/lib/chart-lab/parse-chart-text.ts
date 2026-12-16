import {
  ASCENDANT_WORDS,
  CHART_PLANET_ORDER,
  FILL_REST_PHRASE,
  NAKSHATRA_ALIASES,
  ORDINAL_WORDS,
  PLANET_ALIASES,
  SIGN_ALIASES,
  ordinalSuffixNumber,
  type PlanetName,
} from "./vocabulary";

export type { PlanetName } from "./vocabulary";

export const MAX_CHART_TEXT_LENGTH = 500;
const ASC_MESSAGE = "Tell me the ascendant (for example 'Aries ascendant')";
const NAKSHATRA_SPAN = 360 / 27;

export interface ParseIssue {
  text: string;
  message: string;
}

export interface Placement {
  planet: PlanetName;
  signIndex: number | null;
  house: number | null;
  degree: number | null;
  nakshatraIndex: number | null;
  pada: number | null;
  retrograde: boolean;
  source: string;
  /** Approximate absolute longitude used only when sign + straddling nakshatra specify its segment. */
  approxLongitude?: number | null;
}

export interface ParseResult {
  ascendantSignIndex: number | null;
  placements: Placement[];
  conflicts: ParseIssue[];
  unrecognised: ParseIssue[];
  missing: ParseIssue[];
  unplaced: PlanetName[];
  fillRest: boolean;
  filled?: PlanetName[];
}

interface Segment {
  text: string;
  source: string;
}

interface ParsedSegment {
  placements: Placement[];
  ascendantSignIndex?: number;
  unrecognised: ParseIssue[];
  missing: ParseIssue[];
  conflicts?: ParseIssue[];
  fillRest: boolean;
  modifierOnly: boolean;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function wholeWordPattern(value: string): string {
  return `(?<![\\p{L}\\p{N}_])${escapeRegExp(value.toLowerCase())}(?![\\p{L}\\p{N}_])`;
}

function findNamedValue<T extends string | number>(
  text: string,
  aliases: Readonly<Record<string, T>>,
): { key: string; value: T } | null {
  const match = Object.keys(aliases)
    .sort((a, b) => b.length - a.length)
    .find((key) => new RegExp(wholeWordPattern(key), "iu").test(text));
  return match ? { key: match, value: aliases[match] } : null;
}

function emptyResult(): ParseResult {
  return {
    ascendantSignIndex: null,
    placements: [],
    conflicts: [],
    unrecognised: [],
    missing: [],
    unplaced: [...CHART_PLANET_ORDER],
    fillRest: false,
  };
}

function splitSegments(text: string): Segment[] {
  const punctuation = /(?:\r?\n|[,;]|\.(?!\d))+/;

  return text.split(punctuation).flatMap((raw): Segment[] => {
    const source = raw.trim();
    if (!source) return [];

    const shared = source.match(/^(.+?)\s+(?:and|with)\s+([\p{L}]+)\s+((?:in|at)\s+.+)$/iu);
    if (shared) {
      const leading = shared[1].split(/\s+(?:and|with)\s+/iu);
      const names = [...leading, shared[2]].map((word) => word.trim().toLowerCase());
      if (names.every((name) => PLANET_ALIASES[name])) {
        return names.map((name) => ({
          text: `${name} ${shared[3]}`,
          source,
        }));
      }
    }

    return source.split(/\s+(?:and|with)\s+/iu).flatMap((part) => {
      const text = part.trim();
      return text ? [{ text, source: text }] : [];
    });
  });
}

function parseHouse(text: string): number | null {
  const ordinalSource = "(?:1st|2nd|3rd|4th|5th|6th|7th|8th|9th|10th|11th|12th|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth)";
  const afterHouse = text.match(new RegExp(`\\bhouse\\s+(\\d{1,2}|${ordinalSource})\\b`, "i"))?.[1];
  const beforeHouse = text.match(new RegExp(`\\b(${ordinalSource})(?:\\s+house)?\\b`, "i"))?.[1];
  const word = (afterHouse ?? beforeHouse)?.toLowerCase();
  if (!word) return null;
  if (/^\d+$/.test(word)) {
    const value = Number(word);
    return value >= 1 && value <= 12 ? value : null;
  }
  return ORDINAL_WORDS[word] ?? ordinalSuffixNumber(word);
}

function parseDegree(text: string, house: number | null, pada: number | null): number | null {
  const pattern = /(?<![\p{L}\p{N}_.-])(-?\d{1,2}(?:\.\d+)?)(?!\.)(?:°|\s*(?:deg(?:rees)?))(?![\p{L}_])/giu;
  const match = pattern.exec(text);
  if (!match) return null;
  const value = Number(match[1]);
  if (!(value >= 0 && value < 30)) return null;

  // Do not interpret a syntactically valid house or pada number as a degree.
  const prefix = text.slice(0, match.index).toLowerCase();
  if (house !== null && /\bhouse\s*$/.test(prefix)) return null;
  if (pada !== null && /\bpada\s*$/.test(prefix)) return null;
  return value;
}

function nakshatraSign(index: number, pada: number | null): number | null | "ambiguous" {
  const start = index * NAKSHATRA_SPAN;
  if (pada !== null) {
    return Math.floor((start + ((pada - 1) * NAKSHATRA_SPAN) / 4) / 30);
  }
  const firstSign = Math.floor(start / 30);
  const lastSign = Math.floor((start + NAKSHATRA_SPAN - 1e-9) / 30);
  return firstSign === lastSign ? firstSign : "ambiguous";
}

function parseSegment({ text, source }: Segment): ParsedSegment {
  const lower = text.toLowerCase();
  if (lower === FILL_REST_PHRASE) {
    return { placements: [], unrecognised: [], missing: [], fillRest: true, modifierOnly: true };
  }

  const ascendantWord = ASCENDANT_WORDS.find((word) =>
    new RegExp(wholeWordPattern(word), "iu").test(lower),
  );
  const sign = findNamedValue(lower, SIGN_ALIASES);
  const planet = findNamedValue(lower, PLANET_ALIASES);
  if (ascendantWord && sign && !planet) {
    return {
      placements: [],
      ascendantSignIndex: sign.value,
      unrecognised: [],
      missing: [],
      fillRest: false,
      modifierOnly: false,
    };
  }

  if (!planet) {
    return {
      placements: [],
      unrecognised: lower === "retrograde" || lower === "retro" || lower === "℞"
        ? []
        : [{ text: source, message: `Could not understand "${source}"` }],
      missing: [],
      fillRest: false,
      modifierOnly: lower === "retrograde" || lower === "retro" || lower === "℞",
    };
  }

  const house = parseHouse(lower);
  const nakshatra = findNamedValue(lower, NAKSHATRA_ALIASES);
  const padaText = lower.match(/\bpada\s*([1-4])\b/)?.[1];
  const pada = padaText ? Number(padaText) : null;
  const degree = parseDegree(lower, house, pada);
  const retrograde = /(?:\bretrograde\b|\bretro\b|℞)/iu.test(lower);
  const conflicts: ParseIssue[] = [];

  for (const match of lower.matchAll(/\bhouse\s+(-?\d+)\b/g)) {
    const value = Number(match[1]);
    if (value < 1 || value > 12) {
      conflicts.push({ text: match[0], message: `House must be between 1 and 12: "${match[0]}"` });
    }
  }
  for (const match of lower.matchAll(/\b(\d+)(?:st|nd|rd|th)\b/g)) {
    const value = Number(match[1]);
    if (value < 1 || value > 12) {
      conflicts.push({ text: match[0], message: `House must be between 1 and 12: "${match[0]}"` });
    }
  }
  if (degree === null) {
    const invalidDegree = lower.match(/(?<![\p{L}\p{N}_])-?\d+(?:\.\d+)*(?:°|\s*(?:deg(?:rees)?))(?![\p{L}_])/iu);
    if (invalidDegree) {
      conflicts.push({ text: invalidDegree[0], message: `Degree must be between 0 and less than 30: "${invalidDegree[0].trim()}"` });
    }
  }

  let signIndex = sign?.value ?? null;
  let approxLongitude: number | null = null;
  const missing: ParseIssue[] = [];
  if (nakshatra) {
    const start = nakshatra.value * NAKSHATRA_SPAN;
    const end = start + NAKSHATRA_SPAN;
    if (signIndex !== null) {
      const segmentStart = Math.max(start, signIndex * 30);
      const segmentEnd = Math.min(end, signIndex * 30 + 30);
      if (segmentStart >= segmentEnd) {
        conflicts.push({
          text: source,
          message: `Conflicting ${planet.value} modifiers: ${sign?.key} is outside nakshatra ${nakshatra.key} in "${source}"`,
        });
      } else if (pada === null && Math.floor(start / 30) !== Math.floor((end - 1e-9) / 30)) {
        approxLongitude = (segmentStart + segmentEnd) / 2;
      }
    }

    const inferred = nakshatraSign(nakshatra.value, pada);
    if (inferred === "ambiguous" && signIndex === null) {
      missing.push({
        text: source,
        message: `Nakshatra ${nakshatra.key} spans more than one sign; add pada or sign`,
      });
    } else if (typeof inferred === "number") {
      if (signIndex !== null && inferred !== signIndex) {
        conflicts.push({
          text: source,
          message: `Conflicting ${planet.value} sign/nakshatra/pada modifiers in "${source}"`,
        });
      } else if (signIndex === null) {
        signIndex = inferred;
      }
    }

    if (degree !== null && signIndex !== null) {
      const longitude = signIndex * 30 + degree;
      const derivedNakshatra = Math.min(26, Math.floor(longitude / NAKSHATRA_SPAN));
      const derivedPada = Math.floor((longitude % NAKSHATRA_SPAN) / (NAKSHATRA_SPAN / 4)) + 1;
      if (derivedNakshatra !== nakshatra.value || (pada !== null && derivedPada !== pada)) {
        conflicts.push({
          text: source,
          message: `Conflicting ${planet.value} degree and ${nakshatra.key}${pada ? ` pada ${pada}` : ""} in "${source}"`,
        });
      }
    }
  }

  let remainder = lower;
  const remove = (value: string) => {
    remainder = remainder.replace(new RegExp(wholeWordPattern(value), "iu"), " ");
  };
  remove(planet.key);
  if (sign) remove(sign.key);
  if (nakshatra) remove(nakshatra.key);
  for (const word of ["in", "at", "of", "the", "is", "and", "with"]) remove(word);
  remainder = remainder
    .replace(/\bhouse\b/gi, " ")
    .replace(/\bpada\s*[1-4]\b/gi, " ")
    .replace(/\b(?:1st|2nd|3rd|4th|5th|6th|7th|8th|9th|10th|11th|12th)\b/gi, " ")
    .replace(new RegExp(`\\b${Object.keys(ORDINAL_WORDS).join("|")}\\b`, "gi"), " ")
    .replace(/(?<![\p{L}\p{N}_])\d{1,2}(?:\.\d+)?(?:°|\s*(?:deg(?:rees)?))?(?![\p{L}_])/giu, " ")
    .replace(/(?:\bretrograde\b|\bretro\b|℞)/giu, " ")
    .replace(/\s+/g, " ")
    .trim();

  return {
    placements: [{
      planet: planet.value,
      signIndex,
      house,
      degree,
      nakshatraIndex: nakshatra?.value ?? null,
      pada,
      retrograde,
      source,
      approxLongitude,
    }],
    unrecognised: remainder
      ? [{ text: remainder, message: `Could not understand "${remainder}"` }]
      : [],
    missing,
    conflicts,
    fillRest: false,
    modifierOnly: false,
  };
}

function locationConflict(a: Placement, b: Placement): boolean {
  return (["signIndex", "house", "nakshatraIndex", "pada"] as const).some(
    (key) => a[key] !== null && b[key] !== null && a[key] !== b[key],
  );
}

function mirrorName(planet: PlanetName): "Rahu" | "Ketu" | null {
  if (planet === "Rahu") return "Ketu";
  if (planet === "Ketu") return "Rahu";
  return null;
}

export function parseChartText(text: string): ParseResult {
  const result = emptyResult();
  if (!text.trim()) return result;
  if (text.length > MAX_CHART_TEXT_LENGTH) {
    result.unrecognised.push({
      text: text.slice(0, MAX_CHART_TEXT_LENGTH),
      message: `Chart text is too long (maximum ${MAX_CHART_TEXT_LENGTH} characters)`,
    });
    return result;
  }

  const byPlanet = new Map<PlanetName, Placement>();
  let ascendantSource = "";
  let previousPlacement: Placement | null = null;

  for (const segment of splitSegments(text)) {
    const parsed = parseSegment(segment);
    result.fillRest ||= parsed.fillRest;
    result.unrecognised.push(...parsed.unrecognised);
    result.missing.push(...parsed.missing);
    result.conflicts.push(...(parsed.conflicts ?? []));

    if (parsed.modifierOnly && /(?:retrograde|\bretro\b|℞)/iu.test(segment.text) && previousPlacement) {
      previousPlacement.retrograde = true;
      continue;
    }

    if (parsed.ascendantSignIndex !== undefined) {
      if (
        result.ascendantSignIndex !== null &&
        result.ascendantSignIndex !== parsed.ascendantSignIndex
      ) {
        result.conflicts.push({
          text: segment.source,
          message: `Conflicting ascendants: "${ascendantSource}" and "${segment.source}"`,
        });
      } else if (result.ascendantSignIndex === null) {
        result.ascendantSignIndex = parsed.ascendantSignIndex;
        ascendantSource = segment.source;
      }
    }

    for (const placement of parsed.placements) {
      const existing = byPlanet.get(placement.planet);
      if (!existing) {
        byPlanet.set(placement.planet, placement);
        previousPlacement = placement;
        continue;
      }
      if (locationConflict(existing, placement)) {
        result.conflicts.push({
          text: placement.source,
          message: `Conflicting ${placement.planet} placements: "${existing.source}" and "${placement.source}"`,
        });
      } else {
        existing.signIndex ??= placement.signIndex;
        existing.house ??= placement.house;
        existing.degree ??= placement.degree;
        existing.nakshatraIndex ??= placement.nakshatraIndex;
        existing.pada ??= placement.pada;
        existing.retrograde ||= placement.retrograde;
      }
      previousPlacement = existing;
    }
  }

  for (const name of ["Rahu", "Ketu"] as const) {
    const placement = byPlanet.get(name);
    const other = mirrorName(name)!;
    if (!placement || byPlanet.has(other)) continue;
    byPlanet.set(other, {
      planet: other,
      signIndex: placement.signIndex === null ? null : (placement.signIndex + 6) % 12,
      house: placement.house === null ? null : ((placement.house - 1 + 6) % 12) + 1,
      degree: placement.degree,
      nakshatraIndex: null,
      pada: null,
      retrograde: false,
      source: placement.source,
    });
  }

  const placements = [...byPlanet.values()];
  let needsAscendant = false;
  for (const placement of placements) {
    if (placement.house === null) continue;
    if (result.ascendantSignIndex === null) {
      if (placement.signIndex === null) needsAscendant = true;
      continue;
    }
    const fromHouse = (result.ascendantSignIndex + placement.house - 1) % 12;
    if (placement.signIndex !== null && placement.signIndex !== fromHouse) {
      result.conflicts.push({
        text: placement.source,
        message: `${placement.planet} in ${placement.house} conflicts with its stated sign in "${placement.source}"`,
      });
    } else {
      placement.signIndex = fromHouse;
    }
  }
  if (needsAscendant) result.missing.push({ text, message: ASC_MESSAGE });

  const rahu = byPlanet.get("Rahu");
  const ketu = byPlanet.get("Ketu");
  if (rahu && ketu) {
    const signsConflict = rahu.signIndex !== null && ketu.signIndex !== null &&
      (ketu.signIndex - rahu.signIndex + 12) % 12 !== 6;
    const housesConflict = rahu.house !== null && ketu.house !== null &&
      (ketu.house - rahu.house + 12) % 12 !== 6;
    if (signsConflict || housesConflict) {
      result.conflicts.push({
        text: `${rahu.source}; ${ketu.source}`,
        message: `Rahu and Ketu must be opposite: "${rahu.source}" and "${ketu.source}"`,
      });
    }
  }

  result.placements = placements;
  result.unplaced = CHART_PLANET_ORDER.filter((planet) => !byPlanet.has(planet));
  if (result.ascendantSignIndex === null) {
    for (const placement of placements) {
      if (placement.house !== null) placement.signIndex = null;
    }
  }
  return result;
}
