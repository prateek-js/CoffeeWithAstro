import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { ExportDossierModalNative } from "@/components/chrome/ExportDossierModalNative";
import { deleteKundli, getKundli, type Kundli } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { FeatureKey } from "@/lib/feature-flags";
import { useFeatureAccess } from "@/lib/feature-flags-context";
import { useTheme } from "@/lib/theme";

/**
 * Kundli detail screen (Task 22; reskinned in Task 39 with theme tokens —
 * surfaces use `surface`/`border`, actions use `primary`, destructive uses
 * `danger`, all following the web reskin's role mapping). View a single
 * kundli and navigate to its chart, run-rules, AI assistant, and the three
 * new Task 39 feature screens (Daily Brew, Synastry, Predictions).
 */
export default function KundliDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useAuth();
  const { theme } = useTheme();
  const router = useRouter();
  const featureAccess = useFeatureAccess();

  const c = theme.colors;

  const [kundli, setKundli] = useState<Kundli | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  const styles = getStyles(c);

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
      <View style={[styles.center, { backgroundColor: c.background }]}>
        <ActivityIndicator color={c.primary} />
      </View>
    );
  }

  if (error || !kundli) {
    return (
      <View style={[styles.center, { backgroundColor: c.background }]}>
        <Text style={styles.error}>{error ?? "Kundli not found."}</Text>
      </View>
    );
  }

  const links: { label: string; route: Href; testID: string; feature?: FeatureKey }[] = [
    {
      label: "View Birth Chart",
      route: `/(tabs)/kundlis/${kundli.id}/chart`,
      testID: "view-chart-button",
    },
    {
      label: "Run Rules",
      route: `/(tabs)/kundlis/${kundli.id}/run-rules`,
      testID: "run-rules-link",
      feature: "rule_engine",
    },
    {
      label: "Daily Brew",
      route: `/(tabs)/kundlis/${kundli.id}/daily-brew`,
      testID: "daily-brew-link",
      feature: "daily_brew",
    },
    {
      label: "Synastry",
      route: `/(tabs)/kundlis/${kundli.id}/synastry`,
      testID: "synastry-link",
      feature: "synastry",
    },
    {
      label: "Predictions",
      route: `/(tabs)/kundlis/${kundli.id}/predictions`,
      testID: "predictions-link",
      feature: "predictions",
    },
    {
      label: "Ask AI Assistant",
      route: `/(tabs)/kundlis/${kundli.id}/ai-chat`,
      testID: "ai-chat-link",
      feature: "ai_assistant",
    },
    {
      label: "Coffee Cup Reader",
      route: `/(tabs)/kundlis/${kundli.id}/coffee-reader`,
      testID: "coffee-reader-link",
      feature: "coffee_reader",
    },
  ];

  return (
    <View style={[styles.container, { backgroundColor: c.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.name}>{kundli.name}</Text>
        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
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
        </View>

        {/* TASK-039: entries for hidden (or still-loading) features are dropped;
            locked/disabled ones stay so the destination can explain why. */}
        {links
          .filter(({ feature }) => !feature || (featureAccess[feature] !== "hidden" && featureAccess[feature] !== "pending"))
          .map(({ label, route, testID }) => (
          <TouchableOpacity
            key={testID}
            style={styles.button}
            onPress={() => router.push(route)}
            testID={testID}
          >
            <Text style={styles.buttonText}>{label}</Text>
          </TouchableOpacity>
        ))}

        {/* Export Dossier entry (Task 40 fix) — mirrors web's
            `ExportDossierButton` placement on the kundli detail page. */}
        <TouchableOpacity
          style={styles.button}
          onPress={() => setExportOpen(true)}
          testID="export-dossier-button"
        >
          <Text style={styles.buttonText}>Export Dossier</Text>
        </TouchableOpacity>
        <ExportDossierModalNative
          kundliId={kundli.id}
          isOpen={exportOpen}
          onClose={() => setExportOpen(false)}
        />

        <TouchableOpacity
          style={[styles.button, styles.deleteButton]}
          onPress={onDelete}
          disabled={deleting}
          testID="delete-kundli-button"
        >
          <Text style={styles.buttonText}>{deleting ? "Deleting…" : "Delete Kundli"}</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const getStyles = (c: ReturnType<typeof useTheme>["theme"]["colors"]) =>
  StyleSheet.create({
    container: { flex: 1 },
    content: { padding: 16, gap: 12 },
    center: { flex: 1, alignItems: "center", justifyContent: "center" },
    name: { fontSize: 22, fontWeight: "700", color: c.foreground },
    card: {
      padding: 14,
      borderRadius: 10,
      borderWidth: StyleSheet.hairlineWidth,
      gap: 10,
    },
    field: { gap: 2 },
    label: { fontSize: 12, color: c.foreground, opacity: 0.6 },
    value: { fontSize: 16, color: c.foreground },
    error: { color: c.danger },
    button: {
      backgroundColor: c.primary,
      paddingVertical: 12,
      borderRadius: 8,
      alignItems: "center",
    },
    deleteButton: { backgroundColor: c.danger },
    buttonText: { color: c.primaryForeground, fontWeight: "600", fontSize: 15 },
  });
