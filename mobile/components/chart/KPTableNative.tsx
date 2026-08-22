import { StyleSheet, Text, View } from "react-native";

import type { KPCusp } from "@/types/chart";

/**
 * KP (Krishnamurti Paddhati) cusp sublord table, ported from
 * `frontend/components/chart/KPTable.tsx`: one row per house cusp (1-12),
 * with its star lord, sub-lord, and sub-sub-lord columns.
 *
 * Like `DashaListNative`, this renders a plain row layout — the containing
 * screen already provides the scroll container.
 */
export interface KPTableNativeProps {
  cusps: KPCusp[];
}

export function KPTableNative({ cusps }: KPTableNativeProps) {
  return (
    <View testID="kp-table">
      <View style={[styles.row, styles.headerRow]}>
        <Text style={[styles.cell, styles.headerCell, styles.cuspCell]}>Cusp</Text>
        <Text style={[styles.cell, styles.headerCell]}>Star Lord</Text>
        <Text style={[styles.cell, styles.headerCell]}>Sub Lord</Text>
        <Text style={[styles.cell, styles.headerCell]}>Sub-Sub Lord</Text>
      </View>
      {cusps.map((cusp) => (
        <View key={cusp.cusp_number} style={styles.row} testID={`kp-cusp-row-${cusp.cusp_number}`}>
          <Text style={[styles.cell, styles.cuspCell]}>{cusp.cusp_number}</Text>
          <Text style={styles.cell}>{cusp.star_lord}</Text>
          <Text style={styles.cell}>{cusp.sub_lord}</Text>
          <Text style={styles.cell}>{cusp.sub_sub_lord}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(0,0,0,0.1)",
    paddingVertical: 6,
  },
  headerRow: {
    borderBottomColor: "rgba(0,0,0,0.2)",
  },
  cell: {
    flex: 1.3,
    fontSize: 12,
  },
  cuspCell: {
    flex: 0.6,
  },
  headerCell: {
    fontWeight: "600",
  },
});
