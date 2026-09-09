import { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { useTheme } from "@/lib/theme";

/**
 * Transit timeline for the Prediction Engine screen (Task 39) — the React
 * Native port of `frontend/components/predictions/TransitTimeline.tsx`
 * (Task 33): renders the REAL ingress list returned by the backend's
 * deterministic ephemeris scan (`find_upcoming_ingresses`) — planet,
 * from-sign, to-sign, and date for each event. No transit data is
 * hardcoded here; an empty window simply renders the empty-state copy the
 * backend contract implies.
 *
 * TASK-005: filter tabs (All / Career / Relationships / Health) narrow the
 * list client-side using each event's `category` — no extra round trip.
 */
export interface TransitTimelineNativeProps {
  ingresses: {
    planet: string;
    from_sign: string;
    to_sign: string;
    date: string;
    category: string;
  }[];
}

const TRANSIT_FILTERS = ["all", "career", "relationships", "health"] as const;

export function TransitTimelineNative({ ingresses }: TransitTimelineNativeProps) {
  const c = useTheme().theme.colors;
  const [filter, setFilter] = useState<string>("all");

  const filtered =
    filter === "all"
      ? ingresses
      : ingresses.filter((event) => event.category === filter);

  return (
    <View style={styles.root}>
      <View style={styles.filterRow} testID="transit-filter-tabs">
        {TRANSIT_FILTERS.map((option) => {
          const active = filter === option;
          return (
            <TouchableOpacity
              key={option}
              onPress={() => setFilter(option)}
              style={[
                styles.filterPill,
                { borderColor: c.border },
                active && { backgroundColor: c.primary, borderColor: c.primary },
              ]}
              testID={`transit-filter-${option}`}
            >
              <Text
                style={{
                  color: active ? c.primaryForeground : c.foreground,
                  fontSize: 12,
                  fontWeight: "500",
                  textTransform: "capitalize",
                }}
              >
                {option}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {filtered.length === 0 ? (
        <Text style={[styles.empty, { color: c.foreground }]} testID="transit-timeline-empty">
          {filter === "all"
            ? "No major sign ingresses (Jupiter, Saturn, Rahu, Ketu) in the next 12 months."
            : `No ${filter} transits in the next 12 months.`}
        </Text>
      ) : (
        <View style={styles.list} testID="transit-timeline">
          {filtered.map((event, index) => (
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
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12 },
  filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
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
