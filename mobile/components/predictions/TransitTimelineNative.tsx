import { StyleSheet, Text, View } from "react-native";

import { useTheme } from "@/lib/theme";

/**
 * Transit timeline for the Prediction Engine screen (Task 39) — the React
 * Native port of `frontend/components/predictions/TransitTimeline.tsx`
 * (Task 33): renders the REAL ingress list returned by the backend's
 * deterministic ephemeris scan (`find_upcoming_ingresses`) — planet,
 * from-sign, to-sign, and date for each event. No transit data is
 * hardcoded here; an empty window simply renders the empty-state copy the
 * backend contract implies.
 */
export interface TransitTimelineNativeProps {
  ingresses: {
    planet: string;
    from_sign: string;
    to_sign: string;
    date: string;
  }[];
}

export function TransitTimelineNative({ ingresses }: TransitTimelineNativeProps) {
  const c = useTheme().theme.colors;

  if (ingresses.length === 0) {
    return (
      <Text style={[styles.empty, { color: c.foreground }]} testID="transit-timeline-empty">
        No major sign ingresses (Jupiter, Saturn, Rahu, Ketu) in the next 12 months.
      </Text>
    );
  }

  return (
    <View style={styles.list} testID="transit-timeline">
      {ingresses.map((event, index) => (
        <View
          key={`${event.planet}-${event.date}-${index}`}
          style={[styles.row, { backgroundColor: c.surface, borderColor: c.border }]}
          testID="transit-event"
        >
          <Text style={[styles.eventText, { color: c.foreground }]}>
            <Text style={styles.planet}>{event.planet}</Text>
            <Text style={styles.signs}>
              {" "}
              {event.from_sign} → {event.to_sign}
            </Text>
          </Text>
          <Text style={[styles.date, { color: c.foreground }]}>{event.date}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  row: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  eventText: { fontSize: 14, flex: 1 },
  planet: { fontWeight: "600" },
  signs: { opacity: 0.7 },
  date: { fontSize: 13, opacity: 0.6, flexShrink: 0 },
  empty: { fontSize: 14, opacity: 0.6 },
});
