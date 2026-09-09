import React from "react";
import { StyleSheet, Text, View, Platform } from "react-native";
import { useTheme } from "@/lib/theme";

export interface PanchangCardNativeProps {
  tithi: string;
  tithiNum: number;
  nakshatra: string;
  nakshatraNum: number;
  yoga: string;
  yogaNum: number;
  currentHora: string;
  horaStart: string;
  horaEnd: string;
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function PanchangCardNative({
  tithi,
  tithiNum,
  nakshatra,
  nakshatraNum,
  yoga,
  yogaNum,
  currentHora,
  horaStart,
  horaEnd,
}: PanchangCardNativeProps) {
  const { theme } = useTheme();
  const c = theme.colors;
  const styles = getStyles(c);

  return (
    <View style={[styles.card, { borderColor: c.border, backgroundColor: c.surface }]}>
      <View style={styles.header}>
        <Text style={[styles.tag, { color: c.foreground, opacity: 0.6 }]}>COSMIC CALENDAR</Text>
        <Text style={[styles.title, { color: c.foreground }]}>Today&rsquo;s Panchang</Text>
      </View>

      <View style={styles.grid}>
        <View style={[styles.gridCell, { backgroundColor: c.surfaceMuted, borderColor: c.border }]}>
          <Text style={[styles.cellLabel, { color: c.foreground, opacity: 0.6 }]}>Tithi (Lunar Day)</Text>
          <Text style={[styles.cellValue, { color: c.primary }]}>{tithi}</Text>
          <Text style={[styles.cellSub, { color: c.foreground, opacity: 0.4 }]}>Day #{tithiNum} of phase</Text>
        </View>

        <View style={[styles.gridCell, { backgroundColor: c.surfaceMuted, borderColor: c.border }]}>
          <Text style={[styles.cellLabel, { color: c.foreground, opacity: 0.6 }]}>Nakshatra (Star)</Text>
          <Text style={[styles.cellValue, { color: c.accent }]}>{nakshatra}</Text>
          <Text style={[styles.cellSub, { color: c.foreground, opacity: 0.4 }]}>Mansion #{nakshatraNum}/27</Text>
        </View>

        <View style={[styles.gridCell, { backgroundColor: c.surfaceMuted, borderColor: c.border }]}>
          <Text style={[styles.cellLabel, { color: c.foreground, opacity: 0.6 }]}>Yoga (Soli-Lunar)</Text>
          <Text style={[styles.cellValue, { color: c.foreground }]}>{yoga}</Text>
          <Text style={[styles.cellSub, { color: c.foreground, opacity: 0.4 }]}>Union #{yogaNum}/27</Text>
        </View>

        <View style={[styles.gridCell, { backgroundColor: c.surfaceMuted, borderColor: c.border }]}>
          <Text style={[styles.cellLabel, { color: c.foreground, opacity: 0.6 }]}>Current Hora (Hour)</Text>
          <Text style={[styles.cellValue, { color: c.primary }]}>{currentHora}</Text>
          <Text style={[styles.cellSub, { color: c.foreground, opacity: 0.4 }]}>
            {formatTime(horaStart)} - {formatTime(horaEnd)}
          </Text>
        </View>
      </View>
    </View>
  );
}

const getStyles = (c: any) =>
  StyleSheet.create({
    card: {
      borderRadius: 12,
      borderWidth: 1,
      padding: 16,
      marginVertical: 8,
    },
    header: {
      marginBottom: 12,
    },
    tag: {
      fontSize: 10,
      fontWeight: "600",
      letterSpacing: 1,
    },
    title: {
      fontSize: 18,
      fontWeight: "bold",
      marginTop: 4,
      fontFamily: Platform.OS === "ios" ? "Georgia" : "serif",
    },
    grid: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      gap: 10,
    },
    gridCell: {
      width: "48%",
      borderRadius: 8,
      borderWidth: 1,
      padding: 10,
      minHeight: 85,
      justifyContent: "space-between",
    },
    cellLabel: {
      fontSize: 10,
      fontWeight: "500",
    },
    cellValue: {
      fontSize: 14,
      fontWeight: "bold",
      marginVertical: 4,
      fontFamily: Platform.OS === "ios" ? "Georgia" : "serif",
    },
    cellSub: {
      fontSize: 9,
    },
  });
