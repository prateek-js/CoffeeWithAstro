import { Fragment } from "react";
import { StyleSheet, Text, View } from "react-native";

import type { DashaTree } from "@/types/chart";

/**
 * Vimshottari Dasha list, ported from
 * `frontend/components/chart/DashaTimeline.tsx`: one row per Mahadasha
 * (top-level `dashas` entry), with its Antardashas listed as indented
 * sub-rows immediately below. Deeper levels (Pratyantar/Sukshma/Prana) are
 * computed by the backend but not surfaced here, matching the web version.
 *
 * Rendered as a plain `View` of rows (not a `FlatList`) — the containing
 * screen (`app/(tabs)/kundlis/[id]/chart.tsx`) already wraps the whole
 * chart view in a single `ScrollView`, so this only needs to lay out rows,
 * not manage its own scrolling.
 */
export interface DashaListNativeProps {
  dashas: DashaTree;
}

export function DashaListNative({ dashas }: DashaListNativeProps) {
  return (
    <View testID="dasha-list">
      <View style={[styles.row, styles.headerRow]}>
        <Text style={[styles.cell, styles.headerCell, styles.lordCell]}>Lord</Text>
        <Text style={[styles.cell, styles.headerCell]}>Start</Text>
        <Text style={[styles.cell, styles.headerCell]}>End</Text>
      </View>
      {dashas.dashas.map((mahadasha) => (
        <Fragment key={`maha-${mahadasha.lord}-${mahadasha.start_date}`}>
          <View style={styles.row} testID={`mahadasha-row-${mahadasha.lord}`}>
            <Text style={[styles.cell, styles.lordCell, styles.bold]}>{mahadasha.lord}</Text>
            <Text style={styles.cell}>{mahadasha.start_date}</Text>
            <Text style={styles.cell}>{mahadasha.end_date}</Text>
          </View>
          {mahadasha.antardashas?.map((antardasha) => (
            <View
              key={`antar-${mahadasha.lord}-${antardasha.lord}-${antardasha.start_date}`}
              style={styles.row}
              testID={`antardasha-row-${mahadasha.lord}-${antardasha.lord}`}
            >
              <Text style={[styles.cell, styles.lordCell, styles.indented]}>{antardasha.lord}</Text>
              <Text style={styles.cell}>{antardasha.start_date}</Text>
              <Text style={styles.cell}>{antardasha.end_date}</Text>
            </View>
          ))}
        </Fragment>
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
    flex: 1,
    fontSize: 13,
  },
  lordCell: {
    flex: 1.2,
  },
  headerCell: {
    fontWeight: "600",
  },
  bold: {
    fontWeight: "700",
  },
  indented: {
    paddingLeft: 12,
  },
});
