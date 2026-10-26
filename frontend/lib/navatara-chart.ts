import { selectCurrentDasha } from "@/lib/dossier";
import {
  GRAHAS,
  evaluateNavataraRisks,
  buildNavataraMatrix,
  computeTara,
  describeEnergyRating,
  nakshatraById,
  nakshatraIdFromIndex,
  type ActiveDasha,
  type AlertReport,
  type EnergyRating,
  type MatrixRow,
  type TaraPosition,
  type TransitPlacement,
} from "@/lib/navatara";
import type { DashaNode, RawChartData, RawChartPlanet } from "@/types/chart";

type NatalChartInput = Pick<RawChartData, "planets" | "dashas">;
type TransitChartInput = Pick<RawChartData, "transit_planets">;

export interface DashaNakshatraTiming {
  mahadashaLord: string;
  mahadashaStartDate: string;
  mahadashaEndDate: string;
  mahadashaStartYear: number;
  mahadashaEndYear: number;
  mahadashaYearRange: string;
  antardashaLord: string;
  antardashaStartDate: string;
  antardashaEndDate: string;
  antardashaDateRange: string;
  antardashaChangeDate: string;
  antardashaRemainingText: string;
  nextAntardashaLord?: string;
}

export interface NavataraChartInputs {
  /** 1-27, or null when the chart has no usable natal Moon. */
  natalMoonNakshatraId: number | null;
  activeDasha: ActiveDasha | null;
  transits: TransitPlacement[] | null;
}

export interface NavataraReportData {
  natalMoonNakshatraId: number;
  natalMoonNakshatraName: string;
  natalMoonNakshatraLord: string;
  activeDasha: ActiveDasha | null;
  dashaTiming: DashaNakshatraTiming | null;
  /** Null when no transit data was available. */
  transitMoon: TaraPosition | null;
  transitMoonTiming: TransitPlacement | null;
  allTransitTimings: TransitPlacement[];
  energyRating: EnergyRating | null;
  matrix: MatrixRow[];
  alerts: AlertReport;
  hasDasha: boolean;
  hasTransits: boolean;
}

const MEAN_DAILY_SPEEDS: Record<string, number> = {
  Moon: 13.176,
  Sun: 0.9856,
  Mercury: 1.2,
  Venus: 1.0,
  Mars: 0.524,
  Jupiter: 0.083,
  Saturn: 0.033,
  Rahu: 0.053,
  Ketu: 0.053,
};

function toNakshatraId(planet: RawChartPlanet): number | null {
  try {
    return nakshatraIdFromIndex(planet.nakshatra_index);
  } catch {
    return null;
  }
}

