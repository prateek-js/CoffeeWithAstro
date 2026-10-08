import { StyleSheet, Text, View } from "react-native";

import { ZODIAC_SYMBOLS, type PlanetaryPosition } from "@/lib/moon-transit-engine";
import { getConflictText, getTransitInterpretation } from "@/lib/transit-interpretation";
import {
  TRANSIT_PLANET_KEYS,
  planetKey,
  type TransitAnalytics,
  type TransitLens,
} from "@/lib/transit-lenses";
import { useTheme } from "@/lib/theme";

import { houseInLens } from "./geometry";

interface TransitFeedNativeProps {
  viewMode: TransitLens;
  planets: PlanetaryPosition[];
  analytics: TransitAnalytics;
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/**
 * Per-graha transit feed: position in both lenses, Ashtakavarga score, Vedha
 * status, Maha/Antar emphasis and the interpretation for the active lens (plus
 * the Lagna-vs-Moon conflict line when the lenses disagree). Every status is
 * written out as text so nothing relies on colour alone.
 */
export function TransitFeedNative({ viewMode, planets, analytics }: TransitFeedNativeProps) {
  const { theme } = useTheme();
  const c = theme.colors;
  const { dasha, transits } = analytics;
  const otherLens: TransitLens = viewMode === "lagna" ? "moon" : "lagna";

  return (
    <View style={[styles.card, { borderColor: c.border, backgroundColor: c.surface }]} testID="transit-feed">
      <Text style={[styles.tag, { color: c.accent }]}>
        {`GRAHA TRANSIT FEED · ${viewMode === "lagna" ? "OUTER REALITY" : "INNER MINDSCAPE"}`}
      </Text>
      <Text style={[styles.note, { color: c.foreground }]}>
        BAV is each graha&apos;s Ashtakavarga score (0–8) in the sign it occupies.
      </Text>
      <View style={styles.pillRow} testID="transit-dasha-lords">
        <Text style={[styles.pill, { color: c.primary, borderColor: c.primary }]}>
          {`MD · ${dasha.maha ? capitalize(dasha.maha) : "—"}`}
        </Text>
        <Text style={[styles.pill, { color: c.primary, borderColor: c.primary }]}>
          {`AD · ${dasha.antar ? capitalize(dasha.antar) : "—"}`}
        </Text>
      </View>

      {TRANSIT_PLANET_KEYS.map((key) => {
        const a = transits[key];
        const position = planets.find((p) => planetKey(p.name) === key);
        if (!a || !position) return null;

        const house = houseInLens(a, viewMode);
        const otherHouse = houseInLens(a, otherLens);
        const favorable =
          viewMode === "lagna" ? a.interpretation.lagnaFavorable : a.interpretation.moonFavorable;

        return (
          <View
            key={key}
            testID={`transit-feed-${key}`}
            style={[
              styles.row,
              { borderColor: a.dashaRole ? c.primary : c.border },
              a.dashaRole && { backgroundColor: c.surfaceMuted, borderWidth: 2 },
            ]}
          >
            <View style={styles.rowHeader}>
              <Text style={[styles.name, { color: c.foreground }]}>
                <Text style={{ color: c.accent }}>{position.symbol} </Text>
                {a.name}
                {a.isRetrograde ? " (Retrograde)" : ""}
              </Text>
              <View style={styles.badges}>
                {a.dashaRole && (
                  <Text
                    style={[styles.badge, { color: c.primary, borderColor: c.primary }]}
                    testID={`dasha-tag-${key}`}
                    accessibilityLabel={a.dashaRole === "maha" ? "Maha Dasha lord" : "Antar Dasha lord"}
                  >
                    {a.dashaRole === "maha" ? "MD" : "AD"}
                  </Text>
                )}
                {a.bavScore !== null && (
                  <Text
                    style={[styles.badge, { color: c.accent, borderColor: c.accent }]}
                    testID={`bav-${key}`}
                    accessibilityLabel={`Ashtakavarga ${a.bavScore} of 8`}
                  >
                    {`BAV ${a.bavScore}/8`}
                  </Text>
                )}
              </View>
            </View>
            <Text style={[styles.meta, { color: c.foreground }]}>
              {`${ZODIAC_SYMBOLS[a.signIndex]} ${position.signName} · ${a.degreeInSign.toFixed(2)}°`}
            </Text>

            <View style={styles.pillRow}>
              <Text style={[styles.chip, { color: c.foreground, borderColor: c.border }]}>
                {`House ${house} from ${viewMode === "lagna" ? "Lagna" : "Moon"}`}
              </Text>
              <Text style={[styles.chip, { color: c.foreground, borderColor: c.border }]}>
                {`H${otherHouse} from ${viewMode === "lagna" ? "Moon" : "Lagna"}`}
              </Text>
              <Text
                style={[
                  styles.chip,
                  { color: favorable ? c.success : c.warning, borderColor: favorable ? c.success : c.warning },
                ]}
              >
                {favorable ? "✓ Favorable" : "△ Testing"}
              </Text>
            </View>

            {a.vedha.isBlocked && (
              <Text
                style={[styles.chip, { color: c.danger, borderColor: c.danger }]}
                testID={`vedha-${key}`}
              >
                {`✕ Vedha: blocked by ${a.vedha.blockedBy.map(capitalize).join(", ")} in H${a.vedha.vedhaHouse} from Moon`}
              </Text>
            )}

            <Text style={[styles.text, { color: c.foreground }]}>
              {getTransitInterpretation(key, house, viewMode)}
            </Text>

            {a.interpretation.conflict && (
              <Text
                style={[styles.conflict, { color: c.foreground, borderColor: c.primary }]}
                testID={`conflict-${key}`}
              >
                {getConflictText(a.interpretation.conflict)}
              </Text>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 10 },
  tag: { fontSize: 11, fontWeight: "700", letterSpacing: 0.8 },
  note: { fontSize: 12, opacity: 0.65 },
  pillRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  pill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, fontSize: 12, fontWeight: "700" },
  row: { borderWidth: 1, borderRadius: 12, padding: 10, gap: 6 },
  rowHeader: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 },
  name: { fontSize: 16, fontWeight: "600", flexShrink: 1 },
  badges: { flexDirection: "row", gap: 6 },
  badge: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, fontSize: 11, fontWeight: "700" },
  meta: { fontSize: 12, opacity: 0.65 },
  chip: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, fontSize: 11, fontWeight: "600", alignSelf: "flex-start" },
  text: { fontSize: 13, lineHeight: 19, opacity: 0.85 },
  conflict: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6, fontSize: 12, fontWeight: "600" },
});
