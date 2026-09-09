import React from "react";
import { StyleSheet, Text, View, Platform } from "react-native";
import { useTheme } from "@/lib/theme";

export interface EnergyBarometersNativeProps {
  focus: number;
  creativity: number;
  serenity: number;
  vitality: number;
}

export function EnergyBarometersNative({ focus, creativity, serenity, vitality }: EnergyBarometersNativeProps) {
  const { theme } = useTheme();
  const c = theme.colors;
  const styles = getStyles(c);

  const gauges = [
    { label: "Focus & Discipline (Saturn)", value: focus, color: "#d97706", desc: "Your analytical and work concentration potential." },
    { label: "Creativity & Expressiveness (Mercury)", value: creativity, color: "#10b981", desc: "Mental quickness and conversational fluidity." },
    { label: "Serenity & Harmony (Venus)", value: serenity, color: "#ec4899", desc: "Emotional calm, aesthetic appreciation, and relational flow." },
    { label: "Vitality & Drive (Mars/Sun)", value: vitality, color: "#ef4444", desc: "Physical energy weather and inner solar power." },
  ];

  return (
    <View style={[styles.card, { borderColor: c.border, backgroundColor: c.surface }]}>
      <View style={styles.header}>
        <Text style={[styles.tag, { color: c.foreground, opacity: 0.6 }]}>ASTROLOGICAL INFLUENCES</Text>
        <Text style={[styles.title, { color: c.foreground }]}>Energy Barometers</Text>
        <Text style={[styles.subText, { color: c.foreground, opacity: 0.6 }]}>
          Dynamic energy weather computed from current transit aspects to your natal chart.
        </Text>
      </View>

      <View style={styles.list}>
        {gauges.map((g) => (
          <View key={g.label} style={[styles.gaugeCell, { backgroundColor: c.surfaceMuted, borderColor: c.border }]}>
            <View style={styles.row}>
              <Text style={[styles.gaugeLabel, { color: c.foreground }]}>{g.label}</Text>
              <Text style={[styles.gaugeValue, { color: c.primary }]}>{g.value}%</Text>
            </View>

            <View style={[styles.barBg, { backgroundColor: c.surface }]}>
              <View style={[styles.barFill, { width: `${g.value}%`, backgroundColor: g.color }]} />
            </View>

            <Text style={[styles.desc, { color: c.foreground, opacity: 0.5 }]}>
              {g.desc}
            </Text>
          </View>
        ))}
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
      marginBottom: 16,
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
    subText: {
      fontSize: 11,
      marginTop: 4,
      lineHeight: 15,
    },
    list: {
      gap: 12,
    },
    gaugeCell: {
      borderRadius: 8,
      borderWidth: 1,
      padding: 12,
    },
    row: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 8,
    },
    gaugeLabel: {
      fontSize: 12,
      fontWeight: "600",
    },
    gaugeValue: {
      fontSize: 13,
      fontWeight: "bold",
    },
    barBg: {
      height: 8,
      width: "100%",
      borderRadius: 4,
      overflow: "hidden",
      marginBottom: 6,
    },
    barFill: {
      height: "100%",
      borderRadius: 4,
    },
    desc: {
      fontSize: 10,
      lineHeight: 13,
    },
  });
