import { FeatureGateNative } from "@/components/feature-flags/FeatureGateNative";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { listKundlis, postSynastry, type Kundli, type SynastryData } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { DualBlendNative } from "@/components/synastry/DualBlendNative";
import { GunaBreakdownNative } from "@/components/synastry/GunaBreakdownNative";

/**
 * Synastry screen (Task 39) — the native equivalent of the web Synastry
 * page (`frontend/app/dashboard/kundlis/[id]/synastry`, Task 29). Fetches
 * Task 27's `POST /synastry` (`{kundli_id_a, kundli_id_b}`) directly from
 * FastAPI with the mobile bearer token.
 *
 * Partner selection mirrors Task 29's web behavior
 * (`frontend/components/synastry/PartnerSelector.tsx`): the picker lists
 * only kundlis **owned by the current user** (fetched via `GET /api/kundli`
 * — the same route `listKundlis` already uses for the list screen), with
 * the subject kundli itself excluded, since a chart can't be compared
 * with itself.
 */
function SynastryScreenContent() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useAuth();
  const { theme } = useTheme();
  const router = useRouter();

  const c = theme.colors;

  const [kundlis, setKundlis] = useState<Kundli[]>([]);
  const [partnerId, setPartnerId] = useState("");
  const [result, setResult] = useState<SynastryData | null>(null);
  const [loadingPartners, setLoadingPartners] = useState(true);
  const [computing, setComputing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const styles = getStyles(c);

  // Partner options = the user's own kundlis (web parity), subject excluded.
  useEffect(() => {
    (async () => {
      if (!token) return;
      try {
        const all = await listKundlis(token);
        setKundlis(all.filter((k) => k.id !== id));
      } catch {
        setError("Failed to load your kundlis for the partner selector.");
      } finally {
        setLoadingPartners(false);
      }
    })();
  }, [token, id]);

  const onCompute = useCallback(async () => {
    if (!token || !id || !partnerId) return;
    setComputing(true);
    setError(null);
    try {
      setResult(await postSynastry(token, id, partnerId));
    } catch (err) {
      setResult(null);
      const status = err instanceof Error && "status" in err ? (err as { status: number }).status : 0;
      setError(
        status === 403
          ? "You do not have access to one of these kundlis."
          : status === 404
            ? "Kundli not found."
            : "Failed to compute compatibility. Please try again.",
      );
    } finally {
      setComputing(false);
    }
  }, [token, id, partnerId]);

  const partnerName = (kundliId: string): string =>
    kundlis.find((k) => k.id === kundliId)?.name ?? kundliId;

  return (
    <ScrollView contentContainerStyle={styles.container} style={{ backgroundColor: c.background }}>
      <TouchableOpacity onPress={() => router.back()} testID="synastry-back">
        <Text style={[styles.backLink, { color: c.primary }]}>← Back to kundli</Text>
      </TouchableOpacity>

      {loadingPartners ? (
        <ActivityIndicator color={c.primary} />
      ) : (
        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Text style={[styles.label, { color: c.foreground }]}>Compare with</Text>
          <View style={[styles.selectBox, { borderColor: c.border }]}>
            {kundlis.map((k) => (
              <TouchableOpacity
                key={k.id}
                style={[styles.option, partnerId === k.id && styles.optionActive]}
                onPress={() => setPartnerId(k.id)}
                testID={`partner-option-${k.id}`}
              >
                <Text
                  style={{
                    color: partnerId === k.id ? c.primaryForeground : c.foreground,
                    fontSize: 14,
                  }}
                >
                  {k.name}
                </Text>
              </TouchableOpacity>
            ))}
            {kundlis.length === 0 && (
              <Text style={[styles.emptyPartners, { color: c.foreground }]}>
                No other kundlis to compare with. Create another kundli first.
              </Text>
            )}
          </View>

          <TouchableOpacity
            style={[styles.button, { backgroundColor: c.primary }, (!partnerId || computing) && styles.buttonDisabled]}
            onPress={onCompute}
            disabled={!partnerId || computing}
            testID="synastry-submit"
          >
            <Text style={[styles.buttonText, { color: c.primaryForeground }]}>
              {computing ? "Computing…" : "Compute compatibility"}
            </Text>
          </TouchableOpacity>

          {error && <Text style={styles.error}>{error}</Text>}
        </View>
      )}

      {result && !computing && (
        <View style={styles.content}>
          <GunaBreakdownNative
            breakdown={result.breakdown}
            totalScore={result.total_score}
            maxScore={result.max_score}
            percentage={result.percentage}
            moonA={result.moon_a}
            moonB={result.moon_b}
          />
          {result.dual_blend && (
            <DualBlendNative
              blend={result.dual_blend}
              nameA={partnerName(result.kundli_id_a)}
              nameB={partnerName(result.kundli_id_b)}
            />
          )}
          <Text style={[styles.pairLine, { color: c.foreground }]} testID="synastry-pair">
            {partnerName(result.kundli_id_a)} × {partnerName(result.kundli_id_b)}
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const getStyles = (c: ReturnType<typeof useTheme>["theme"]["colors"]) =>
  StyleSheet.create({
    container: { padding: 16, gap: 16 },
    backLink: { fontSize: 14, fontWeight: "500" },
    card: {
      padding: 14,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      gap: 10,
    },
    label: { fontSize: 13, fontWeight: "500" },
    selectBox: {
      borderRadius: 8,
      borderWidth: StyleSheet.hairlineWidth,
      overflow: "hidden",
    },
    option: { paddingHorizontal: 12, paddingVertical: 10 },
    optionActive: { backgroundColor: c.surfaceMuted },
    emptyPartners: { fontSize: 13, opacity: 0.6, padding: 12 },
    button: {
      paddingVertical: 12,
      borderRadius: 8,
      alignItems: "center",
      marginTop: 4,
    },
    buttonDisabled: { opacity: 0.5 },
    buttonText: { fontWeight: "600", fontSize: 15 },
    error: { color: c.danger, fontSize: 13 },
    content: { gap: 12 },
    pairLine: { fontSize: 13, opacity: 0.7, textAlign: "center" },
  });

export default function SynastryScreen() {
  return (
    <FeatureGateNative feature="synastry" title="Synastry" whenHidden="notice">
      <SynastryScreenContent />
    </FeatureGateNative>
  );
}
