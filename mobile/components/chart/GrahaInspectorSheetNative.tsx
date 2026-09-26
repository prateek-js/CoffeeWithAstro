import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { useTheme } from "@/lib/theme";
import type { ChartPlanet } from "@/types/chart";

const DIGNITY_LABELS: Record<string, string> = {
  exalted: "Exalted",
  debilitated: "Debilitated",
  own: "Own Sign",
};

const SANSKRIT_NAMES: Record<string, string> = {
  Sun: "Surya",
  Moon: "Chandra",
  Mars: "Mangala",
  Mercury: "Budha",
  Jupiter: "Guru",
  Venus: "Shukra",
  Saturn: "Shani",
  Rahu: "Rahu",
  Ketu: "Ketu",
  Ascendant: "Lagna",
};

const KARAKA_LABELS: Record<string, string> = {
  Atmakaraka: "Atmakaraka",
  Amatyakaraka: "Amatyakaraka",
};

export interface GrahaInspectorSheetNativeProps {
  planet: ChartPlanet | null;
  onClose: () => void;
}

export function GrahaInspectorSheetNative({ planet, onClose }: GrahaInspectorSheetNativeProps) {
  const { theme } = useTheme();
  const c = theme.colors;

  if (!planet) return null;

  const dignityLabel = planet.dignity && planet.dignity !== "neutral" ? DIGNITY_LABELS[planet.dignity] : null;
  const dignityColor =
    planet.dignity === "exalted" ? c.success : planet.dignity === "debilitated" ? c.danger : c.accent;

  return (
    <View
      style={[styles.inspector, { backgroundColor: c.surface, borderColor: c.border }]}
      testID="graha-inspector"
    >
      <View style={styles.inspectorHeader}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.inspectorTag, { color: c.foreground }]}>GRAHA INSPECTOR</Text>
          <Text style={[styles.inspectorTitle, { color: c.primary }]}>
            {planet.name}
            {SANSKRIT_NAMES[planet.name] ? ` · ${SANSKRIT_NAMES[planet.name]}` : ""}
          </Text>
        </View>
        <TouchableOpacity onPress={onClose} testID="graha-inspector-close">
          <Text style={[styles.inspectorClose, { color: c.foreground }]}>Close</Text>
        </TouchableOpacity>
      </View>

      <Text style={[styles.inspectorBody, { color: c.foreground }]}>
        {planet.sign_name} ({planet.degree_in_sign.toFixed(2)}°) · House {planet.house_number}
      </Text>

      <Text style={[styles.inspectorBody, { color: planet.retrograde ? c.warning : c.foreground }]}>
        {planet.retrograde ? "Retrograde" : "Direct"}
      </Text>

      <Text style={[styles.inspectorBody, { color: c.foreground }]}>
        {planet.nakshatra_name} · Pada {planet.pada} · Speed {planet.speed.toFixed(3)}°/day
      </Text>

      {(dignityLabel || planet.chara_karaka) && (
        <View style={styles.badgeRow}>
          {dignityLabel && (
            <View style={[styles.dignityBadge, { borderColor: dignityColor }]} testID={`dignity-${planet.name}`}>
              <Text style={[styles.dignityText, { color: dignityColor }]}>{dignityLabel}</Text>
            </View>
          )}
          {planet.chara_karaka && (
            <View
              style={[
                styles.dignityBadge,
                { borderColor: planet.chara_karaka === "Atmakaraka" ? c.warning : c.accent },
              ]}
              testID={`karaka-${planet.name}`}
            >
              <Text
                style={[
                  styles.dignityText,
                  { color: planet.chara_karaka === "Atmakaraka" ? c.warning : c.accent },
                ]}
              >
                {KARAKA_LABELS[planet.chara_karaka]}
              </Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  inspector: { borderRadius: 12, borderWidth: 1, padding: 14, gap: 8 },
  inspectorHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  inspectorTag: { fontSize: 10, fontWeight: "600", letterSpacing: 1, opacity: 0.6 },
  inspectorTitle: { fontSize: 15, fontWeight: "600", marginTop: 2 },
  inspectorClose: { fontSize: 12, textDecorationLine: "underline", opacity: 0.5 },
  inspectorBody: { fontSize: 13, opacity: 0.7, lineHeight: 19 },
  badgeRow: { flexDirection: "row", gap: 6 },
  dignityBadge: { borderRadius: 4, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 2 },
  dignityText: { fontSize: 10, fontWeight: "600", textTransform: "uppercase" },
});
