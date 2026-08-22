import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { deleteKundli, getKundli, type Kundli } from "@/lib/api";
import { useAuth } from "@/lib/auth";

/** Kundli detail screen (Task 22): view a single kundli and navigate to its chart. */
export default function KundliDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useAuth();
  const router = useRouter();

  const [kundli, setKundli] = useState<Kundli | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    if (!token || !id) return;
    setError(null);
    try {
      setKundli(await getKundli(token, id));
    } catch {
      setError("Failed to load this kundli.");
    }
  }, [token, id]);

  useEffect(() => {
    // Wrapped in an inner async IIFE (rather than calling `load()` directly)
    // so `setLoading` isn't invoked synchronously from within the effect
    // body via a function reference — matches the pattern used in
    // `kundlis/index.tsx` and satisfies `react-hooks/set-state-in-effect`.
    (async () => {
      setLoading(true);
      await load();
      setLoading(false);
    })();
  }, [load]);

  const onDelete = () => {
    Alert.alert("Delete kundli?", "This cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          if (!token || !id) return;
          setDeleting(true);
          try {
            await deleteKundli(token, id);
            router.back();
          } catch {
            setError("Failed to delete this kundli.");
          } finally {
            setDeleting(false);
          }
        },
      },
    ]);
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }

  if (error || !kundli) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error ?? "Kundli not found."}</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.name}>{kundli.name}</Text>
      <View style={styles.field}>
        <Text style={styles.label}>Date of birth</Text>
        <Text style={styles.value}>{kundli.dateOfBirth.slice(0, 10)}</Text>
      </View>
      <View style={styles.field}>
        <Text style={styles.label}>Time of birth</Text>
        <Text style={styles.value}>{kundli.timeOfBirth}</Text>
      </View>
      <View style={styles.field}>
        <Text style={styles.label}>Place of birth</Text>
        <Text style={styles.value}>{kundli.placeOfBirth}</Text>
      </View>

      <TouchableOpacity
        style={styles.button}
        onPress={() => router.push(`/(tabs)/kundlis/${kundli.id}/chart`)}
        testID="view-chart-button"
      >
        <Text style={styles.buttonText}>View Birth Chart</Text>
      </TouchableOpacity>

      {/* Task 23: discoverability links into the new run-rules/results and
          AI-chat screens — without these, a user would have to type the
          route directly. Mirrors the precedent Task 16 set on web for the
          analogous gap (`frontend/app/dashboard/kundlis/[id]/page.tsx`'s
          "Run Rules" link). */}
      <TouchableOpacity
        style={styles.button}
        onPress={() => router.push(`/(tabs)/kundlis/${kundli.id}/run-rules`)}
        testID="run-rules-link"
      >
        <Text style={styles.buttonText}>Run Rules</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.button}
        onPress={() => router.push(`/(tabs)/kundlis/${kundli.id}/ai-chat`)}
        testID="ai-chat-link"
      >
        <Text style={styles.buttonText}>Ask AI Assistant</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.button, styles.deleteButton]}
        onPress={onDelete}
        disabled={deleting}
        testID="delete-kundli-button"
      >
        <Text style={styles.buttonText}>{deleting ? "Deleting…" : "Delete Kundli"}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, gap: 16 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  name: { fontSize: 22, fontWeight: "700" },
  field: { gap: 4 },
  label: { fontSize: 12, opacity: 0.6 },
  value: { fontSize: 16 },
  error: { color: "#dc2626" },
  button: {
    backgroundColor: "#208AEF",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 8,
  },
  deleteButton: { backgroundColor: "#dc2626" },
  buttonText: { color: "#fff", fontWeight: "600", fontSize: 15 },
});
