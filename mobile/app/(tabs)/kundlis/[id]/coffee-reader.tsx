import { FeatureGateNative } from "@/components/feature-flags/FeatureGateNative";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { ImageCaptureNative, type CapturedImage } from "@/components/coffee/ImageCaptureNative";
import { UpgradePrompt } from "@/components/subscription/UpgradePrompt";
import { isQuotaExhausted, postCoffeeReading, type CoffeeReadingData } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";

// Tasseography cup zones — mirrors the web CoffeeReadingResult.tsx zone
// labels; keep both in sync.
const ZONES = ["Rim", "Body", "Base"] as const;

const ZONE_LABELS: Record<(typeof ZONES)[number], string> = {
  Rim: "Rim Zone — Near Future & External Influences",
  Body: "Body Zone — Present Actions & Active Transitions",
  Base: "Base Zone — Distant Future & Root Foundations",
};

/**
 * Coffee Cup Reader screen (Task 40) — the native equivalent of the web
 * Coffee Cup Reader page (Task 35). Captures or picks a photo of a used
 * coffee cup via `ImageCaptureNative` (expo-image-picker), uploads it as
 * multipart to Task 34's `POST /coffee-reading` **directly on FastAPI**
 * (same mobile bearer token as every other Task 39 screen), and renders
 * the vision model's symbol list + summary.
 *
 * The image lives only in component state (a local picker URI) and in the
 * multipart request body — it is never persisted on device or server
 * (the backend router documents and enforces the same guarantee).
 *
 * Quota/ownership handling mirrors the Predictions screen: 402
 * `quota_exhausted` → `UpgradePrompt`; 403/404 → friendly error text.
 */
function CoffeeReaderScreenContent() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useAuth();
  const { theme } = useTheme();
  const c = theme.colors;

  const [image, setImage] = useState<CapturedImage | null>(null);
  const [reading, setReading] = useState<CoffeeReadingData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quotaExhausted, setQuotaExhausted] = useState(false);

  const styles = getStyles(c);

  const getReading = useCallback(async () => {
    if (!token || !id || !image) return;
    setLoading(true);
    setError(null);
    // Reset on each attempt so the prompt doesn't stick after a later
    // successful fetch (e.g. tokens purchased mid-session).
    setQuotaExhausted(false);
    try {
      setReading(await postCoffeeReading(token, id, image.uri, image.mimeType, image.fileName));
    } catch (err) {
      setReading(null);
      if (isQuotaExhausted(err)) {
        setQuotaExhausted(true);
      } else if (err instanceof Error && "status" in err) {
        const status = (err as { status: number }).status;
        setError(
          status === 422
            ? "That image isn't readable — please use a JPEG or PNG photo under 5MB."
            : status === 403
              ? "You do not have access to this kundli."
              : status === 404
                ? "Kundli not found."
                : "The reading failed. Please try again.",
        );
      } else {
        setError("The reading failed. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  }, [token, id, image]);

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      style={{ backgroundColor: c.background }}
      testID="coffee-reader-screen"
    >
      {quotaExhausted && (
        <UpgradePrompt
          title="AI quota exhausted"
          message="You've used all your free AI questions and token balance. Buy more tokens to keep reading your cups."
          testID="coffee-reader-upgrade-prompt"
        />
      )}

      <Text style={[styles.title, { color: c.foreground }]}>Coffee Cup Reader</Text>
      <Text style={[styles.subtitle, { color: c.foreground }]}>
        Photograph the residue inside your finished cup, and the tasseography reader will find
        your symbols.
      </Text>

      <ImageCaptureNative onImage={setImage} disabled={loading} />

      <TouchableOpacity
        style={[
          styles.primaryButton,
          { backgroundColor: c.primary },
          (!image || loading) && styles.buttonDisabled,
        ]}
        onPress={() => {
          void getReading();
        }}
        disabled={!image || loading}
        testID="coffee-reader-submit"
      >
        <Text style={[styles.primaryButtonText, { color: c.primaryForeground }]}>
          {loading ? "Reading your cup…" : "Read my cup"}
        </Text>
      </TouchableOpacity>

      {error && <Text style={[styles.error, { color: c.danger }]}>{error}</Text>}

      {reading && (
        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]} testID="coffee-reading-result">
          <Text style={[styles.sectionHeading, { color: c.foreground }]}>Your symbols</Text>
          {reading.symbols.length === 0 ? (
            <Text style={[styles.body, { color: c.foreground }]}>
              No distinct symbols were detected in this photo — try a clearer shot of the
              cup&apos;s interior.
            </Text>
          ) : (
            ZONES.map((zone) => {
              // Symbols without a zone (older cached responses) default to
              // Body, matching the backend's _parse_reading and the web
              // CoffeeReadingResult grouping.
              const zoneSymbols = reading.symbols.filter(
                (entry) => (entry.zone || "Body") === zone,
              );
              if (zoneSymbols.length === 0) return null;
              return (
                <View key={zone} style={styles.zoneSection} testID={`coffee-zone-${zone}`}>
                  <Text style={[styles.zoneHeading, { color: c.accent }]}>
                    {ZONE_LABELS[zone]}
                  </Text>
                  {zoneSymbols.map((entry, index) => (
                    <View key={`${entry.symbol}-${index}`} style={styles.symbolRow}>
                      <Text style={[styles.symbolName, { color: c.primary }]}>{entry.symbol}</Text>
                      <Text style={[styles.body, { color: c.foreground }]}>{entry.meaning}</Text>
                    </View>
                  ))}
                </View>
              );
            })
          )}
          <Text style={[styles.sectionHeading, { color: c.foreground }]}>Summary</Text>
          <Text style={[styles.body, { color: c.foreground }]} testID="coffee-reading-summary">
            {reading.summary}
          </Text>
          <Text style={[styles.quotaNote, { color: c.foreground }]}>
            {reading.free_questions_remaining} free questions left · {reading.token_balance} tokens
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const getStyles = (c: ReturnType<typeof useTheme>["theme"]["colors"]) =>
  StyleSheet.create({
    container: { padding: 16, gap: 14 },
    title: { fontSize: 22, fontWeight: "700" },
    subtitle: { fontSize: 13, opacity: 0.7 },
    primaryButton: {
      paddingVertical: 12,
      borderRadius: 10,
      alignItems: "center",
    },
    buttonDisabled: { opacity: 0.5 },
    primaryButtonText: { fontWeight: "600", fontSize: 15 },
    error: { fontSize: 13 },
    card: {
      padding: 14,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      gap: 10,
    },
    sectionHeading: { fontSize: 15, fontWeight: "700", marginTop: 4 },
    zoneSection: { gap: 4 },
    zoneHeading: {
      fontSize: 11,
      fontWeight: "600",
      textTransform: "uppercase",
      letterSpacing: 1,
    },
    symbolRow: { gap: 2 },
    symbolName: { fontSize: 14, fontWeight: "700", textTransform: "capitalize" },
    body: { fontSize: 14, lineHeight: 20 },
    quotaNote: { fontSize: 12, opacity: 0.6, marginTop: 4 },
  });

export default function CoffeeReaderScreen() {
  return (
    <FeatureGateNative feature="coffee_reader" title="Coffee Cup Reader" whenHidden="notice">
      <CoffeeReaderScreenContent />
    </FeatureGateNative>
  );
}