export function formatTimingDate(date: Date, showYear = true): string {
  if (isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(showYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
}

export function formatDurationRemaining(daysRemaining: number): string {
  if (daysRemaining <= 1.5) {
    const hours = Math.max(1, Math.round(daysRemaining * 24));
    return hours === 1 ? "leaves in ~1 hr" : `leaves in ${hours} hrs`;
  }
  if (daysRemaining < 45) {
    const days = Math.round(daysRemaining);
    return days === 1 ? "leaves in 1 day" : `leaves in ${days} days`;
  }
  const months = Math.round(daysRemaining / 30.44);
  if (months < 12) {
    return months <= 1 ? "leaves in ~1 mo" : `leaves in ${months} mos`;
  }
  const years = (daysRemaining / 365.25).toFixed(1);
  return `leaves in ${years} yrs`;
}

export function computeTransitPlacement(
  planet: RawChartPlanet,
  now: Date = new Date(),
): TransitPlacement | null {
  const nakId = toNakshatraId(planet);
  if (nakId === null) return null;

  const NAKSHATRA_ARC = 360 / 27; // 13.333333333333334
  const nakIndex = nakId - 1;
  const nakStartLong = nakIndex * NAKSHATRA_ARC;

  let long = planet.longitude;
  if (long === undefined || (long === 0 && nakIndex !== 0)) {
    long = nakStartLong + NAKSHATRA_ARC / 2;
  }

  let degInNak = ((long - nakStartLong) % 360 + 360) % 360;
  if (degInNak > NAKSHATRA_ARC) {
    degInNak = degInNak % NAKSHATRA_ARC;
  }

  const isRetrograde = Boolean(
    planet.retrograde || (planet.speed !== undefined && planet.speed < 0),
  );

  let dailySpeed = Math.abs(planet.speed ?? 0);
  if (dailySpeed < 0.0001) {
    dailySpeed = MEAN_DAILY_SPEEDS[planet.name] ?? 0.5;
  }

  let degRemaining: number;
  let degElapsed: number;
  if (isRetrograde) {
    degRemaining = Math.max(0.01, degInNak);
    degElapsed = Math.max(0, NAKSHATRA_ARC - degInNak);
  } else {
    degRemaining = Math.max(0.01, NAKSHATRA_ARC - degInNak);
    degElapsed = Math.max(0, degInNak);
  }

  const daysRemaining = degRemaining / dailySpeed;
  const daysElapsed = degElapsed / dailySpeed;

  const entryDate = new Date(now.getTime() - daysElapsed * 86400000);
  const exitDate = new Date(now.getTime() + daysRemaining * 86400000);

  const durationRemainingText = formatDurationRemaining(daysRemaining);
  const dateRange = `${formatTimingDate(entryDate)} – ${formatTimingDate(exitDate)}`;

  return {
    planet: planet.name,
    nakshatraId: nakId,
    degInNakshatra: Math.round(degInNak * 100) / 100,
    degRemaining: Math.round(degRemaining * 100) / 100,
    daysRemaining: Math.round(daysRemaining * 10) / 10,
    entryDate: formatTimingDate(entryDate),
    exitDate: formatTimingDate(exitDate),
    dateRange,
    durationRemainingText,
    isRetrograde,
    speed: planet.speed,
  };
}

/** "changes in 3 days" / "changes in 4 mos" / "changes in 1.2 yrs", or "ends on <date>" once past; "" for an invalid date. */
function formatChangesIn(end: Date, now: Date, endText: string): string {
  if (isNaN(end.getTime())) return "";
  const diffDays = Math.round((end.getTime() - now.getTime()) / 86400000);
  if (diffDays <= 0) return `ends on ${endText}`;
  if (diffDays <= 30) return `changes in ${diffDays} days`;
  if (diffDays <= 365) return `changes in ${Math.round(diffDays / 30.44)} mos`;
  return `changes in ${(diffDays / 365.25).toFixed(1)} yrs`;
}

export function selectCurrentDashaWithTiming(
  mahadashas: DashaNode[],
  now: Date,
): { activeDasha: ActiveDasha; dashaTiming: DashaNakshatraTiming } | null {
  if (!mahadashas || mahadashas.length === 0) return null;
  const nowDate = now.toISOString().slice(0, 10);

  let chosenMahaIndex = mahadashas.findIndex(
    (m) => m.start_date <= nowDate && nowDate < m.end_date,
  );
  if (chosenMahaIndex === -1) {
    if (nowDate < mahadashas[0].start_date) {
      chosenMahaIndex = 0;
    } else {
      chosenMahaIndex = mahadashas.length - 1;
    }
  }

  const chosenMaha = mahadashas[chosenMahaIndex];
  const antardashas = chosenMaha.antardashas ?? [];

  let chosenAntarIndex = -1;
  let chosenAntar = chosenMaha;
  let nextAntarLord: string | undefined;

  if (antardashas.length > 0) {
    chosenAntarIndex = antardashas.findIndex(
      (a) => a.start_date <= nowDate && nowDate < a.end_date,
    );
    if (chosenAntarIndex === -1) {
      if (nowDate < antardashas[0].start_date) {
        chosenAntarIndex = 0;
      } else {
        chosenAntarIndex = antardashas.length - 1;
      }
    }
    chosenAntar = antardashas[chosenAntarIndex];
    if (chosenAntarIndex < antardashas.length - 1) {
      nextAntarLord = antardashas[chosenAntarIndex + 1].lord;
    } else if (chosenMahaIndex < mahadashas.length - 1) {
      nextAntarLord = mahadashas[chosenMahaIndex + 1].lord;
    }
  }

  const mahaStartYear = new Date(chosenMaha.start_date).getUTCFullYear();
  const mahaEndYear = new Date(chosenMaha.end_date).getUTCFullYear();
  const mahaYearRange =
    !isNaN(mahaStartYear) && !isNaN(mahaEndYear)
      ? `${mahaStartYear}–${mahaEndYear}`
      : `${chosenMaha.start_date} – ${chosenMaha.end_date}`;

  const antarStartDate = new Date(chosenAntar.start_date);
  const antarEndDate = new Date(chosenAntar.end_date);
  const antarDateRange =
    !isNaN(antarStartDate.getTime()) && !isNaN(antarEndDate.getTime())
      ? `${formatTimingDate(antarStartDate)} – ${formatTimingDate(antarEndDate)}`
      : `${chosenAntar.start_date} – ${chosenAntar.end_date}`;

  const antarChangeDate = !isNaN(antarEndDate.getTime())
    ? formatTimingDate(antarEndDate)
    : chosenAntar.end_date;

  const antarRemainingText = formatChangesIn(antarEndDate, now, antarChangeDate);

  const mahaStartDate = new Date(chosenMaha.start_date);
  const mahaEndDate = new Date(chosenMaha.end_date);
  const mahaDateRange =
    !isNaN(mahaStartDate.getTime()) && !isNaN(mahaEndDate.getTime())
      ? `${formatTimingDate(mahaStartDate)} – ${formatTimingDate(mahaEndDate)}`
      : `${chosenMaha.start_date} – ${chosenMaha.end_date}`;
  const mahaRemainingText = formatChangesIn(
    mahaEndDate,
    now,
    isNaN(mahaEndDate.getTime()) ? chosenMaha.end_date : formatTimingDate(mahaEndDate),
  );

  const activeDasha: ActiveDasha = {
    mahadashaLord: chosenMaha.lord,
    antardashaLord: chosenAntar.lord,
    mahadashaStartDate: chosenMaha.start_date,
    mahadashaEndDate: chosenMaha.end_date,
    mahadashaYearRange: mahaYearRange,
    mahadashaDateRange: mahaDateRange,
    mahadashaRemainingText: mahaRemainingText,
    antardashaStartDate: chosenAntar.start_date,
    antardashaEndDate: chosenAntar.end_date,
    antardashaDateRange: antarDateRange,
    antardashaChangeDate: antarChangeDate,
    antardashaRemainingText: antarRemainingText,
    nextAntardashaLord: nextAntarLord,
  };

  const dashaTiming: DashaNakshatraTiming = {
    mahadashaLord: chosenMaha.lord,
    mahadashaStartDate: chosenMaha.start_date,
    mahadashaEndDate: chosenMaha.end_date,
    mahadashaStartYear: isNaN(mahaStartYear) ? 0 : mahaStartYear,
    mahadashaEndYear: isNaN(mahaEndYear) ? 0 : mahaEndYear,
    mahadashaYearRange: mahaYearRange,
    antardashaLord: chosenAntar.lord,
    antardashaStartDate: chosenAntar.start_date,
    antardashaEndDate: chosenAntar.end_date,
    antardashaDateRange: antarDateRange,
    antardashaChangeDate: antarChangeDate,
    antardashaRemainingText: antarRemainingText,
    nextAntardashaLord: nextAntarLord,
  };

  return { activeDasha, dashaTiming };
}

/**
 * Pulls the engine inputs out of a chart. Anything missing or malformed
 * (no Moon, empty dasha tree, no transit snapshot) becomes null rather than
 * throwing, so the report degrades to the base Navatara table.
 */
export function extractNavataraInputs(
  chart: NatalChartInput,
  transitChart: TransitChartInput | null | undefined,
  now: Date = new Date(),
): NavataraChartInputs {
  const moon = chart.planets.find((p) => p.name === "Moon");
  const natalMoonNakshatraId = moon ? toNakshatraId(moon) : null;

  const mahadashas = chart.dashas?.dashas ?? [];
  const activeDasha =
    mahadashas.length > 0 ? selectCurrentDasha(mahadashas, now) : null;

  const transits: TransitPlacement[] = [];
  for (const planet of transitChart?.transit_planets ?? []) {
    if (!(GRAHAS as readonly string[]).includes(planet.name)) continue;
    const nakshatraId = toNakshatraId(planet);
    if (nakshatraId !== null) transits.push({ planet: planet.name, nakshatraId });
  }

  return {
    natalMoonNakshatraId,
    activeDasha,
    transits: transits.length > 0 ? transits : null,
  };
}

/** Full report data for the UI, or null when the natal Moon nakshatra is unavailable. */
export function buildNavataraReportData(
  chart: NatalChartInput,
  transitChart: TransitChartInput | null | undefined,
  now: Date = new Date(),
): NavataraReportData | null {
  const { natalMoonNakshatraId, activeDasha, transits } =
    extractNavataraInputs(chart, transitChart, now);
  if (natalMoonNakshatraId === null) return null;

  const mahadashas = chart.dashas?.dashas ?? [];
  const dashaInfo =
    mahadashas.length > 0 ? selectCurrentDashaWithTiming(mahadashas, now) : null;
  const dashaTiming = dashaInfo ? dashaInfo.dashaTiming : null;

  const enrichedTransits: TransitPlacement[] = [];
  for (const planet of transitChart?.transit_planets ?? []) {
    if (!(GRAHAS as readonly string[]).includes(planet.name)) continue;
    const placement = computeTransitPlacement(planet, now);
    if (placement !== null) enrichedTransits.push(placement);
  }

  const natalNakshatra = nakshatraById(natalMoonNakshatraId);
  const transitMoonEntry = enrichedTransits.find((t) => t.planet === "Moon");
  const transitMoon = transitMoonEntry
    ? computeTara(natalMoonNakshatraId, transitMoonEntry.nakshatraId)
    : null;

  return {
    natalMoonNakshatraId,
    natalMoonNakshatraName: natalNakshatra.name,
    natalMoonNakshatraLord: natalNakshatra.lord,
    activeDasha: dashaInfo?.activeDasha ?? activeDasha,
    dashaTiming,
    transitMoon,
    transitMoonTiming: transitMoonEntry ?? null,
    allTransitTimings: enrichedTransits,
    energyRating: transitMoon ? describeEnergyRating(transitMoon) : null,
    matrix: buildNavataraMatrix(natalMoonNakshatraId, {
      dasha: dashaInfo?.activeDasha ?? activeDasha,
      transits: enrichedTransits.length > 0 ? enrichedTransits : transits,
    }),
    alerts: evaluateNavataraRisks(
      { natalMoonNakshatraId },
      dashaInfo?.activeDasha ?? activeDasha,
      enrichedTransits.length > 0 ? enrichedTransits : transits,
    ),
    hasDasha: activeDasha !== null,
    hasTransits: transits !== null && transits.length > 0,
  };
}
