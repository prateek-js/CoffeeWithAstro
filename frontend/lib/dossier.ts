/**
 * Export Dossier: a pure Markdown-generation function (plan.md Task 36)
 * that assembles a kundli's chart summary (Sun/Moon/Ascendant), current
 * Vimshottari dasha, and the most recent `POST /evaluate` result (Task 16)
 * into a single formatted document.
 *
 * Deliberately a pure function of its inputs — no `fetch`, no
 * `sessionStorage` read, no DOM access — so it stays trivially unit
 * testable with fixture data and so `ExportDossierModal.tsx` (the only
 * caller) owns all I/O (fetching `/api/kundli/[id]` and `/api/chart/[id]`,
 * reading the Task 16 result stashed by `RunRulesForm` under
 * `evaluateResultStorageKey`) and just passes the assembled data in.
 *
 * Reuses the existing `types/chart.ts` (`RawChartData`, `RawChartPlanet`,
 * `DashaNode`) and `types/evaluate.ts` (`StoredEvaluateResult`,
 * `MatchedRule`) shapes rather than redefining them, since both already
 * mirror the backend response shapes this feature composes.
 */
import { isPlanetRetrograde } from "@/lib/planet-status";
import type { DashaNode, RawChartData, RawChartPlanet } from "@/types/chart";
import type { MatchedRule, StoredEvaluateResult } from "@/types/evaluate";

/** The subset of `Kundli` fields the dossier header needs. */
export interface DossierKundliInfo {
  name: string;
  /** Prisma `DateTime` — arrives as an ISO string over JSON, but a `Date` is accepted too. */
  dateOfBirth: string | Date;
  timeOfBirth: string;
  placeOfBirth: string;
}

export interface BuildDossierMarkdownInput {
  kundli: DossierKundliInfo;
  chart: RawChartData;
  /**
   * The most recent `POST /evaluate` result for this kundli, as stashed by
   * `RunRulesForm` in `sessionStorage` (see `types/evaluate.ts`). `null`/
   * `undefined` when the user has never run the rules for this kundli —
   * the dossier still renders in that case, with a note instead of a
   * matched-rules section.
   */
  evaluateResult?: StoredEvaluateResult | null;
  /** Instant to resolve the "current" dasha at. Defaults to now; injectable for deterministic tests. */
  now?: Date;
}

/**
 * Formats a birth date the same way `app/dashboard/kundlis/[id]/page.tsx`
 * does: UTC-anchored, so the calendar date shown matches what was entered
 * at kundli-creation time regardless of the viewer's local timezone.
 */
