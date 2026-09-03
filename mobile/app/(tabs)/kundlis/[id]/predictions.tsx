import { useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { isQuotaExhausted, postPrediction, type PredictionData } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { UpgradePrompt } from "@/components/subscription/UpgradePrompt";
import { TransitTimelineNative } from "@/components/predictions/TransitTimelineNative";

/**
 * Prediction Engine screen (Task 39) — the native equivalent of the web
 * Prediction Engine page (`frontend/app/dashboard/kundlis/[id]/predictions`,
 * Task 33) and its `PredictionView` orchestrator. Fetches Task 33's
 * `POST /prediction` (category + optional question) directly from FastAPI
 * with the mobile bearer token, and renders the real ingress timeline plus
 * the AI narrative and highlights.
 *
 * A 402 `quota_exhausted` response opens Task 23's `UpgradePrompt` (the
 * mobile counterpart of web's `TokenPurchaseModal`) instead of surfacing a
 * generic error — matching the web quota-handling pattern.
 */
export default function PredictionsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useAuth();
  const { theme } = useTheme();

  const c = theme.colors;

  const [category, setCategory] = useState<string>(PREDICTION_CATEGORIES[0]);
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<PredictionData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quotaExhausted, setQuotaExhausted] = useState(false);

  const styles = getStyles(c);

  const getPrediction = useCallback(
    async (nextCategory: string, nextQuestion?: string) => {
      if (!token || !id) return;
      setLoading(true);
      setError(null);
      // Reset on each attempt so the upgrade prompt doesn't stick after a
      // later successful fetch (e.g. quota replenished by a purchase).
      setQuotaExhausted(false);
      try {
        setResult(await postPrediction(token, id, nextCategory, nextQuestion));
      } catch (err) {
        setResult(null);
        if (isQuotaExhausted(err)) {
          // Quota is gone — show the upgrade flow instead of erroring,
          // mirroring web's TokenPurchaseModal behavior.
          setQuotaExhausted(true);
        } else {
          setError("Failed to get a prediction. Please try again.");
        }
      } finally {
        setLoading(false);
      }
    },
    [token, id],
  );

  const onSubmit = useCallback(() => {
    if (loading) return;
    void getPrediction(category, question);
  }, [loading, category, question, getPrediction]);

  return (
    <ScrollView contentContainerStyle={styles.container} style={{ backgroundColor: c.background }}>
      {quotaExhausted && (
        <UpgradePrompt
          title="AI quota exhausted"
          message="You've used all your free AI questions and token balance. Buy more tokens to keep getting AI narratives."
          testID="predictions-upgrade-prompt"
        />
      )}

      <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
        <Text style={[styles.label, { color: c.foreground }]}>Category</Text>
        <View style={styles.categoryRow}>
          {PREDICTION_CATEGORIES.map((option) => (
            <TouchableOpacity
              key={option}
              onPress={() => setCategory(option)}
              style={[
                styles.categoryPill,
                { borderColor: c.border },
                category === option && { backgroundColor: c.primary, borderColor: c.primary },
              ]}
              testID={`prediction-category-${option}`}
            >
              <Text
                style={{
                  color: category === option ? c.primaryForeground : c.foreground,
                  fontSize: 13,
                  fontWeight: "500",
                  textTransform: "capitalize",
                }}
              >
                {option}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={[styles.label, { color: c.foreground }]}>
          Question <Text style={styles.optional}>(optional)</Text>
        </Text>
        <TextInput
          value={question}
          onChangeText={setQuestion}
          maxLength={2000}
          placeholder="e.g. Should I change jobs this year?"
          placeholderTextColor={`${c.foreground}66`}
          style={[
            styles.input,
            { backgroundColor: c.background, borderColor: c.border, color: c.foreground },
          ]}
          testID="prediction-question-input"
        />

        <TouchableOpacity
          style={[styles.button, { backgroundColor: c.accent }, loading && styles.buttonDisabled]}
          onPress={onSubmit}
          disabled={loading}
          testID="prediction-submit"
        >
          <Text style={[styles.buttonText, { color: c.primaryForeground }]}>
            {loading ? "Consulting the stars…" : "Get prediction"}
          </Text>
        </TouchableOpacity>

        {error && <Text style={styles.error}>{error}</Text>}
      </View>

      {loading && !result && <ActivityIndicator color={c.primary} style={styles.spinner} />}

      {result && !loading && (
        <View style={styles.content}>
          <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
            <Text style={[styles.cardTitle, { color: c.foreground }]}>Transit timeline</Text>
            <Text style={[styles.timelineSub, { color: c.foreground }]}>
              Real sign ingresses for Jupiter, Saturn, Rahu and Ketu over the next 12 months.
            </Text>
            <TransitTimelineNative ingresses={result.ingresses} />
          </View>

          <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]} testID="prediction-narrative">
            <Text style={[styles.cardTitle, { color: c.foreground }]}>
              {result.category.charAt(0).toUpperCase() + result.category.slice(1)} reading
            </Text>
            <Text
              style={styles.engineBadge}
              testID="prediction-engine-badge"
            >
              {result.engine === "premium_thinking"
                ? "Premium — Deep Thinking analysis"
                : "Free — Instant analysis"}
            </Text>
            <Text style={[styles.narrative, { color: c.foreground }]}>{result.narrative}</Text>

            {result.highlights.length > 0 && (
              <View style={styles.highlights}>
                {result.highlights.map((highlight) => (
                  <Text key={highlight} style={[styles.highlight, { color: c.foreground }]}>
                    • {highlight}
                  </Text>
                ))}
              </View>
            )}

            <Text style={styles.quotaText}>
              {result.free_questions_remaining} free questions remaining · {result.token_balance} tokens
            </Text>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const PREDICTION_CATEGORIES = [
  "career",
  "relationships",
  "health",
  "finances",
  "spirituality",
] as const;

const getStyles = (c: ReturnType<typeof useTheme>["theme"]["colors"]) =>
  StyleSheet.create({
    container: { padding: 16, gap: 16 },
    card: {
      padding: 14,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      gap: 8,
    },
    label: { fontSize: 13, fontWeight: "500" },
    cardTitle: { fontSize: 16, fontWeight: "600" },
    engineBadge: {
      fontSize: 12,
      opacity: 0.7,
      backgroundColor: c.surfaceMuted,
      alignSelf: "flex-start",
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
      overflow: "hidden",
    },
    optional: { opacity: 0.6, fontWeight: "400" },
    categoryRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    categoryPill: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
      borderWidth: StyleSheet.hairlineWidth,
    },
    input: {
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 14,
    },
    button: {
      paddingVertical: 12,
      borderRadius: 8,
      alignItems: "center",
      marginTop: 4,
    },
    buttonDisabled: { opacity: 0.5 },
    buttonText: { fontWeight: "600", fontSize: 15 },
    error: { color: c.danger, fontSize: 13 },
    spinner: { marginTop: 8 },
    content: { gap: 16 },
    timelineSub: { fontSize: 12, opacity: 0.6 },
    narrative: { fontSize: 14, lineHeight: 20 },
    highlights: { gap: 4, marginTop: 4 },
    highlight: { fontSize: 13 },
    quotaText: { fontSize: 12, opacity: 0.6, marginTop: 4 },
  });
