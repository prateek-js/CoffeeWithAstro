import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { listKundlis, type Kundli } from "@/lib/api";
import { useAuth } from "@/lib/auth";

/**
 * Kundli list screen (Task 22 acceptance criterion: "Kundli list screen
 * shows all kundlis for the authenticated user"). Fetches via
 * `GET /api/kundli` (`frontend/app/api/kundli/route.ts`), which already
 * scopes results to the caller (`where: { userId: session.user.id }`).
 */
export default function KundliListScreen() {
  const { token, user, signOut } = useAuth();
  const router = useRouter();
  const [kundlis, setKundlis] = useState<Kundli[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setError(null);
    try {
      setKundlis(await listKundlis(token));
    } catch {
      setError("Failed to load your kundlis. Please try again.");
    }
  }, [token]);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await load();
      setLoading(false);
    })();
  }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerText}>{user?.email}</Text>
        <TouchableOpacity onPress={signOut} testID="signout-button">
          <Text style={styles.signOut}>Sign out</Text>
        </TouchableOpacity>
      </View>

      {error && <Text style={styles.error}>{error}</Text>}

      <FlatList
        data={kundlis}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={kundlis.length === 0 ? styles.emptyList : undefined}
        ListEmptyComponent={
          <Text style={styles.emptyText}>
            No kundlis yet. Tap &quot;+ New Kundli&quot; to create your first one.
          </Text>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.row}
            onPress={() => router.push(`/(tabs)/kundlis/${item.id}`)}
            testID={`kundli-row-${item.id}`}
          >
            <Text style={styles.rowTitle}>{item.name}</Text>
            <Text style={styles.rowSubtitle}>
              {item.dateOfBirth.slice(0, 10)} · {item.timeOfBirth} · {item.placeOfBirth}
            </Text>
          </TouchableOpacity>
        )}
      />

      <TouchableOpacity
        style={styles.newButton}
        onPress={() => router.push("/(tabs)/kundlis/new")}
        testID="new-kundli-button"
      >
        <Text style={styles.newButtonText}>+ New Kundli</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, gap: 12 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  headerText: { fontSize: 13, opacity: 0.7 },
  signOut: { color: "#dc2626", fontSize: 13, fontWeight: "600" },
  error: { color: "#dc2626", fontSize: 13 },
  row: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(0,0,0,0.1)",
  },
  rowTitle: { fontSize: 16, fontWeight: "600" },
  rowSubtitle: { fontSize: 13, opacity: 0.7, marginTop: 2 },
  emptyList: { flex: 1, alignItems: "center", justifyContent: "center" },
  emptyText: { fontSize: 14, opacity: 0.6, textAlign: "center" },
  newButton: {
    backgroundColor: "#208AEF",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
  },
  newButtonText: { color: "#fff", fontWeight: "600", fontSize: 15 },
});
