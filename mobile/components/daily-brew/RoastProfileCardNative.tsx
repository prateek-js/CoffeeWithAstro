import { StyleSheet, Text, View } from "react-native";

import { useTheme } from "@/lib/theme";

/**
 * Native hero card for the Daily Brew screen (Task 39) — the React Native
 * port of `frontend/components/daily-brew/RoastProfileCard.tsx` (Task 29):
 * the roast archetype, flavor-note chips, and the Sun/Moon/dasha facts the
 * profile was derived from. All colors come from the active theme so the
 * card re-themes with the 4-theme switcher without any change here.
 */
export interface RoastProfileCardNativeProps {
  sunSign: string;
  roastArchetype: string;
  flavorNotes: string[];
  moonSign: string;
  energyWeather: string;
  planetaryGovernor: string;
  mahadashaLord: string;
  antardashaLord: string;
}

export function RoastProfileCardNative({
  sunSign,
  roastArchetype,
  flavorNotes,
  moonSign,
  energyWeather,
  planetaryGovernor,
  mahadashaLord,
  antardashaLord,
}: RoastProfileCardNativeProps) {
  const c = useTheme().theme.colors;

  return (
    <View
      style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}
      testID="roast-profile-card"
    >
      <View>
        <Text style={styles.eyebrow}>Today&apos;s roast for your {sunSign} Sun</Text>
        <Text style={[styles.archetype, { color: c.foreground }]} testID="roast-archetype">
          {roastArchetype}
        </Text>
      </View>

      {flavorNotes.length > 0 && (
        <View style={styles.notesRow}>
          {flavorNotes.map((note) => (
            <View
              key={note}
              style={[
                styles.note,
                { backgroundColor: c.surfaceMuted, borderColor: c.border },
              ]}
              testID="flavor-note"
            >
              <Text style={[styles.noteText, { color: c.foreground }]}>{note}</Text>
            </View>
          ))}
        </View>
      )}

      <View style={styles.factsGrid}>
        <View style={styles.fact}>
          <Text style={styles.factLabel}>Moon weather</Text>
          <Text style={[styles.factValue, { color: c.foreground }]} testID="energy-weather">
            <Text style={styles.factEmphasis}>{moonSign} Moon</Text> — {energyWeather}
          </Text>
        </View>
        <View style={styles.fact}>
          <Text style={styles.factLabel}>Planetary governor</Text>
          <Text style={[styles.factValue, { color: c.foreground }]} testID="planetary-governor">
            {planetaryGovernor}{" "}
            <Text style={styles.factSub}>
              ({mahadashaLord} Mahadasha / {antardashaLord} Antardasha)
            </Text>
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 14,
  },
  eyebrow: {
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    opacity: 0.6,
  },
  archetype: { fontSize: 22, fontWeight: "600", marginTop: 4 },
  notesRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  note: {
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  noteText: { fontSize: 12 },
  factsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 14 },
  fact: { flexBasis: "45%", flexGrow: 1, gap: 4 },
  factLabel: { fontSize: 12, opacity: 0.6 },
  factValue: { fontSize: 14, flex: 1 },
  factEmphasis: { fontWeight: "600" },
  factSub: { opacity: 0.6, fontSize: 13 },
});
