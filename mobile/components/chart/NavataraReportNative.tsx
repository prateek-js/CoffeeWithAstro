import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { CYCLES, buildRecommendations } from "@/lib/navatara";
import { buildNavataraReportData } from "@/lib/navatara-chart";
import { buildNavataraReportHtml } from "@/lib/navatara-html";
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
import { useTheme, type ThemeColors } from "@/lib/theme";
import type { ChartData } from "@/types/chart";

/**
 * Navatara Chakra report, native port of web's `NavataraReport.tsx`. All
 * calculation lives in `lib/navatara.ts` (verbatim port of the web engine);
 * this component only lays the result out. The 9x3 matrix is rendered as one
 * card per Tara (with a row per cycle) instead of a table, since three
 * nakshatra columns don't fit a phone width.
 *
 * PDF export: builds an HTML document (`lib/navatara-html.ts`), renders it to
 * a PDF file with `expo-print`, and hands it to the share sheet via
 * `expo-sharing`.
 */

export interface NavataraReportNativeProps {
  chart: ChartData;
  /** Today's transit snapshot; null until loaded or if it failed. */
  transitChart: ChartData | null;
  transitLoading?: boolean;
  transitError?: string | null;
  kundliName?: string;
}

function withAlpha(hex: string, alpha: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  return `${hex}${Math.round(alpha * 255).toString(16).padStart(2, "0")}`;
}

function toneColor(tone: Tone, c: ThemeColors): string {
  switch (tone) {
    case "success":
      return c.success;
    case "warning":
      return c.warning;
    case "danger":
      return c.danger;
    default:
      return c.foreground;
  }
}

