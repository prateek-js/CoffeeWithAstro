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

import { getDailyBrew, getPanchang, type DailyBrewData, type PanchangData } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { RoastProfileCardNative } from "@/components/daily-brew/RoastProfileCardNative";
import { PanchangCardNative } from "@/components/daily-brew/PanchangCardNative";
import { EnergyBarometersNative } from "@/components/daily-brew/EnergyBarometersNative";
import { BrewRitualCardNative } from "@/components/daily-brew/BrewRitualCardNative";

/**
 * Daily Brew screen (Task 39) — the native equivalent of the web Daily
 * Brew page (`frontend/app/dashboard/kundlis/[id]/daily-brew`, Task 29).
 * Fetches Task 28's `GET /daily-brew/{kundli_id}` **directly from FastAPI**
 * with the same mobile OAuth-minted bearer token Task 22's screens use
 * (the dispatch summary said POST, but the backend router,
 * `backend/app/routers/daily_brew.py`, only defines GET — mobile follows
 * the real route). The deterministic profile consumes no quota, so there
 * is no 402 handling here (unlike Predictions).
 */
export interface DailyBrewScreenProps {
  /** Overrides the `id` route param (used by the Daily Brew tab). */
  kundliId?: string;
  /** Rendered as a tab root: no "Back to kundli" link. */
  embedded?: boolean;
}

function DailyBrewScreenContent({ kundliId, embedded }: DailyBrewScreenProps) {
  const params = useLocalSearchParams<{ id: string }>();
  const id = kundliId ?? params.id;
  const { token } = useAuth();
  const { theme } = useTheme();
  const router = useRouter();

  const c = theme.colors;

  const [brew, setBrew] = useState<DailyBrewData | null>(null);
  const [panchang, setPanchang] = useState<PanchangData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const styles = getStyles(c);

  const load = useCallback(async () => {
    if (!token || !id) return;
    setError(null);
    try {
      const [brewData, panchangData] = await Promise.all([
        getDailyBrew(token, id),
        getPanchang(token, id),
      ]);
      setBrew(brewData);
      setPanchang(panchangData);
    } catch (err) {
      if (err instanceof Error && "status" in err) {
        const status = (err as { status: number }).status;
        setError(
          status === 403
            ? "You do not have access to this kundli."
            : status === 404
              ? "Kundli not found."
              : "Failed to load your daily brew. Please try again.",
        );
      } else {
        setError("Failed to load your daily brew. Please try again.");
      }
    }
  }, [token, id]);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await load();
      setLoading(false);
    })();
  }, [load]);

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: c.background }]}>
        <ActivityIndicator color={c.primary} />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container} style={{ backgroundColor: c.background }}>
      {!embedded && (
        <TouchableOpacity onPress={() => router.back()} testID="daily-brew-back">
          <Text style={[styles.backLink, { color: c.primary }]}>← Back to kundli</Text>
        </TouchableOpacity>
      )}

      {error && <Text style={styles.error}>{error}</Text>}

      {brew && !error && (
        <View style={styles.content}>
          <RoastProfileCardNative
            sunSign={brew.sun_sign}
            roastArchetype={brew.roast_archetype}
            flavorNotes={brew.flavor_notes}
            moonSign={brew.moon_sign}
            energyWeather={brew.energy_weather}
            planetaryGovernor={brew.planetary_governor}
            mahadashaLord={brew.mahadasha_lord}
            antardashaLord={brew.antardasha_lord}
          />

          {panchang && (
            <>
              <PanchangCardNative
                tithi={panchang.tithi}
                tithiNum={panchang.tithi_num}
                nakshatra={panchang.nakshatra}
                nakshatraNum={panchang.nakshatra_num}
                yoga={panchang.yoga}
                yogaNum={panchang.yoga_num}
                currentHora={panchang.current_hora}
                horaStart={panchang.hora_start}
                horaEnd={panchang.hora_end}
              />

              <EnergyBarometersNative
                focus={panchang.energy_barometers.focus}
                creativity={panchang.energy_barometers.creativity}
                serenity={panchang.energy_barometers.serenity}
                vitality={panchang.energy_barometers.vitality}
              />
            </>
          )}

          <BrewRitualCardNative />

          {/* Hora + auspicious window facts — same data web's DailyBrewView
              renders below its hero card. */}
          <View
            style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}
            testID="daily-brew-timing"
          >
            <Text style={[styles.cardTitle, { color: c.foreground }]}>Timing</Text>
            <Text style={styles.fact}>
              <Text style={styles.factLabel}>Current hora: </Text>
              <Text style={styles.factValue}>
                {brew.current_hora_planet} ({brew.hora_is_day ? "day" : "night"} window)
                {brew.hora_fallback ? " — approximated" : ""}
              </Text>
            </Text>
            <Text style={styles.fact}>
              <Text style={styles.factLabel}>Auspicious window: </Text>
              <Text style={styles.factValue}>
                {brew.auspicious_planet} · {brew.auspicious_window_start.slice(11, 16)}–
                {brew.auspicious_window_end.slice(11, 16)}
                {brew.auspicious_window_is_current ? " (now)" : ""}
              </Text>
            </Text>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const getStyles = (c: ReturnType<typeof useTheme>["theme"]["colors"]) =>
  StyleSheet.create({
    container: { padding: 16, gap: 16 },
    center: { flex: 1, alignItems: "center", justifyContent: "center" },
    backLink: { fontSize: 14, fontWeight: "500" },
    error: { color: c.danger, fontSize: 14 },
    content: { gap: 16 },
    card: {
      padding: 14,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      gap: 8,
    },
    cardTitle: { fontSize: 16, fontWeight: "600" },
    fact: { fontSize: 14, color: c.foreground },
    factLabel: { opacity: 0.6 },
    factValue: { fontWeight: "500" },
  });

export function DailyBrewScreen(props: DailyBrewScreenProps) {
  return (
    <FeatureGateNative feature="daily_brew" title="Daily Brew" whenHidden="notice">
      <DailyBrewScreenContent {...props} />
    </FeatureGateNative>
  );
}
