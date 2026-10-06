/**
 * Builds the self-contained HTML document that `expo-print` renders into the
 * Navatara PDF. A pure function of its inputs (no I/O) so it can be unit
 * tested; colors are literal because a PDF is a fixed light-themed document,
 * not a themed screen.
 */
import { CYCLES, buildRecommendations } from "@/lib/navatara";
import type { NavataraReportData } from "@/lib/navatara-chart";
import {
  DISCLAIMER,
  NATURE_LABELS,
  RISK_LABELS,
  buildReportNotes,
  chipLabel,
  taraTone,
  transitMoonText,
  type Tone,
  type TransitStatus,
} from "@/lib/navatara-present";

export interface NavataraHtmlOptions {
  kundliName?: string;
  /** Already formatted, e.g. "October 6, 2026". */
  generatedOn: string;
  transitStatus?: TransitStatus;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const e = escapeHtml;

const TONE_COLORS: Record<Tone, { fg: string; bg: string; border: string }> = {
  success: { fg: "#166534", bg: "#e6f0ea", border: "#86b99a" },
  neutral: { fg: "#374151", bg: "#f3f4f6", border: "#d1d5db" },
  warning: { fg: "#b45309", bg: "#fdf0e0", border: "#e3a765" },
  danger: { fg: "#b91c1c", bg: "#f9e6e6", border: "#e08a8a" },
};

const STYLE = `
  @page { margin: 16mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, Helvetica, Arial, sans-serif; color: #111827; font-size: 12px; line-height: 1.45; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  h1 { font-size: 22px; margin: 0; }
  h2 { font-size: 15px; margin: 20px 0 8px; }
  h3 { font-size: 13px; margin: 6px 0 2px; }
  p { margin: 2px 0; }
  .muted { color: #6b7280; }
  .card { border: 1px solid #d1d5db; border-radius: 8px; padding: 10px 12px; margin-bottom: 8px; page-break-inside: avoid; }
  .badge { display: inline-block; border: 1px solid; border-radius: 999px; padding: 1px 8px; font-size: 10px; font-weight: 600; }
  .stats { width: 100%; border-collapse: collapse; margin-top: 10px; }
  .stats td { vertical-align: top; width: 25%; padding-right: 8px; }
  .label { font-size: 9px; letter-spacing: 0.06em; text-transform: uppercase; color: #6b7280; }
  .cols { width: 100%; border-collapse: collapse; }
  .cols td { width: 50%; vertical-align: top; padding-right: 10px; }
  ul { margin: 2px 0 0; padding-left: 16px; }
  table.matrix { width: 100%; border-collapse: collapse; }
  table.matrix th { background: #f3f4f6; text-align: left; font-size: 9px; letter-spacing: 0.06em; text-transform: uppercase; color: #374151; padding: 6px; border: 1px solid #d1d5db; }
  table.matrix td { vertical-align: top; padding: 6px; border: 1px solid #d1d5db; }
  table.matrix tr { page-break-inside: avoid; }
  td.active { background: #f6ede6; }
  .chip { display: inline-block; border: 1px solid #92400e; background: #f1dfcf; border-radius: 999px; padding: 0 6px; margin: 2px 3px 0 0; font-size: 10px; font-weight: 600; }
`;

function badge(text: string, tone: Tone): string {
  const t = TONE_COLORS[tone];
  return `<span class="badge" style="color:${t.fg};background:${t.bg};border-color:${t.border}">${e(text)}</span>`;
}

function card(tone: Tone, inner: string): string {
  const t = TONE_COLORS[tone];
  return `<div class="card" style="background:${t.bg};border-color:${t.border}">${inner}</div>`;
}

function list(items: string[]): string {
  return `<ul>${items.map((item) => `<li>${e(item)}</li>`).join("")}</ul>`;
}

function stat(label: string, value: string): string {
  return `<td><div class="label">${e(label)}</div><div><strong>${e(value)}</strong></div></td>`;
}

export function buildNavataraReportHtml(
  data: NavataraReportData,
  { kundliName, generatedOn, transitStatus }: NavataraHtmlOptions,
): string {
  const status: TransitStatus = transitStatus ?? (data.hasTransits ? "ready" : "missing");
  const { alerts, matrix, activeDasha, energyRating } = data;
  const risk = RISK_LABELS[alerts.overallRiskLevel];
  const { goAhead, holdOff } = buildRecommendations(alerts);
  const notes = buildReportNotes(data, status);
  const hasActiveFindings =
    alerts.warnings.length > 0 || alerts.favorableHighlights.length > 0 || alerts.cautions.length > 0;
  const subtitle = [kundliName, `Generated ${generatedOn}`].filter(Boolean).join(" · ");

  const header = `
    <div class="card">
      <table class="stats" style="margin-top:0"><tr>
        <td style="width:75%"><h1>Navatara Chakra</h1><p class="muted">${e(subtitle)}</p></td>
        <td style="text-align:right">${badge(`Overall: ${risk.label}`, risk.tone)}</td>
      </tr></table>
      <table class="stats"><tr>
        ${stat("Janam Nakshatra", `${data.natalMoonNakshatraName} (${data.natalMoonNakshatraLord})`)}
        ${stat("Mahadasha / Antardasha", activeDasha ? `${activeDasha.mahadashaLord} / ${activeDasha.antardashaLord}` : "Unavailable")}
        ${stat("Transit Moon", transitMoonText(data, status))}
        ${stat("Today's Energy Rating", energyRating ? energyRating.summary : "Unavailable")}
      </tr></table>
    </div>`;

  const notesHtml = notes.length
    ? card("neutral", notes.map((n) => `<p>${e(n)}</p>`).join(""))
    : "";

  const warnings = alerts.warnings
    .map((w) => {
      const tone: Tone = w.severity === "CRITICAL" ? "danger" : "warning";
      const cycleLabel = w.source === "TRANSIT" ? ` · ${w.cycleName}` : "";
      return card(
        tone,
        `${badge(`${w.severity === "CRITICAL" ? "Critical" : "High warning"} · ${w.category} (Tara ${w.taraIndex})`, tone)}
         <span class="muted"> ${e(w.planetOrDasha + cycleLabel)}</span>
         <h3>${e(w.headline)}</h3>
         <p>${e(w.detailedMessage)}</p>
         <table class="cols"><tr>
           <td><div class="label" style="color:${TONE_COLORS.danger.fg}">Avoid</div>${list(w.doAndDont.avoid)}</td>
           <td><div class="label" style="color:${TONE_COLORS.success.fg}">Recommended</div>${list(w.doAndDont.recommended)}</td>
         </tr></table>`,
      );
    })
    .join("");
  const cautions = alerts.cautions
    .map((c) => card("neutral", `<h3>${e(c.headline)}</h3><p>${e(c.detailedMessage)}</p>`))
    .join("");
  const warningsSection =
    warnings || cautions ? `<h2>Active warnings</h2>${warnings}${cautions}` : "";

  const noWarnings =
    alerts.warnings.length === 0 && (data.hasDasha || data.hasTransits)
      ? card(
          "success",
          "<p>No Vipat, Pratyak or Naidhana activation found for your Dasha lords or today's key transits.</p>",
        )
      : "";

  const highlights = alerts.favorableHighlights.length
    ? `<h2>Favorable windows</h2>${alerts.favorableHighlights
        .map((h) =>
          card(
            "success",
            `${badge(`${h.taraName} (Tara ${h.taraIndex})`, "success")}${h.isPeak ? ` ${badge("Peak", "warning")}` : ""}
             <h3>${e(h.headline)}</h3><p>${e(h.detailedMessage)}</p>`,
          ),
        )
        .join("")}`
    : "";

  const matrixRows = matrix
    .map((row) => {
      const cells = row.cells
        .map((cell) => {
          const active = cell.placements.length > 0;
          const chips = cell.placements.map((p) => `<span class="chip">${e(chipLabel(p))}</span>`).join("");
          return `<td${active ? ' class="active"' : ""}><strong>${e(cell.nakshatraName)}</strong><br/><span class="muted">${e(cell.nakshatraLord)}</span>${chips ? `<br/>${chips}` : ""}</td>`;
        })
        .join("");
      return `<tr>
        <td><strong>${row.taraIndex}. ${e(row.definition.name)}</strong><br/><span class="muted">${e(row.definition.defaultLabel)}</span></td>
        <td>${badge(NATURE_LABELS[row.definition.type], taraTone(row.definition))}</td>
        ${cells}</tr>`;
    })
    .join("");
  const matrixHtml = `<h2>The 27-Nakshatra Navatara matrix</h2>
    <table class="matrix"><thead><tr>
      <th>Tara</th><th>Nature</th>${CYCLES.map((c) => `<th>Cycle ${c.cycle} (${e(c.shortLabel)})</th>`).join("")}
    </tr></thead><tbody>${matrixRows}</tbody></table>`;

  const recommendations = `<h2>Recommendations</h2>
    <table class="cols"><tr>
      <td>${card("success", `<h3 style="color:${TONE_COLORS.success.fg}">Go ahead</h3>${
        goAhead.length
          ? list(goAhead)
          : "<p>No benefic Tara is active for your Dasha or for Jupiter, Venus and the Moon right now.</p>"
      }`)}</td>
      <td>${card("danger", `<h3 style="color:${TONE_COLORS.danger.fg}">Hold off</h3>${
        holdOff.length
          ? list(holdOff)
          : `<p>${hasActiveFindings ? "No inauspicious Tara is active." : "Nothing to hold off on based on the data available."}</p>`
      }`)}</td>
    </tr></table>`;

  return `<!doctype html>
<html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><title>Navatara Chakra Report</title><style>${STYLE}</style></head>
<body>${header}${notesHtml}${warningsSection}${noWarnings}${highlights}${matrixHtml}${recommendations}<p class="muted" style="margin-top:14px;font-size:10px">${e(DISCLAIMER)}</p></body></html>`;
}
