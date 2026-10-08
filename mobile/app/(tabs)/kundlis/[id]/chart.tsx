import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import {
  ApiError,
  fetchChart,
  fetchTransitChart,
  getKundli,
  getPaymentStatus,
  getThreeDChartAccess,
  getTransitTimelineAccess,
  purchaseThreeDChartAccess,
  purchaseTransitTimelineAccess,
  type PaymentStatusData,
  type ThreeDChartAccessData,
  type TransitTimelineAccessData,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { FeatureKey } from "@/lib/feature-flags";
import { useFeatureAccess } from "@/lib/feature-flags-context";
import {
  DEFAULT_LAGNA_HOUSE,
  natalAscSignIndex,
  rotateChart,
} from "@/lib/chart-rotation";
import { aspectSourceHouseCounts, aspectSourceHouseNatures, planetsAspectingHouse } from "@/lib/drishti";
import { useTheme } from "@/lib/theme";
import { DashaListNative } from "@/components/chart/DashaListNative";
import { GrahaInspectorSheetNative } from "@/components/chart/GrahaInspectorSheetNative";
import { LagnaHouseSelectorNative } from "@/components/chart/LagnaHouseSelectorNative";
import { NavataraReportNative } from "@/components/chart/NavataraReportNative";
import { FeatureGateNative } from "@/components/feature-flags/FeatureGateNative";
import { KPTableNative } from "@/components/chart/KPTableNative";
import { NorthIndianChartNative } from "@/components/chart/NorthIndianChartNative";
import { SouthIndianChartNative } from "@/components/chart/SouthIndianChartNative";
import { ThreeDChartWebView } from "@/components/chart/ThreeDChartWebView";
import { ThreeDExpiryBannerNative } from "@/components/chart/ThreeDExpiryBannerNative";
import { UpgradePrompt } from "@/components/subscription/UpgradePrompt";
import type {
  ChartData,
  ChartPlanet,
  HouseSystem,
} from "@/types/chart";
import {
  DIVISIONAL_CHART_NAMES,
  divisionalChartPlanets,
  transitChartPlanets,
} from "@/types/chart";

type ChartView =
  | "north"
  | "south"
  | "divisional"
  | "transit"
  | "timeline"
  | "dasha"
  | "navatara"
  | "kp"
  | "3d";

/**
 * A view with `feature` set is governed by that runtime flag (TASK-039):
 * hidden/pending drops its tab, locked/disabled replaces its content with a
 * notice. `title` names the view in those notices. (The web Transit tab merged
 * Transit, Moon Transit and Timeline under `transit_chart`; mobile keeps its
 * two native tabs and both follow that same flag.)
 */
const CHART_VIEWS: { id: ChartView; label: string; title: string; feature?: FeatureKey }[] = [
  { id: "north", label: "North", title: "North Indian chart" },
  { id: "south", label: "South", title: "South Indian chart" },
  { id: "divisional", label: "Var", title: "Divisional charts", feature: "divisional_charts" },
  { id: "transit", label: "Transit", title: "The transit chart", feature: "transit_chart" },
  { id: "timeline", label: "Timeline", title: "The transit timeline", feature: "transit_chart" },
  { id: "dasha", label: "Dasha", title: "Dasha" },
  { id: "navatara", label: "Navatara", title: "Navatara Chakra", feature: "navatara_report" },
  { id: "kp", label: "KP", title: "The KP table", feature: "kp_table" },
  { id: "3d", label: "3D", title: "The 3D celestial chart", feature: "three_d_chart" },
];

/** Today's date as YYYY-MM-DD in local time — the transit snapshot this view shows. */
function todayIsoDate(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const PAYMENT_POLL_INTERVAL_MS = 1500;
// Bounded poll loop (2026-10 review fix): the simulated gateway resolves
// within 5s by default (payment_config.get_simulation_delay_seconds), so
// 20 attempts / 30s is ~6x headroom for a healthy payment while a stuck
// PENDING can no longer spin the loop (and its network calls) forever.
const PAYMENT_POLL_MAX_ATTEMPTS = 20;

// Classical house significations (bhava karakas) — mirrors the web
// ChartTabs.tsx HOUSE_KARAKAS table; keep both in sync.
const HOUSE_KARAKAS: Record<number, { title: string; karaka: string; significations: string }> = {
  1: { title: "House of Self (Tanu Bhava)", karaka: "Sun", significations: "Physical body, appearance, health, personality, life path, and general disposition." },
  2: { title: "House of Wealth (Dhana Bhava)", karaka: "Jupiter", significations: "Personal wealth, family, speech, liquid assets, food, throat, and right eye." },
  3: { title: "House of Courage (Sahaja Bhava)", karaka: "Mars", significations: "Siblings, courage, short journeys, writing, communication, hands, and self-effort." },
  4: { title: "House of Comforts (Bandhu Bhava)", karaka: "Moon", significations: "Mother, home, emotional security, vehicles, lands, domestic happiness, and chest." },
  5: { title: "House of Intellect (Putra Bhava)", karaka: "Jupiter", significations: "Intelligence, children, romance, past-life merits (purvapunya), creativity, and speculation." },
  6: { title: "House of Obstacles (Ari Bhava)", karaka: "Mars & Saturn", significations: "Debt, diseases, enemies, daily service, obstacles, litigation, and maternal uncles." },
  7: { title: "House of Partnerships (Yuvati Bhava)", karaka: "Venus", significations: "Marriage, spouse, business partnerships, contract agreements, public relations, and legal unions." },
  8: { title: "House of Transformation (Randhra Bhava)", karaka: "Saturn", significations: "Longevity, secrets, inheritance, sudden transformations, occult, mysteries, and joint assets." },
  9: { title: "House of Fortune (Dharma Bhava)", karaka: "Jupiter", significations: "Dharma, father, religion, higher education, teachers, long-distance journeys, and luck." },
  10: { title: "House of Career (Karma Bhava)", karaka: "Sun & Mercury", significations: "Profession, public status, fame, achievements, authority, career path, and knee joint." },
  11: { title: "House of Gains (Labha Bhava)", karaka: "Jupiter", significations: "Gains, elder siblings, income, friends, professional networks, and fulfillment of desires." },
  12: { title: "House of Liberation (Vyaya Bhava)", karaka: "Saturn", significations: "Moksha, expenses, losses, isolation, subconscious mind, foreign travels, and sleep." },
};

const DIGNITY_LABELS: Record<string, string> = {
  exalted: "Exalted",
  debilitated: "Debilitated",
  own: "Own",
  moolatrikona: "Moolatrikona",
};

// Atmakaraka/Amatyakaraka chara karaka badge — mirrors web's
// `PlanetTable.tsx` `getKarakaBadge()` (AK = warning color, AmK = accent).
function karakaBadgeProps(
  charaKaraka: "Atmakaraka" | "Amatyakaraka" | null | undefined,
  c: ReturnType<typeof useTheme>["theme"]["colors"],
): { label: string; color: string } | null {
  if (!charaKaraka) return null;
  return charaKaraka === "Atmakaraka"
    ? { label: "AK", color: c.warning }
    : { label: "AmK", color: c.accent };
}

/**
 * Birth chart viewer (Task 22; reskinned in Task 39 — the view tabs and
 * house-system selector now use the theme's `primary`/`surface`/`border`
 * roles, matching the web reskin's ChartTabs presentation). North/South
 * Indian chart toggle (SVG via `react-native-svg`), Dasha list, and KP
 * sublord table, all within a single `ScrollView` — matching
 * `frontend/components/chart/ChartTabs.tsx`'s pattern of switching *views*
 * being a purely local, non-fetching action; only the house-system selector
 * below re-fetches.
 *
 * Calls FastAPI directly via `fetchChart` (`mobile/lib/api.ts`) — FastAPI
 * enforces kundli ownership on its chart endpoints (404-before-403 on both
 * GET and POST), so this direct call is subject to the same ownership
 * enforcement as the web app's proxy route.
 */
export default function ChartScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useAuth();
  const { theme } = useTheme();
  const router = useRouter();

  const c = theme.colors;

  const [houseSystem, setHouseSystem] = useState<HouseSystem>("P");
  const [chart, setChart] = useState<ChartData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const featureAccess = useFeatureAccess();
  const visibleViews = CHART_VIEWS.filter(
    (view) =>
      !view.feature ||
      (featureAccess[view.feature] !== "hidden" && featureAccess[view.feature] !== "pending"),
  );
  const [selectedView, setActiveView] = useState<ChartView>("north");
  // If the selected view's flag flips to hidden while it is open, fall back
  // to the default view rather than rendering a tab that no longer exists.
  const activeView: ChartView = visibleViews.some((view) => view.id === selectedView)
    ? selectedView
    : "north";
  const activeDefinition = CHART_VIEWS.find((view) => view.id === activeView);
  // A locked/disabled view keeps its tab but shows a notice instead of content.
  const blockedFeature =
    activeDefinition?.feature &&
    (featureAccess[activeDefinition.feature] === "locked" ||
      featureAccess[activeDefinition.feature] === "disabled")
      ? activeDefinition.feature
      : null;
  const isView = (id: ChartView) => activeView === id && !blockedFeature;
  const [divisionalChart, setDivisionalChart] = useState("D9");
  const [selectedHouse, setSelectedHouse] = useState<number | null>(null);
  const [inspectedPlanet, setInspectedPlanet] = useState<ChartPlanet | null>(null);

  const [lagnaHouse, setLagnaHouse] = useState(DEFAULT_LAGNA_HOUSE);
  const rotated = useMemo(
    () => (chart ? rotateChart(chart.planets, lagnaHouse) : null),
    [chart, lagnaHouse],
  );
  const viewPlanets = rotated?.planets ?? [];

  const handleLagnaHouseChange = useCallback((house: number) => {
    setLagnaHouse(house);
    setSelectedHouse(null);
  }, []);

  const houseAspects =
    chart && selectedHouse !== null
      ? planetsAspectingHouse(
          viewPlanets.filter((p) => p.name !== "Ascendant"),
          selectedHouse,
        )
      : [];
  const aspectedHouses = aspectSourceHouseNatures(houseAspects);
  const aspectCounts = aspectSourceHouseCounts(houseAspects);

  const [access, setAccess] = useState<ThreeDChartAccessData | null>(null);
  const [accessLoading, setAccessLoading] = useState(true);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [purchasing, setPurchasing] = useState(false);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);

  // 2026-10 review fix: the purchase poll loop outlives its screen — a
  // user can navigate away mid-poll — so every setState below must check
  // this ref before firing (setState-after-unmount is a no-op warning
  // today but a crash source in older RN versions).
  const isMounted = useRef(true);
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const styles = getStyles(c);

  const load = useCallback(async () => {
    if (!token || !id) return;
    setError(null);
    try {
      setChart(await fetchChart(token, id, houseSystem));
    } catch {
      setError("Failed to load chart. Please try again.");
    }
  }, [token, id, houseSystem]);

  // TASK-034: today's transit chart, fetched once on mount (plus on house-
  // system change). Kept separate from `load` — it lands in its own backend
  // cache slot and is only rendered by the Transit tab. No date picker here;
  // the scrubbing timeline is TASK-035's premium feature.
  const [transitDate] = useState(() => todayIsoDate());
  const [transitChart, setTransitChart] = useState<ChartData | null>(null);
  const [transitLoading, setTransitLoading] = useState(false);
  const [transitError, setTransitError] = useState<string | null>(null);

  const loadTransit = useCallback(async () => {
    if (!token || !id) return;
    setTransitError(null);
    setTransitLoading(true);
    try {
      setTransitChart(await fetchTransitChart(token, id, transitDate, houseSystem));
    } catch {
      setTransitError("Failed to load transit positions. Please try again.");
    } finally {
      setTransitLoading(false);
    }
  }, [token, id, transitDate, houseSystem]);

  useEffect(() => {
    (async () => {
      await loadTransit();
    })();
  }, [loadTransit]);

  // Optional label for the Navatara PDF header; a failed fetch just omits it.
  const [kundliName, setKundliName] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (!token || !id) return;
    let cancelled = false;
    (async () => {
      try {
        const kundli = await getKundli(token, id);
        if (!cancelled) setKundliName(kundli.name);
      } catch {
        // name is cosmetic
      }
    })();
    return () => {
      cancelled = true;
    };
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

  const loadAccess = useCallback(async () => {
    if (!token || !id) return;
    setAccessError(null);
    try {
      setAccess(await getThreeDChartAccess(token, id));
    } catch {
      setAccessError("Failed to check 3D chart access. Please try again.");
    }
  }, [token, id]);

  useEffect(() => {
    // Same async-IIFE convention as `load` above — checks access once on
    // mount, independent of which tab is active, so switching to the 3D
    // tab never shows an avoidable loading flash.
    (async () => {
      setAccessLoading(true);
      await loadAccess();
      setAccessLoading(false);
    })();
  }, [loadAccess]);

  // Bounded PENDING → final-status poll shared by both purchase handlers
  // (2026-10 review fix: the loops were unbounded, so a payment stuck
  // PENDING — or an unmounted screen — polled forever). Throws the last
  // poll error on exhaustion so the caller surfaces its own message.
  const pollPaymentStatus = useCallback(
    async (paymentId: string): Promise<PaymentStatusData["status"]> => {
      let lastError: unknown = null;
      for (let attempt = 0; attempt < PAYMENT_POLL_MAX_ATTEMPTS; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, PAYMENT_POLL_INTERVAL_MS));
        try {
          if (!token) throw new Error("Signed out while the payment was pending.");
          const status = (await getPaymentStatus(token, paymentId)).status;
          if (status !== "PENDING") return status;
        } catch (err) {
          lastError = err;
        }
      }
      throw lastError ?? new Error("Payment is still pending — please check again shortly.");
    },
    [token],
  );

  const handleUnlockPurchase = useCallback(async () => {
    if (!token || !id || purchasing) return;
    setPurchaseError(null);
    setPurchasing(true);
    try {
      const initiated = await purchaseThreeDChartAccess(token, id);
      let status = initiated.status;
      if (status === "PENDING") {
        status = await pollPaymentStatus(initiated.payment_id);
      }
      if (!isMounted.current) return;
      if (status === "FAILED") {
        setPurchaseError("Payment failed. Please try again.");
        return;
      }
      if (status !== "SUCCEEDED") {
        setPurchaseError("Purchase is taking longer than expected — check access again shortly.");
        return;
      }
      await loadAccess();
    } catch (err) {
      if (!isMounted.current) return;
      if (err instanceof ApiError && err.status === 404) {
        setPurchaseError("Couldn't find that payment — please try again.");
      } else {
        setPurchaseError("Purchase failed. Please try again.");
      }
    } finally {
      if (isMounted.current) {
        setPurchasing(false);
      }
    }
  }, [token, id, purchasing, loadAccess, pollPaymentStatus]);

  // ------------------------------------------------------------------
  // TASK-035: premium timeline transit chart — dual-gated exactly like
  // the 3D chart above (Premium tier OR a time-boxed purchased grant).
  // ------------------------------------------------------------------
  const [timelineAccess, setTimelineAccess] = useState<TransitTimelineAccessData | null>(null);
  const [timelineAccessLoading, setTimelineAccessLoading] = useState(true);
  const [timelineAccessError, setTimelineAccessError] = useState<string | null>(null);
  const [timelinePurchasing, setTimelinePurchasing] = useState(false);
  const [timelinePurchaseError, setTimelinePurchaseError] = useState<string | null>(null);

  // Discrete step model (not a continuous drag): the task explicitly calls
  // for confirming react-native-svg performance before committing to an
  // interaction model, and discrete day-stepping keeps each render to one
  // cached chart lookup — the same per-date fetch path as the static
  // Transit tab.
  const [timelineOffset, setTimelineOffset] = useState(0);
  const [timelineChartCache, setTimelineChartCache] = useState<Map<string, ChartData>>(
    () => new Map(),
  );

  const loadTimelineAccess = useCallback(async () => {
    if (!token || !id) return;
    setTimelineAccessError(null);
    try {
      setTimelineAccess(await getTransitTimelineAccess(token, id));
    } catch {
      setTimelineAccessError("Failed to check timeline access. Please try again.");
    }
  }, [token, id]);

  useEffect(() => {
    (async () => {
      setTimelineAccessLoading(true);
      await loadTimelineAccess();
      setTimelineAccessLoading(false);
    })();
  }, [loadTimelineAccess]);

  const timelineDate = useMemo(() => {
    const [y, m, d] = transitDate.split("-").map(Number);
    const date = new Date(y, m - 1, d + timelineOffset);
    const ny = date.getFullYear();
    const nm = String(date.getMonth() + 1).padStart(2, "0");
    const nd = String(date.getDate()).padStart(2, "0");
    return `${ny}-${nm}-${nd}`;
  }, [transitDate, timelineOffset]);

  const loadTimelineDate = useCallback(async () => {
    if (!token || !id) return;
    if (timelineChartCache.has(timelineDate)) return;
    try {
      const fetched = await fetchTransitChart(token, id, timelineDate, houseSystem);
      setTimelineChartCache((prev) => new Map(prev).set(timelineDate, fetched));
    } catch {
      // The date row simply stays unloaded; the view shows an error line.
      setTimelineAccessError("Failed to load transit positions for that date.");
    }
  }, [token, id, timelineDate, timelineChartCache, houseSystem]);

  useEffect(() => {
    (async () => {
      await loadTimelineDate();
    })();
  }, [loadTimelineDate]);

  const handleTimelinePurchase = useCallback(async () => {
    if (!token || !id || timelinePurchasing) return;
    setTimelinePurchaseError(null);
    setTimelinePurchasing(true);
    try {
      const initiated = await purchaseTransitTimelineAccess(token, id);
      let status = initiated.status;
      if (status === "PENDING") {
        status = await pollPaymentStatus(initiated.payment_id);
      }
      if (!isMounted.current) return;
      if (status === "FAILED") {
        setTimelinePurchaseError("Payment failed. Please try again.");
        return;
      }
      if (status !== "SUCCEEDED") {
        setTimelinePurchaseError(
          "Purchase is taking longer than expected — check access again shortly.",
        );
        return;
      }
      await loadTimelineAccess();
    } catch (err) {
      if (!isMounted.current) return;
      if (err instanceof ApiError && err.status === 404) {
        setTimelinePurchaseError("Couldn't find that payment — please try again.");
      } else {
        setTimelinePurchaseError("Purchase failed. Please try again.");
      }
    } finally {
      if (isMounted.current) {
        setTimelinePurchasing(false);
      }
    }
  }, [token, id, timelinePurchasing, loadTimelineAccess, pollPaymentStatus]);

  const timelineChartData = timelineChartCache.get(timelineDate) ?? null;
  const timelineOverlay = timelineChartData
    ? transitChartPlanets(timelineChartData)
    : null;

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      style={{ backgroundColor: c.background }}
    >
      <View style={styles.tabRow}>
        {visibleViews.map((view) => (
          <TouchableOpacity
            key={view.id}
            onPress={() => setActiveView(view.id)}
            style={[styles.tab, activeView === view.id && styles.tabActive]}
            testID={`chart-tab-${view.id}`}
          >
            <Text style={[styles.tabText, activeView === view.id && styles.tabTextActive]}>
              {view.feature && featureAccess[view.feature] === "locked"
                ? `${view.label} 🔒`
                : view.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.houseSystemRow}>
        <Text style={styles.houseSystemLabel}>House system:</Text>
        {(["P", "W"] as HouseSystem[]).map((system) => (
          <TouchableOpacity
            key={system}
            onPress={() => setHouseSystem(system)}
            style={[
              styles.houseSystemButton,
              houseSystem === system && styles.houseSystemButtonActive,
            ]}
            testID={`house-system-${system}`}
          >
            <Text
              style={[
                styles.houseSystemButtonText,
                houseSystem === system && styles.houseSystemButtonTextActive,
              ]}
            >
              {system === "P" ? "Placidus" : "Whole Sign"}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading && <ActivityIndicator style={styles.spinner} color={c.primary} />}
      {error && <Text style={styles.error}>{error}</Text>}

      {chart && !loading && !error && (
        <View style={styles.content}>
          {blockedFeature && activeDefinition && (
            <FeatureGateNative feature={blockedFeature} title={activeDefinition.title}>
              {null}
            </FeatureGateNative>
          )}
          {(isView("north") || isView("south")) && (
            <>
              <LagnaHouseSelectorNative
                value={lagnaHouse}
                natalAscSignIndex={natalAscSignIndex(chart.planets)}
                onChange={handleLagnaHouseChange}
              />
              <View style={styles.chartBox}>
                {isView("north") ? (
                  <NorthIndianChartNative
                    planets={viewPlanets}
                    onSelectHouse={setSelectedHouse}
                    selectedHouse={selectedHouse}
                    aspectedHouses={aspectedHouses}
                    aspectCounts={aspectCounts}
                  />
                ) : (
                  <SouthIndianChartNative
                    planets={viewPlanets}
                    ascSignIndex={rotated?.ascSignIndex}
                    onSelectHouse={setSelectedHouse}
                    selectedHouse={selectedHouse}
                    aspectedHouses={aspectedHouses}
                    aspectCounts={aspectCounts}
                  />
                )}
              </View>
              {selectedHouse !== null && (
                <View
                  style={[styles.inspector, { backgroundColor: c.surface, borderColor: c.border }]}
                  testID="house-inspector"
                >
                  <View style={styles.inspectorHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.inspectorTag, { color: c.foreground }]}>
                        BHAVA INSPECTOR
                      </Text>
                      <Text style={[styles.inspectorTitle, { color: c.primary }]}>
                        House {selectedHouse} — {HOUSE_KARAKAS[selectedHouse].title}
                      </Text>
                    </View>
                    <TouchableOpacity onPress={() => setSelectedHouse(null)} testID="house-inspector-close">
                      <Text style={[styles.inspectorClose, { color: c.foreground }]}>Clear</Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={[styles.inspectorHeading, { color: c.foreground }]}>
                    Primary Karaka (Significator):
                  </Text>
                  <Text style={[styles.inspectorKaraka, { color: c.accent }]}>
                    {HOUSE_KARAKAS[selectedHouse].karaka}
                  </Text>

                  <Text style={[styles.inspectorHeading, { color: c.foreground }]}>
                    Significations:
                  </Text>
                  <Text style={[styles.inspectorBody, { color: c.foreground }]}>
                    {HOUSE_KARAKAS[selectedHouse].significations}
                  </Text>

                  <View style={[styles.occupantsBox, { borderColor: c.border }]}>
                    <Text style={[styles.inspectorHeading, { color: c.foreground }]}>
                      Occupying Planets:
                    </Text>
                    {(() => {
                      const occupants = viewPlanets.filter(
                        (p) => p.house_number === selectedHouse,
                      );
                      if (occupants.length === 0) {
                        return (
                          <Text style={[styles.occupantsEmpty, { color: c.foreground }]}>
                            No planets occupy this house.
                          </Text>
                        );
                      }
                      return occupants.map((p) => {
                        const karaka = karakaBadgeProps(p.chara_karaka, c);
                        return (
                          <View
                            key={p.name}
                            style={[
                              styles.occupantRow,
                              { backgroundColor: c.surfaceMuted, borderColor: c.border },
                            ]}
                          >
                            <View style={{ flex: 1 }}>
                              <Text style={[styles.occupantName, { color: c.foreground }]}>
                                {p.name}
                                <Text style={{ opacity: 0.6, fontWeight: "400" }}>
                                  {"  "}in {p.sign_name} ({p.degree_in_sign.toFixed(2)}°)
                                </Text>
                              </Text>
                            </View>
                            <View style={styles.badgeRow}>
                              {karaka && (
                                <View
                                  style={[styles.dignityBadge, { borderColor: karaka.color }]}
                                  testID={`karaka-${p.name}`}
                                >
                                  <Text style={[styles.dignityText, { color: karaka.color }]}>
                                    {karaka.label}
                                  </Text>
                                </View>
                              )}
                              {p.dignity && DIGNITY_LABELS[p.dignity] && (
                                <View
                                  style={[styles.dignityBadge, { borderColor: c.accent }]}
                                  testID={`dignity-${p.name}`}
                                >
                                  <Text style={[styles.dignityText, { color: c.accent }]}>
                                    {DIGNITY_LABELS[p.dignity]}
                                  </Text>
                                </View>
                              )}
                            </View>
                          </View>
                        );
                      });
                    })()}
                  </View>

                  <View style={[styles.occupantsBox, { borderColor: c.border }]}>
                    <Text style={[styles.inspectorHeading, { color: c.foreground }]}>
                      Drishti (Planetary Aspects):
                    </Text>
                    {houseAspects.length === 0 ? (
                      <Text style={[styles.occupantsEmpty, { color: c.foreground }]}>
                        No planetary aspects fall on this house.
                      </Text>
                    ) : (
                      houseAspects.map((a) => {
                        const natureColor = a.nature === "positive" ? c.success : c.danger;
                        return (
                          <View
                            key={`${a.name}-${a.aspect}`}
                            style={[
                              styles.occupantRow,
                              { backgroundColor: c.surfaceMuted, borderColor: c.border },
                            ]}
                            testID={`drishti-${selectedHouse}-${a.name}`}
                          >
                            <View style={{ flex: 1 }}>
                              <Text style={[styles.occupantName, { color: c.foreground }]}>
                                {a.name}
                                <Text style={{ opacity: 0.6, fontWeight: "400" }}>
                                  {"  "}
                                  {a.aspect} from house {a.fromHouse}
                                </Text>
                              </Text>
                              <Text style={[styles.aspectReason, { color: c.foreground }]}>
                                {a.natureReason}
                              </Text>
                            </View>
                            <View style={[styles.dignityBadge, { borderColor: natureColor }]}>
                              <Text style={[styles.dignityText, { color: natureColor }]}>
                                {a.nature === "positive" ? "benefic" : "malefic"}
                              </Text>
                            </View>
                          </View>
                        );
                      })
                    )}
                  </View>
                </View>
              )}
            </>
          )}
          {isView("transit") && (
            <View style={styles.content}>
              {transitLoading && (
                <ActivityIndicator style={styles.spinner} color={c.primary} />
              )}
              {transitError && <Text style={styles.error}>{transitError}</Text>}
              {transitChart && !transitLoading && !transitError && (
                <>
                  <View style={styles.transitHeader}>
                    <Text style={[styles.transitTag, { color: c.primary }]}>
                      GOCHARA (TRANSITS)
                    </Text>
                    <Text style={[styles.transitDate, { color: c.foreground }]}>
                      {transitDate}
                    </Text>
                    <Text style={[styles.transitNote, { color: c.foreground }]}>
                      Today&apos;s real planetary positions against your natal
                      houses. Dashed accent rings mark transits.
                    </Text>
                    <View style={styles.transitLegend}>
                      <View style={styles.transitLegendItem}>
                        <View
                          style={[
                            styles.transitLegendSwatch,
                            { backgroundColor: c.foreground },
                          ]}
                        />
                        <Text style={[styles.transitLegendText, { color: c.foreground }]}>
                          Natal
                        </Text>
                      </View>
                      <View style={styles.transitLegendItem}>
                        <View
                          style={[
                            styles.transitLegendSwatch,
                            { backgroundColor: "transparent", borderColor: c.accent },
                          ]}
                        />
                        <Text style={[styles.transitLegendText, { color: c.foreground }]}>
                          Transit (today)
                        </Text>
                      </View>
                    </View>
                  </View>
                  <View style={styles.chartBox}>
                    <NorthIndianChartNative
                      planets={transitChart.planets}
                      transitPlanets={
                        transitChartPlanets(transitChart) ?? undefined
                      }
                    />
                  </View>
                  <View style={[styles.transitList, { borderColor: c.border }]}>
                    <Text style={[styles.inspectorHeading, { color: c.foreground }]}>
                      Transit Positions:
                    </Text>
                    {(transitChartPlanets(transitChart) ?? []).map((p) => (
                      <View
                        key={p.name}
                        style={styles.transitRow}
                        testID={`transit-planet-${p.name}`}
                      >
                        <Text style={[styles.transitPlanetName, { color: c.accent }]}>
                          {p.name}
                          {p.retrograde ? " (R)" : ""}
                        </Text>
                        <Text style={[styles.transitPlanetMeta, { color: c.foreground }]}>
                          House {p.house_number} · {p.sign_name} (
                          {p.degree_in_sign.toFixed(2)}°)
                        </Text>
                      </View>
                    ))}
                  </View>
                </>
              )}
            </View>
          )}
          {isView("divisional") && (
            <View style={styles.content}>
              <View style={styles.varRow}>
                {DIVISIONAL_CHART_NAMES.map(({ id, label }) => (
                  <TouchableOpacity
                    key={id}
                    onPress={() => setDivisionalChart(id)}
                    style={[
                      styles.varButton,
                      divisionalChart === id && styles.varButtonActive,
                    ]}
                    testID={`divisional-tab-${id}`}
                  >
                    <Text
                      style={[
                        styles.varButtonText,
                        divisionalChart === id && styles.varButtonTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              {(() => {
                const vargaPlanets = divisionalChartPlanets(
                  chart.divisional_charts[divisionalChart],
                );
                if (!vargaPlanets) {
                  return (
                    <Text style={styles.varEmpty}>
                      Divisional chart {divisionalChart} is not available.
                    </Text>
                  );
                }
                return (
                  <View style={styles.chartBox}>
                    <NorthIndianChartNative planets={vargaPlanets} />
                  </View>
                );
              })()}
            </View>
          )}
          {isView("timeline") && (
            <View style={styles.content}>
              {timelineAccessLoading && (
                <ActivityIndicator style={styles.spinner} color={c.primary} />
              )}
              {timelineAccessError && <Text style={styles.error}>{timelineAccessError}</Text>}
              {!timelineAccessLoading && !timelineAccessError && timelineAccess && !timelineAccess.hasAccess && (
                <View style={styles.threeDGate} testID="timeline-locked-gate">
                  <UpgradePrompt
                    title="Unlock the Transit Timeline"
                    message={`Scrub transits across ±15 days around today for ${timelineAccess.priceInRupees}₹ / ${timelineAccess.durationDays} days.`}
                    ctaLabel={
                      timelinePurchasing
                        ? "Processing…"
                        : `Unlock (₹${timelineAccess.priceInRupees})`
                    }
                    onCtaPress={handleTimelinePurchase}
                    disabled={timelinePurchasing}
                    testID="timeline-unlock-cta"
                  />
                  <UpgradePrompt
                    title="Upgrade to Premium"
                    message="Get unlimited timeline access plus every other premium feature."
                    ctaLabel="View Premium Plans"
                    onCtaPress={() => router.push("/upgrade")}
                    testID="timeline-premium-cta"
                  />
                  {timelinePurchaseError && <Text style={styles.error}>{timelinePurchaseError}</Text>}
                </View>
              )}
              {!timelineAccessLoading && !timelineAccessError && timelineAccess?.hasAccess && (
                <>
                  <ThreeDExpiryBannerNative
                    expiresAt={timelineAccess.expiresAt}
                    isPremium={timelineAccess.isPremium}
                    priceInRupees={timelineAccess.priceInRupees}
                    durationDays={timelineAccess.durationDays}
                    onRenew={handleTimelinePurchase}
                    renewing={timelinePurchasing}
                  />
                  <View style={styles.transitHeader}>
                    <Text style={[styles.transitTag, { color: c.primary }]}>
                      GOCHARA TIMELINE
                    </Text>
                    <Text style={[styles.transitDate, { color: c.foreground }]}>
                      {timelineDate}
                    </Text>
                    <Text style={[styles.transitNote, { color: c.foreground }]}>
                      Step day-by-day through the planets&apos; movement against
                      your natal houses. Dashed accent rings mark transits.
                    </Text>
                  </View>
                  <View style={styles.scrubberRow}>
                    <TouchableOpacity
                      style={[styles.scrubButton, { borderColor: c.border }]}
                      onPress={() =>
                        setTimelineOffset((prev) => Math.max(-15, prev - 1))
                      }
                      disabled={timelineOffset <= -15}
                      testID="timeline-prev"
                    >
                      <Text style={[styles.scrubButtonText, { color: c.foreground }]}>
                        ← Prev
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.scrubButton, { borderColor: c.border }]}
                      onPress={() => setTimelineOffset(0)}
                      disabled={timelineOffset === 0}
                      testID="timeline-today"
                    >
                      <Text style={[styles.scrubButtonText, { color: c.foreground }]}>
                        Today
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.scrubButton, { borderColor: c.border }]}
                      onPress={() =>
                        setTimelineOffset((prev) => Math.min(15, prev + 1))
                      }
                      disabled={timelineOffset >= 15}
                      testID="timeline-next"
                    >
                      <Text style={[styles.scrubButtonText, { color: c.foreground }]}>
                        Next →
                      </Text>
                    </TouchableOpacity>
                  </View>
                  {timelinePurchaseError && <Text style={styles.error}>{timelinePurchaseError}</Text>}
                  <View style={styles.chartBox}>
                    {timelineChartData ? (
                      <NorthIndianChartNative
                        planets={timelineChartData.planets}
                        transitPlanets={timelineOverlay ?? undefined}
                      />
                    ) : (
                      <ActivityIndicator style={styles.spinner} color={c.primary} />
                    )}
                  </View>
                  <View style={[styles.transitList, { borderColor: c.border }]}>
                    <Text style={[styles.inspectorHeading, { color: c.foreground }]}>
                      Transit Positions:
                    </Text>
                    {(timelineOverlay ?? []).map((p) => (
                      <View
                        key={p.name}
                        style={styles.transitRow}
                        testID={`transit-planet-${p.name}`}
                      >
                        <Text style={[styles.transitPlanetName, { color: c.accent }]}>
                          {p.name}
                          {p.retrograde ? " (R)" : ""}
                        </Text>
                        <Text style={[styles.transitPlanetMeta, { color: c.foreground }]}>
                          House {p.house_number} · {p.sign_name} (
                          {p.degree_in_sign.toFixed(2)}°)
                        </Text>
                      </View>
                    ))}
                  </View>
                </>
              )}
            </View>
          )}
          {isView("dasha") && <DashaListNative dashas={chart.dashas} />}
          {isView("navatara") && (
            <NavataraReportNative
              chart={chart}
              transitChart={transitChart}
              transitLoading={transitLoading}
              transitError={transitError}
              kundliName={kundliName}
            />
          )}
          {isView("kp") && <KPTableNative cusps={chart.kp_cusps} />}

          {isView("3d") && (
            <View style={styles.threeDBox}>
              {accessLoading && <ActivityIndicator style={styles.spinner} color={c.primary} />}
              {accessError && <Text style={styles.error}>{accessError}</Text>}
              {!accessLoading && !accessError && access && !access.hasAccess && (
                <View style={styles.threeDGate} testID="three-d-locked-gate">
                  <UpgradePrompt
                    title="Unlock This Chart"
                    message={`Explore the 3D celestial chart for ${access.priceInRupees}₹ / ${access.durationDays} days.`}
                    ctaLabel={purchasing ? "Processing…" : `Unlock (₹${access.priceInRupees})`}
                    onCtaPress={handleUnlockPurchase}
                    disabled={purchasing}
                    testID="three-d-unlock-cta"
                  />
                  <UpgradePrompt
                    title="Upgrade to Premium"
                    message="Get unlimited 3D chart access plus every other premium feature."
                    ctaLabel="View Premium Plans"
                    onCtaPress={() => router.push("/upgrade")}
                    testID="three-d-premium-cta"
                  />
                  {purchaseError && <Text style={styles.error}>{purchaseError}</Text>}
                </View>
              )}
              {!accessLoading && !accessError && access?.hasAccess && (
                <>
                  <ThreeDExpiryBannerNative
                    expiresAt={access.expiresAt}
                    isPremium={access.isPremium}
                    priceInRupees={access.priceInRupees}
                    durationDays={access.durationDays}
                    onRenew={handleUnlockPurchase}
                    renewing={purchasing}
                  />
                  {purchaseError && <Text style={styles.error}>{purchaseError}</Text>}
                  <View style={styles.threeDViewer}>
                    <ThreeDChartWebView
                      planets={chart.planets}
                      houseCusps={chart.house_cusps}
                      onSelectPlanet={setInspectedPlanet}
                    />
                  </View>
                  {inspectedPlanet && (
                    <GrahaInspectorSheetNative
                      planet={inspectedPlanet}
                      onClose={() => setInspectedPlanet(null)}
                    />
                  )}
                </>
              )}
            </View>
          )}

          {/* Ephemeris list with dignity — native equivalent of the web
              PlanetTable's dignity column. */}
          <View
            style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}
            testID="planet-list"
          >
            <Text style={[styles.cardTitle, { color: c.foreground }]}>Planets</Text>
            {chart.planets.map((planet) => {
              const karaka = karakaBadgeProps(planet.chara_karaka, c);
              return (
                <View
                  key={planet.name}
                  style={[styles.planetRow, { borderBottomColor: c.border }]}
                  testID={`planet-row-${planet.name}`}
                >
                  <Text style={[styles.planetName, { color: c.foreground }]}>{planet.name}</Text>
                  <Text style={[styles.planetMeta, { color: c.foreground }]}>
                    {planet.sign_name} {planet.degree_in_sign.toFixed(2)}°
                  </Text>
                  <Text style={[styles.planetMeta, { color: c.foreground, opacity: 0.6 }]}>
                    {planet.retrograde ? "(R)" : ""}
                  </Text>
                  <View style={styles.badgeRow}>
                    {karaka && (
                      <View
                        style={[styles.dignityBadge, { borderColor: karaka.color }]}
                        testID={`karaka-${planet.name}`}
                      >
                        <Text style={[styles.dignityText, { color: karaka.color }]}>
                          {karaka.label}
                        </Text>
                      </View>
                    )}
                    {planet.dignity && DIGNITY_LABELS[planet.dignity] ? (
                      <View style={[styles.dignityBadge, { borderColor: c.accent }]}>
                        <Text style={[styles.dignityText, { color: c.accent }]}>
                          {DIGNITY_LABELS[planet.dignity]}
                        </Text>
                      </View>
                    ) : (
                      !karaka && (
                        <Text style={[styles.planetMeta, { color: c.foreground, opacity: 0.3 }]}>—</Text>
                      )
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const getStyles = (c: ReturnType<typeof useTheme>["theme"]["colors"]) =>
  StyleSheet.create({
    container: { padding: 16, gap: 16 },
    tabRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    tab: {
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: 6,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      backgroundColor: c.surface,
    },
    tabActive: { backgroundColor: c.primary, borderColor: c.primary },
    tabText: { fontSize: 13, fontWeight: "600", color: c.foreground },
    tabTextActive: { color: c.primaryForeground },
    houseSystemRow: { flexDirection: "row", alignItems: "center", gap: 8 },
    houseSystemLabel: { fontSize: 13, color: c.foreground },
    houseSystemButton: {
      paddingVertical: 6,
      paddingHorizontal: 10,
      borderRadius: 6,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      backgroundColor: c.surface,
    },
    houseSystemButtonActive: { backgroundColor: c.accent, borderColor: c.accent },
    houseSystemButtonText: { fontSize: 12, color: c.foreground },
    houseSystemButtonTextActive: { color: c.primaryForeground },
    spinner: { marginTop: 24 },
    error: { color: c.danger },
    content: { gap: 20 },
    chartBox: { width: "100%", aspectRatio: 1, maxWidth: 420, alignSelf: "center" },
    transitHeader: { gap: 4 },
    transitTag: { fontSize: 10, fontWeight: "600", letterSpacing: 1 },
    transitDate: { fontSize: 15, fontWeight: "600", marginTop: 2 },
    transitNote: { fontSize: 12, opacity: 0.7, lineHeight: 17 },
    transitLegend: { flexDirection: "row", gap: 16, marginTop: 6 },
    transitLegendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
    transitLegendSwatch: {
      width: 10,
      height: 10,
      borderRadius: 5,
      borderWidth: 1,
      borderStyle: "dashed",
    },
    transitLegendText: { fontSize: 11, opacity: 0.8 },
    transitList: {
      borderTopWidth: StyleSheet.hairlineWidth,
      paddingTop: 10,
      gap: 6,
    },
    transitRow: { gap: 1 },
    transitPlanetName: { fontSize: 13, fontWeight: "600" },
    transitPlanetMeta: { fontSize: 11, opacity: 0.6 },
    scrubberRow: {
      flexDirection: "row",
      gap: 8,
      justifyContent: "center",
    },
    scrubButton: {
      borderWidth: 1,
      borderRadius: 8,
      paddingHorizontal: 14,
      paddingVertical: 8,
    },
    scrubButtonText: { fontSize: 12, fontWeight: "600" },
    inspector: {
      borderRadius: 12,
      borderWidth: 1,
      padding: 14,
      gap: 8,
    },
    inspectorHeader: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      gap: 8,
    },
    inspectorTag: { fontSize: 10, fontWeight: "600", letterSpacing: 1, opacity: 0.6 },
    inspectorTitle: { fontSize: 15, fontWeight: "600", marginTop: 2 },
    inspectorClose: { fontSize: 12, textDecorationLine: "underline", opacity: 0.5 },
    inspectorHeading: { fontSize: 13, fontWeight: "600" },
    inspectorKaraka: { fontSize: 13, fontWeight: "500" },
    inspectorBody: { fontSize: 13, opacity: 0.7, lineHeight: 19 },
    occupantsBox: {
      borderTopWidth: StyleSheet.hairlineWidth,
      paddingTop: 10,
      gap: 6,
    },
    occupantsEmpty: { fontSize: 12, fontStyle: "italic", opacity: 0.5 },
    occupantRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      borderRadius: 8,
      borderWidth: StyleSheet.hairlineWidth,
      padding: 8,
    },
    occupantName: { fontSize: 13, fontWeight: "600" },
    aspectReason: { fontSize: 11, fontStyle: "italic", opacity: 0.5, marginTop: 2 },
    badgeRow: { flexDirection: "row", gap: 6 },
    dignityBadge: {
      borderRadius: 4,
      borderWidth: 1,
      paddingHorizontal: 8,
      paddingVertical: 2,
    },
    dignityText: { fontSize: 10, fontWeight: "600", textTransform: "uppercase" },
    varRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 6,
      justifyContent: "center",
    },
    varButton: {
      paddingVertical: 5,
      paddingHorizontal: 8,
      borderRadius: 6,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      backgroundColor: c.surface,
    },
    varButtonActive: { backgroundColor: c.primary, borderColor: c.primary },
    varButtonText: { fontSize: 11, fontWeight: "600", color: c.foreground },
    varButtonTextActive: { color: c.primaryForeground },
    varEmpty: { textAlign: "center", color: c.foreground, opacity: 0.7 },
    threeDBox: { gap: 12 },
    threeDGate: { gap: 4 },
    threeDViewer: { width: "100%", height: 360, borderRadius: 12, overflow: "hidden" },
    card: {
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      padding: 14,
      gap: 8,
    },
    cardTitle: { fontSize: 15, fontWeight: "600", marginBottom: 4 },
    planetRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      paddingVertical: 7,
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    planetName: { fontSize: 13, fontWeight: "600", width: 76 },
    planetMeta: { fontSize: 12 },
  });