function formatGenerated(date: Date): string {
  return date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

export function NavataraReportNative({
  chart,
  transitChart,
  transitLoading = false,
  transitError = null,
  kundliName,
}: NavataraReportNativeProps) {
  const { theme } = useTheme();
  const c = theme.colors;
  const styles = useMemo(() => getStyles(c), [c]);
  const data = useMemo(() => buildNavataraReportData(chart, transitChart), [chart, transitChart]);

  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const transitStatus: TransitStatus = data?.hasTransits
    ? "ready"
    : transitLoading
      ? "loading"
      : transitError
        ? "error"
        : "missing";

  const handleExportPdf = useCallback(async () => {
    if (!data) return;
    setExporting(true);
    setExportError(null);
    try {
      const html = buildNavataraReportHtml(data, {
        kundliName,
        generatedOn: formatGenerated(new Date()),
        transitStatus,
      });
      const { uri } = await Print.printToFileAsync({ html });
      if (!(await Sharing.isAvailableAsync())) {
        if (mountedRef.current) setExportError("Sharing isn't available on this device.");
        return;
      }
      await Sharing.shareAsync(uri, {
        mimeType: "application/pdf",
        UTI: "com.adobe.pdf",
        dialogTitle: "Navatara Chakra report",
      });
    } catch {
      if (mountedRef.current) setExportError("Could not create the PDF. Please try again.");
    } finally {
      if (mountedRef.current) setExporting(false);
    }
  }, [data, kundliName, transitStatus]);

  if (!data) {
    return (
      <Text style={styles.unavailable} testID="navatara-unavailable">
        The Navatara report needs the natal Moon&apos;s nakshatra, which is unavailable for this chart.
      </Text>
    );
  }

  const { alerts, matrix, activeDasha, energyRating } = data;
  const risk = RISK_LABELS[alerts.overallRiskLevel];
  const { goAhead, holdOff } = buildRecommendations(alerts);
  const notes = buildReportNotes(data, transitStatus);
  const hasActiveFindings =
    alerts.warnings.length > 0 || alerts.favorableHighlights.length > 0 || alerts.cautions.length > 0;

  const toneBox = (tone: Tone) => ({
    borderColor: withAlpha(toneColor(tone, c), 0.5),
    backgroundColor: withAlpha(toneColor(tone, c), 0.1),
  });

  return (
    <View style={styles.root} testID="navatara-report">
      <TouchableOpacity
        onPress={() => void handleExportPdf()}
        disabled={exporting}
        style={[styles.exportButton, exporting && styles.disabled]}
        accessibilityRole="button"
        testID="navatara-export-pdf"
      >
        {exporting ? (
          <ActivityIndicator color={c.primary} size="small" />
        ) : (
          <Text style={styles.exportButtonText}>Export PDF</Text>
        )}
      </TouchableOpacity>
      {exportError && (
        <Text style={styles.error} testID="navatara-export-error">
          {exportError}
        </Text>
      )}

      <View style={styles.card} testID="navatara-header">
        <View style={styles.headerTop}>
          <View style={styles.flex1}>
            <Text style={styles.title}>Navatara Chakra</Text>
            {kundliName ? <Text style={styles.muted}>{kundliName}</Text> : null}
          </View>
          <View style={[styles.pill, toneBox(risk.tone)]}>
            <Text style={[styles.pillText, { color: toneColor(risk.tone, c) }]} testID="navatara-risk-level">
              Overall: {risk.label}
            </Text>
          </View>
        </View>
        <View style={styles.stat} testID="navatara-natal-moon">
          <Text style={styles.statLabel}>Janam Nakshatra</Text>
          <Text style={styles.statValue}>
            {data.natalMoonNakshatraName} ({data.natalMoonNakshatraLord})
          </Text>
        </View>
        <View style={styles.stat} testID="navatara-dasha">
          <Text style={styles.statLabel}>Mahadasha / Antardasha</Text>
          <Text style={styles.statValue}>
            {activeDasha ? `${activeDasha.mahadashaLord} / ${activeDasha.antardashaLord}` : "Unavailable"}
          </Text>
        </View>
        <View style={styles.stat} testID="navatara-transit-moon">
          <Text style={styles.statLabel}>Transit Moon</Text>
          <Text style={styles.statValue}>{transitMoonText(data, transitStatus)}</Text>
        </View>
        <View style={styles.stat} testID="navatara-energy">
          <Text style={styles.statLabel}>Today&apos;s Energy Rating</Text>
          {energyRating ? (
            <View style={[styles.pill, styles.pillBlock, toneBox(taraTone(matrix[energyRating.taraIndex - 1].definition))]}>
              <Text
                style={[
                  styles.pillText,
                  { color: toneColor(taraTone(matrix[energyRating.taraIndex - 1].definition), c) },
                ]}
                testID="navatara-energy-badge"
              >
                {energyRating.summary}
              </Text>
            </View>
          ) : (
            <Text style={styles.statValue}>Unavailable</Text>
          )}
        </View>
      </View>

      {notes.length > 0 && (
        <View style={[styles.card, styles.mutedCard]} testID="navatara-notes">
          {notes.map((note) => (
            <Text key={note} style={styles.muted}>
              {note}
            </Text>
          ))}
        </View>
      )}

      {(alerts.warnings.length > 0 || alerts.cautions.length > 0) && (
        <View style={styles.section} testID="navatara-warnings">
          <Text style={styles.sectionTitle}>Active warnings</Text>
          {alerts.warnings.map((warning) => {
            const tone: Tone = warning.severity === "CRITICAL" ? "danger" : "warning";
            // A Dasha lord rules a star in every cycle, so only transits get a cycle.
            const cycleLabel = warning.source === "TRANSIT" ? ` · ${warning.cycleName}` : "";
            return (
              <View
                key={`${warning.planetOrDasha}-${warning.taraIndex}`}
                style={[styles.alertCard, toneBox(tone)]}
                testID="navatara-warning"
              >
                <Text style={[styles.alertTag, { color: toneColor(tone, c) }]}>
                  {warning.severity === "CRITICAL" ? "Critical" : "High warning"} · {warning.category} (Tara{" "}
                  {warning.taraIndex})
                </Text>
                <Text style={styles.muted}>
                  {warning.planetOrDasha}
                  {cycleLabel}
                </Text>
                <Text style={styles.alertHeadline}>{warning.headline}</Text>
                <Text style={styles.body}>{warning.detailedMessage}</Text>
                <Text style={[styles.listTitle, { color: c.danger }]}>Avoid</Text>
                {warning.doAndDont.avoid.map((item) => (
                  <Text key={item} style={styles.bullet}>
                    • {item}
                  </Text>
                ))}
                <Text style={[styles.listTitle, { color: c.success }]}>Recommended</Text>
                {warning.doAndDont.recommended.map((item) => (
                  <Text key={item} style={styles.bullet}>
                    • {item}
                  </Text>
                ))}
              </View>
            );
          })}
          {alerts.cautions.map((caution) => (
            <View
              key={`${caution.planetOrDasha}-${caution.taraIndex}`}
              style={[styles.alertCard, styles.mutedCard]}
              testID="navatara-caution"
            >
              <Text style={styles.alertHeadline}>{caution.headline}</Text>
              <Text style={styles.body}>{caution.detailedMessage}</Text>
            </View>
          ))}
        </View>
      )}

      {alerts.warnings.length === 0 && (data.hasDasha || data.hasTransits) && (
        <View style={[styles.alertCard, toneBox("success")]} testID="navatara-no-warnings">
          <Text style={styles.body}>
            No Vipat, Pratyak or Naidhana activation found for your Dasha lords or today&apos;s key transits.
          </Text>
        </View>
      )}

      {alerts.favorableHighlights.length > 0 && (
        <View style={styles.section} testID="navatara-highlights">
          <Text style={styles.sectionTitle}>Favorable windows</Text>
          {alerts.favorableHighlights.map((highlight) => (
            <View
              key={`${highlight.planetOrDasha}-${highlight.taraIndex}`}
              style={[styles.alertCard, toneBox("success")]}
              testID="navatara-highlight"
            >
              <Text style={[styles.alertTag, { color: c.success }]}>
                {highlight.taraName} (Tara {highlight.taraIndex}){highlight.isPeak ? " · Peak" : ""}
              </Text>
              <Text style={styles.alertHeadline}>{highlight.headline}</Text>
              <Text style={styles.body}>{highlight.detailedMessage}</Text>
            </View>
          ))}
        </View>
      )}

      <View style={styles.section} testID="navatara-matrix">
        <Text style={styles.sectionTitle}>The 27-Nakshatra Navatara matrix</Text>
        {matrix.map((row) => {
          const tone = taraTone(row.definition);
          return (
            <View key={row.taraIndex} style={styles.card} testID={`navatara-row-${row.taraIndex}`}>
              <View style={styles.taraHeader}>
                <View style={styles.flex1}>
                  <Text style={styles.taraTitle}>
                    {row.taraIndex}. {row.definition.name}
                  </Text>
                  <Text style={styles.muted}>{row.definition.defaultLabel}</Text>
                </View>
                <View style={[styles.pill, toneBox(tone)]}>
                  <Text style={[styles.pillText, { color: toneColor(tone, c) }]}>
                    {NATURE_LABELS[row.definition.type]}
                  </Text>
                </View>
              </View>
              {row.cells.map((cell) => {
                const active = cell.placements.length > 0;
                const cycle = CYCLES[cell.cycle - 1];
                return (
                  <View
                    key={cell.cycle}
                    style={[styles.cell, active && styles.cellActive]}
                    testID={`navatara-cell-${row.taraIndex}-${cell.cycle}`}
                  >
                    <Text style={styles.cycleLabel}>
                      Cycle {cycle.cycle} ({cycle.shortLabel})
                    </Text>
                    <Text style={styles.nakshatra}>
                      {cell.nakshatraName} <Text style={styles.muted}>({cell.nakshatraLord})</Text>
                    </Text>
                    {active && (
                      <View style={styles.chipRow}>
                        {cell.placements.map((placement) => (
                          <View key={`${placement.kind}-${placement.label}`} style={styles.chip} testID="navatara-chip">
                            <Text style={styles.chipText}>{chipLabel(placement)}</Text>
                          </View>
                        ))}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          );
        })}
      </View>

      <View style={styles.section} testID="navatara-recommendations">
        <View style={[styles.alertCard, toneBox("success")]}>
          <Text style={[styles.sectionTitle, { color: c.success }]}>Go ahead</Text>
          {goAhead.length > 0 ? (
            goAhead.map((item) => (
              <Text key={item} style={styles.bullet}>
                • {item}
              </Text>
            ))
          ) : (
            <Text style={styles.muted}>
              No benefic Tara is active for your Dasha or for Jupiter, Venus and the Moon right now.
            </Text>
          )}
        </View>
        <View style={[styles.alertCard, toneBox("danger")]}>
          <Text style={[styles.sectionTitle, { color: c.danger }]}>Hold off</Text>
          {holdOff.length > 0 ? (
            holdOff.map((item) => (
              <Text key={item} style={styles.bullet}>
                • {item}
              </Text>
            ))
          ) : (
            <Text style={styles.muted}>
              {hasActiveFindings
                ? "No inauspicious Tara is active."
                : "Nothing to hold off on based on the data available."}
            </Text>
          )}
        </View>
      </View>

      <Text style={styles.disclaimer}>{DISCLAIMER}</Text>
    </View>
  );
}

const getStyles = (c: ThemeColors) =>
  StyleSheet.create({
    root: { gap: 14 },
    flex1: { flex: 1 },
    disabled: { opacity: 0.6 },
    exportButton: {
      alignSelf: "flex-end",
      minWidth: 96,
      alignItems: "center",
      paddingVertical: 8,
      paddingHorizontal: 14,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surface,
    },
    exportButtonText: { fontSize: 13, fontWeight: "600", color: c.foreground },
    error: { fontSize: 12, color: c.danger },
    unavailable: { fontSize: 13, color: c.foreground, opacity: 0.7 },
    card: {
      gap: 8,
      padding: 14,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surface,
    },
    mutedCard: { backgroundColor: c.surfaceMuted },
    headerTop: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
    title: { fontSize: 20, fontWeight: "700", color: c.foreground },
    muted: { fontSize: 12, color: c.foreground, opacity: 0.65 },
    stat: { gap: 2 },
    statLabel: {
      fontSize: 10,
      fontWeight: "600",
      letterSpacing: 0.8,
      textTransform: "uppercase",
      color: c.foreground,
      opacity: 0.6,
    },
    statValue: { fontSize: 14, fontWeight: "600", color: c.foreground },
    pill: {
      borderWidth: 1,
      borderRadius: 999,
      paddingVertical: 2,
      paddingHorizontal: 10,
    },
    pillBlock: { alignSelf: "flex-start" },
    pillText: { fontSize: 12, fontWeight: "600" },
    section: { gap: 10 },
    sectionTitle: { fontSize: 16, fontWeight: "700", color: c.foreground },
    alertCard: { gap: 4, padding: 14, borderRadius: 10, borderWidth: 1, borderColor: c.border },
    alertTag: { fontSize: 11, fontWeight: "700", letterSpacing: 0.4 },
    alertHeadline: { fontSize: 14, fontWeight: "700", color: c.foreground },
    body: { fontSize: 13, lineHeight: 19, color: c.foreground, opacity: 0.85 },
    listTitle: { fontSize: 11, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase", marginTop: 6 },
    bullet: { fontSize: 13, lineHeight: 19, color: c.foreground, opacity: 0.85 },
    taraHeader: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
    taraTitle: { fontSize: 15, fontWeight: "700", color: c.foreground },
    cell: { gap: 2, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 8 },
    cellActive: { backgroundColor: withAlpha(c.primary, 0.14) },
    cycleLabel: {
      fontSize: 10,
      fontWeight: "600",
      letterSpacing: 0.6,
      textTransform: "uppercase",
      color: c.foreground,
      opacity: 0.6,
    },
    nakshatra: { fontSize: 14, fontWeight: "600", color: c.foreground },
    chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 },
    chip: {
      borderWidth: 1,
      borderColor: c.primary,
      backgroundColor: withAlpha(c.primary, 0.22),
      borderRadius: 999,
      paddingVertical: 1,
      paddingHorizontal: 8,
    },
    chipText: { fontSize: 12, fontWeight: "600", color: c.foreground },
    disclaimer: { fontSize: 11, lineHeight: 16, color: c.foreground, opacity: 0.6 },
  });