function formatDate(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

function findPlanet(
  planets: RawChartPlanet[],
  name: string,
): RawChartPlanet | undefined {
  return planets.find((planet) => planet.name === name);
}

function formatPlanet(planet: RawChartPlanet | undefined): string {
  if (!planet) {
    return "Unavailable";
  }
  const degrees = planet.degree_in_sign.toFixed(2);
  const retrograde = isPlanetRetrograde(planet) ? " (retrograde)" : "";
  return `${planet.sign_name} ${degrees}°${retrograde}`;
}

export interface CurrentDasha {
  mahadashaLord: string;
  antardashaLord: string;
}

/**
 * Selects the Mahadasha/Antardasha active at `now`, mirroring
 * `backend/app/services/daily_brew_service.py::_current_dasha_lords`
 * exactly: dasha node `start_date`/`end_date` are date-only ISO strings
 * ("YYYY-MM-DD"), which compare correctly with plain string ordering, so
 * `now`'s UTC date is compared lexically rather than parsed into a `Date`.
 *
 * If `now` falls before the first Mahadasha's start or after the last
 * Mahadasha's end (should not normally happen — the tree spans a full
 * 120-year Vimshottari cycle from birth), the nearest boundary period is
 * used rather than throwing.
 */
export function selectCurrentDasha(
  mahadashas: DashaNode[],
  now: Date,
): CurrentDasha {
  const nowDate = now.toISOString().slice(0, 10);

  function select(chapters: DashaNode[]): DashaNode {
    for (const chapter of chapters) {
      if (chapter.start_date <= nowDate && nowDate < chapter.end_date) {
        return chapter;
      }
    }
    if (nowDate < chapters[0].start_date) {
      return chapters[0];
    }
    return chapters[chapters.length - 1];
  }

  const chosen = select(mahadashas);
  const antardashas = chosen.antardashas ?? [];
  if (antardashas.length === 0) {
    return { mahadashaLord: chosen.lord, antardashaLord: chosen.lord };
  }

  const chosenAntar = select(antardashas);
  return { mahadashaLord: chosen.lord, antardashaLord: chosenAntar.lord };
}

/** Renders one `MatchedRule` as a single Markdown bullet line. */
function formatMatchedRule(rule: MatchedRule): string {
  const sentimentLabel =
    rule.sentiment === "positive"
      ? "Positive"
      : rule.sentiment === "negative"
        ? "Negative"
        : "Neutral";
  const adminTag = rule.is_admin_rule ? " [Admin]" : "";
  return `- **${rule.name}**${adminTag} — ${sentimentLabel}, strength ${rule.strength}: ${rule.summary}`;
}

function matchedRulesSection(evaluateResult: StoredEvaluateResult | null | undefined): string {
  if (!evaluateResult) {
    return [
      "## Matched Rules",
      "",
      "No rule evaluation results are available yet. Run the rules from this kundli's " +
        '"Run Rules" page to include them in future dossiers.',
    ].join("\n");
  }

  const categoryEntries = Object.entries(evaluateResult.results);
  const lines = [
    "## Matched Rules",
    "",
    `_Divisional chart: ${evaluateResult.divisionalChart} — generated ${formatDate(evaluateResult.generatedAt)}_`,
    "",
  ];

  if (categoryEntries.length === 0) {
    lines.push("No rules matched this chart.");
    return lines.join("\n");
  }

  for (const [categoryName, rules] of categoryEntries) {
    lines.push(`### ${categoryName}`, "");
    const sorted = [...rules].sort((a, b) => b.strength - a.strength);
    for (const rule of sorted) {
      lines.push(formatMatchedRule(rule));
    }
    lines.push("");
  }

  return lines.join("\n").trimEnd();
}

/**
 * Assembles the full Export Dossier Markdown document for one kundli.
 *
 * Sections, in order: birth details, chart summary (Sun/Moon/Ascendant),
 * current dasha, and matched rules (or a "not run yet" note).
 */
export function buildDossierMarkdown(input: BuildDossierMarkdownInput): string {
  const { kundli, chart, evaluateResult, now = new Date() } = input;

  const sun = findPlanet(chart.planets, "Sun");
  const moon = findPlanet(chart.planets, "Moon");
  const ascendant = findPlanet(chart.planets, "Ascendant");

  const mahadashas = chart.dashas?.dashas ?? [];
  const currentDasha =
    mahadashas.length > 0 ? selectCurrentDasha(mahadashas, now) : null;

  const lines: string[] = [
    `# ${kundli.name} — Astrology Dossier`,
    "",
    `_Generated ${formatDate(now)}_`,
    "",
    "## Birth Details",
    "",
    `- **Date of Birth**: ${formatDate(kundli.dateOfBirth)}`,
    `- **Time of Birth**: ${kundli.timeOfBirth}`,
    `- **Place of Birth**: ${kundli.placeOfBirth}`,
    "",
    "## Chart Summary",
    "",
    `- **Sun**: ${formatPlanet(sun)}`,
    `- **Moon**: ${formatPlanet(moon)}`,
    `- **Ascendant**: ${formatPlanet(ascendant)}`,
    "",
    "## Current Dasha",
    "",
    currentDasha
      ? `- **Mahadasha**: ${currentDasha.mahadashaLord}\n- **Antardasha**: ${currentDasha.antardashaLord}`
      : "Dasha data is unavailable for this chart.",
    "",
    matchedRulesSection(evaluateResult),
    "",
  ];

  return lines.join("\n");
}
