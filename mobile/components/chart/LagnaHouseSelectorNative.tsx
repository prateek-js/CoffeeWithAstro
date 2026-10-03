import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { DEFAULT_LAGNA_HOUSE, signIndexOfHouse } from "@/lib/chart-rotation";
import { useTheme } from "@/lib/theme";
import { SIGN_NAMES } from "@/types/chart";

export interface LagnaHouseSelectorNativeProps {
  /** House currently acting as Lagna (1 = natal chart). */
  value: number;
  /** Sign index (0 = Aries) of the natal Ascendant, used to label each house's sign. */
  natalAscSignIndex: number;
  onChange: (house: number) => void;
}

const HOUSES = Array.from({ length: 12 }, (_, i) => i + 1);

/** Bhava-chart picker: choose which house to treat as the Lagna. */
export function LagnaHouseSelectorNative({
  value,
  natalAscSignIndex,
  onChange,
}: LagnaHouseSelectorNativeProps) {
  const { theme } = useTheme();
  const c = theme.colors;
  const isRotated = value !== DEFAULT_LAGNA_HOUSE;
  const lagnaSign = SIGN_NAMES[signIndexOfHouse(natalAscSignIndex, value)];

  return (
    <View style={styles.container} testID="lagna-house-selector">
      <View style={styles.headerRow}>
        <Text style={[styles.label, { color: c.foreground }]} numberOfLines={1}>
          Lagna from: House {value} ({lagnaSign}){isRotated ? "" : " · natal"}
        </Text>
        <View style={styles.resetSlot}>
          {isRotated && (
            <TouchableOpacity
              onPress={() => onChange(DEFAULT_LAGNA_HOUSE)}
              testID="lagna-house-reset"
            >
              <Text style={[styles.reset, { color: c.primary }]}>Reset</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {HOUSES.map((house) => {
          const active = house === value;
          return (
            <TouchableOpacity
              key={house}
              onPress={() => onChange(house)}
              style={[
                styles.chip,
                { borderColor: c.border, backgroundColor: c.surface },
                active && { backgroundColor: c.primary, borderColor: c.primary },
              ]}
              accessibilityState={{ selected: active }}
              testID={`lagna-house-${house}`}
            >
              <Text
                style={[
                  styles.chipText,
                  { color: c.foreground },
                  active && { color: c.primaryForeground },
                ]}
              >
                H{house}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 20 },
  label: { flex: 1, fontSize: 13, fontWeight: "600" },
  resetSlot: { width: 44, alignItems: "flex-end" },
  reset: { fontSize: 12, fontWeight: "600", textDecorationLine: "underline" },
  chips: { flexDirection: "row", gap: 6 },
  chip: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipText: { fontSize: 12, fontWeight: "600" },
});
