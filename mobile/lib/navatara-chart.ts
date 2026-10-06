// Verbatim port of `frontend/lib/navatara-chart.ts` - keep the two in sync.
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
import type { RawChartData, RawChartPlanet } from "@/types/chart";

type NatalChartInput = Pick<RawChartData, "planets" | "dashas">;
type TransitChartInput = Pick<RawChartData, "transit_planets">;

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
  /** Null when no transit data was available. */
  transitMoon: TaraPosition | null;
  energyRating: EnergyRating | null;
  matrix: MatrixRow[];
  alerts: AlertReport;
  hasDasha: boolean;
  hasTransits: boolean;
}

function toNakshatraId(planet: RawChartPlanet): number | null {
  try {
    return nakshatraIdFromIndex(planet.nakshatra_index);
  } catch {
    return null;
  }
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
  const activeDasha = mahadashas.length > 0 ? selectCurrentDasha(mahadashas, now) : null;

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
  const { natalMoonNakshatraId, activeDasha, transits } = extractNavataraInputs(
    chart,
    transitChart,
    now,
  );
  if (natalMoonNakshatraId === null) return null;

  const natalNakshatra = nakshatraById(natalMoonNakshatraId);
  const transitMoonEntry = transits?.find((t) => t.planet === "Moon");
  const transitMoon = transitMoonEntry
    ? computeTara(natalMoonNakshatraId, transitMoonEntry.nakshatraId)
    : null;

  return {
    natalMoonNakshatraId,
    natalMoonNakshatraName: natalNakshatra.name,
    natalMoonNakshatraLord: natalNakshatra.lord,
    activeDasha,
    transitMoon,
    energyRating: transitMoon ? describeEnergyRating(transitMoon) : null,
    matrix: buildNavataraMatrix(natalMoonNakshatraId, {
      dasha: activeDasha,
      transits,
    }),
    alerts: evaluateNavataraRisks({ natalMoonNakshatraId }, activeDasha, transits),
    hasDasha: activeDasha !== null,
    hasTransits: transits !== null,
  };
}
