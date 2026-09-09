import { StyleSheet, Text, View } from "react-native";

import type { DualBlendData } from "@/lib/api";
import { useTheme } from "@/lib/theme";

/**
 * Native "Dual Blend" coffee synthesis for the Synastry screen (TASK-006)
 * — the React Native port of `frontend/components/synastry/DualBlend.tsx`:
 * partner A's solar bean profile blended with partner B's lunar roast
 * style, plus the combined tasting note. Hidden by the screen entirely
 * when the backend omits `dual_blend`.
 */
export interface DualBlendNativeProps {
  blend: DualBlendData;
  nameA?: string;
  nameB?: string;
}

export function DualBlendNative({ blend, nameA, nameB }: DualBlendNativeProps) {
  const c = useTheme().theme.colors;

  return (
    <View
      style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}
      testID="dual-blend"
    >
      <Text style={[styles.title, { color: c.foreground }]}>Dual Blend</Text>

      <View style={styles.sides}>
        <View style={[styles.side, { borderColor: c.border, backgroundColor: c.surfaceMuted }]}>
          <Text style={[styles.sideLabel, { color: c.foreground }]}>
            {nameA ? `${nameA} · Sun bean` : "Sun bean"}
          </Text>
          <Text style={[styles.sideValue, { color: c.foreground }]}>
            {blend.bean_archetype}
          </Text>
          <Text style={[styles.sideNotes, { color: c.foreground }]}>
            {blend.bean_flavor_notes.join(" · ")}
          </Text>
        </View>

        <View style={[styles.side, { borderColor: c.border, backgroundColor: c.surfaceMuted }]}>
          <Text style={[styles.sideLabel, { color: c.foreground }]}>
            {nameB ? `${nameB} · Moon roast` : "Moon roast"}
          </Text>
          <Text style={[styles.sideValue, { color: c.foreground }]}>
            {blend.roast_style}
          </Text>
        </View>
      </View>

      <Text style={[styles.note, { color: c.foreground }]}>{blend.combined_note}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  title: { fontSize: 17, fontWeight: "600" },
  sides: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  side: {
    flexBasis: "47%",
    flexGrow: 1,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
    gap: 4,
  },
  sideLabel: { fontSize: 10, textTransform: "uppercase", letterSpacing: 0.5, opacity: 0.55 },
  sideValue: { fontSize: 14, fontWeight: "600" },
  sideNotes: { fontSize: 12, opacity: 0.65, lineHeight: 17 },
  note: { fontSize: 13, opacity: 0.75, lineHeight: 18 },
});
