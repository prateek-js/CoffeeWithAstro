/**
 * Export Dossier: pure Markdown-generation function — a **faithful port**
 * of `frontend/lib/dossier.ts` (Task 36) so the native dossier and the web
 * dossier produce byte-identical Markdown for identical inputs (plan.md
 * Task 40's chrome-parity criterion).
 *
 * Ported as a standalone copy rather than shared because this project has
 * no shared cross-platform lib convention: the web app lives in
 * `frontend/` with `@/` aliased to it, and mobile aliases `@/` to
 * `mobile/` — neither can import the other's `@/types/*` modules. The
 * types imported here are `mobile/types/chart.ts` and
 * `mobile/types/evaluate.ts`, which are themselves verbatim ports of the
 * web shapes (mobile calls the same FastAPI backend), so the data flowing
 * in is the same. When the web copy changes, this file must be re-ported
 * (kept deliberately in sync — see this repo's `mobile/types/chart.ts`
 * docstring for the same convention).
 *
 * Deliberately a pure function of its inputs — no `fetch`, no storage
 * access, no React — so `ExportDossierModalNative.tsx` (the only caller)
 * owns all I/O and just passes the assembled data in.
 */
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
   * the run-rules screen in `mobile/lib/evaluate-store.ts` (the RN
   * analogue of web's `sessionStorage` bridge). `null`/`undefined` when
   * the user has never run the rules for this kundli — the dossier still
   * renders in that case, with a note instead of a matched-rules section.
   */
  evaluateResult?: StoredEvaluateResult | null;
  /** Instant to resolve the "current" dasha at. Defaults to now; injectable for deterministic tests. */
  now?: Date;
}

/**
 * Formats a birth date UTC-anchored, so the calendar date shown matches
 * what was entered at kundli-creation time regardless of the device's
 * timezone — identical behavior to the web copy.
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
  const retrograde =
    planet.retrograde && planet.name !== "Rahu" && planet.name !== "Ketu"
      ? " (retrograde)"
      : "";
  return `${planet.sign_name} ${degrees}°${retrograde}`;
}

export interface CurrentDasha {
  mahadashaLord: string;
  antardashaLord: string;
}

/**
 * Selects the Mahadasha/Antardasha active at `now`, mirroring
 * `backend/app/services/daily_brew_service.py::_current_dasha_lords`
 * exactly (date-only ISO strings compared lexically) — same logic as the
 * web copy's `selectCurrentDasha`.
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
