import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  ApiError,
  fetchCreditPacks,
  getSubscriptionPlans,
  purchaseCreditPack,
  purchaseSubscriptionPlan,
  type CreditPackData,
  type SubscriptionPlanData,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useTheme, type ThemeColors } from "@/lib/theme";

const CADENCE_LABELS: Record<SubscriptionPlanData["cadence"], string> = {
  MONTHLY: "/ month",
  QUARTERLY: "/ 3 months",
  YEARLY: "/ year",
};

const CADENCE_CREDITS: Record<SubscriptionPlanData["cadence"], number> = {
  MONTHLY: 100,
  QUARTERLY: 350,
  YEARLY: 1500,
};

/**
 * Upgrade & Credits screen (TASK-029) — mobile's native equivalent of
 * web's `PricingCards.tsx`, but purchasing instantly (SIMULATED, no
 * payment provider) rather than routing through web's checkout-polling
 * flow, mirroring mobile's existing `purchaseCreditPack` convention.
 *
 * The discount-code field is rendered for UI parity with web, but neither
 * `purchase-plan` nor `purchase-pack` currently accepts a discount code on
 * the instant-buy path — so it's surfaced as not-yet-applied here rather
 * than silently doing nothing.
 */
export default function UpgradeScreen() {
  const { token } = useAuth();
  const { theme } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const c = theme.colors;
  const styles = useMemo(() => getStyles(c), [c]);

  const [activeTab, setActiveTab] = useState<"plans" | "credits">("plans");

  const [plans, setPlans] = useState<SubscriptionPlanData[]>([]);
  const [plansLoading, setPlansLoading] = useState(true);
  const [plansError, setPlansError] = useState<string | null>(null);

  const [packs, setPacks] = useState<CreditPackData[]>([]);
  const [packsLoading, setPacksLoading] = useState(false);
  const [packsError, setPacksError] = useState<string | null>(null);

  const [discountCode, setDiscountCode] = useState("");

  const [purchasingSlug, setPurchasingSlug] = useState<string | null>(null);
  const [purchasingPackId, setPurchasingPackId] = useState<string | null>(null);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await getSubscriptionPlans();
        if (!cancelled) setPlans(data);
      } catch {
        if (!cancelled) setPlansError("Failed to load plans.");
      } finally {
        if (!cancelled) setPlansLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (activeTab !== "credits" || packs.length > 0) return;
    let cancelled = false;
    (async () => {
      setPacksLoading(true);
      try {
        const data = await fetchCreditPacks();
        if (!cancelled) setPacks(data);
      } catch {
        if (!cancelled) setPacksError("Failed to load credit packs.");
      } finally {
        if (!cancelled) setPacksLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeTab, packs.length]);

  const handleBuyPlan = useCallback(
    async (slug: string, name: string) => {
      if (!token) return;
      setPurchaseError(null);
      setSuccessMessage(null);
      setPurchasingSlug(slug);
      try {
        const result = await purchaseSubscriptionPlan(token, slug);
        setSuccessMessage(
          `You're now Premium! +${result.credits_added} Astro Credits (balance: ${result.new_token_balance}).`,
        );
      } catch (error) {
        setPurchaseError(
          error instanceof ApiError && error.status === 403
            ? "Instant purchases are disabled. Please buy from the web app."
            : error instanceof ApiError && error.status === 422
              ? `Unknown plan: ${name}.`
              : "Purchase failed. Please try again.",
        );
      } finally {
        setPurchasingSlug(null);
      }
    },
    [token],
  );

  const handleBuyPack = useCallback(
    async (packId: string, label: string) => {
      if (!token) return;
      setPurchaseError(null);
      setSuccessMessage(null);
      setPurchasingPackId(packId);
      try {
        const result = await purchaseCreditPack(token, packId);
        setSuccessMessage(
          `+${result.credits_added} Astro Credits added (balance: ${result.new_token_balance}).`,
        );
      } catch (error) {
        setPurchaseError(
          error instanceof ApiError && error.status === 403
            ? "Instant purchases are disabled. Please buy from the web app."
            : error instanceof ApiError && error.status === 422
              ? `Unknown pack: ${label}.`
              : "Purchase failed. Please try again.",
        );
      } finally {
        setPurchasingPackId(null);
      }
    },
    [token],
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
          testID="upgrade-back"
        >
          <Text style={styles.backButtonText}>Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Upgrade & Credits</Text>
      </View>

      <View style={styles.tabRow} testID="upgrade-tabs">
        <TouchableOpacity
          onPress={() => setActiveTab("plans")}
          style={[styles.tabPill, activeTab === "plans" && styles.tabPillActive]}
          testID="upgrade-tab-plans"
        >
          <Text style={[styles.tabLabel, activeTab === "plans" && styles.tabLabelActive]}>
            ⭐ All-Access Plans
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setActiveTab("credits")}
          style={[styles.tabPill, activeTab === "credits" && styles.tabPillActive]}
          testID="upgrade-tab-credits"
        >
          <Text style={[styles.tabLabel, activeTab === "credits" && styles.tabLabelActive]}>
            🪙 Extra Astro Credits
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.discountBlock}>
        <TextInput
          value={discountCode}
          onChangeText={setDiscountCode}
          placeholder="Promo / Discount code"
          placeholderTextColor={`${c.foreground}66`}
          style={styles.discountInput}
          autoCapitalize="characters"
          testID="upgrade-discount-code"
        />
        {discountCode.trim().length > 0 && (
          <Text style={styles.discountNote}>
            Promo codes aren&rsquo;t applied to instant purchases yet — use the
            web checkout to redeem a code.
          </Text>
        )}
      </View>

      {successMessage && (
        <View style={styles.successBanner} testID="upgrade-success">
          <Text style={styles.successText}>{successMessage}</Text>
        </View>
      )}
      {purchaseError && (
        <View style={styles.errorBanner} testID="upgrade-error">
          <Text style={styles.errorText}>{purchaseError}</Text>
        </View>
      )}

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {activeTab === "plans" ? (
          plansLoading ? (
            <ActivityIndicator color={c.primary} style={styles.spinner} />
          ) : plansError ? (
            <Text style={styles.errorText}>{plansError}</Text>
          ) : plans.length === 0 ? (
            <Text style={styles.emptyText}>No plans are available right now.</Text>
          ) : (
            plans.map((plan) => {
              const includedCredits = plan.credits ?? CADENCE_CREDITS[plan.cadence] ?? 100;
              const isPopular = plan.cadence === "YEARLY" || plan.cadence === "QUARTERLY";
              return (
                <View
                  key={plan.slug}
                  style={[styles.card, isPopular && styles.cardPopular]}
                  testID={`upgrade-plan-card-${plan.slug}`}
                >
                  {isPopular && (
                    <Text style={styles.badge}>
                      {plan.cadence === "YEARLY" ? "Best Value" : "Most Popular"}
                    </Text>
                  )}
                  <Text style={styles.cardTitle}>{plan.name}</Text>
                  <Text style={styles.cardPrice}>
                    ₹{plan.price_in_rupees.toLocaleString("en-IN")}
                    <Text style={styles.cardPriceSuffix}> {CADENCE_LABELS[plan.cadence]}</Text>
                  </Text>
                  <Text style={styles.cardCredits}>
                    ✨ {includedCredits} Astro Credits Included
                  </Text>
                  <TouchableOpacity
                    onPress={() => handleBuyPlan(plan.slug, plan.name)}
                    disabled={purchasingSlug === plan.slug}
                    style={[styles.buyButton, purchasingSlug === plan.slug && styles.buyButtonDisabled]}
                    testID={`upgrade-buy-plan-${plan.slug}`}
                  >
                    <Text style={styles.buyButtonText}>
                      {purchasingSlug === plan.slug ? "Purchasing…" : `Get ${plan.name}`}
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            })
          )
        ) : packsLoading ? (
          <ActivityIndicator color={c.primary} style={styles.spinner} />
        ) : packsError ? (
          <Text style={styles.errorText}>{packsError}</Text>
        ) : packs.length === 0 ? (
          <Text style={styles.emptyText}>No credit packs are available right now.</Text>
        ) : (
          packs.map((pack) => {
            const totalCredits = pack.credits + pack.bonus;
            return (
              <View key={pack.id} style={styles.card} testID={`upgrade-pack-card-${pack.id}`}>
                {pack.bonus > 0 && <Text style={styles.badge}>+{pack.bonus} Free Bonus</Text>}
                <Text style={styles.cardTitle}>{pack.label || `${totalCredits} Credits`}</Text>
                <Text style={styles.cardPrice}>₹{pack.price_in_rupees.toLocaleString("en-IN")}</Text>
                <Text style={styles.cardCredits}>
                  🪙 {pack.credits} base{pack.bonus > 0 ? ` + ${pack.bonus} bonus` : ""}
                </Text>
                <TouchableOpacity
                  onPress={() => handleBuyPack(pack.id, pack.label || pack.id)}
                  disabled={purchasingPackId === pack.id}
                  style={[styles.buyButton, purchasingPackId === pack.id && styles.buyButtonDisabled]}
                  testID={`upgrade-buy-pack-${pack.id}`}
                >
                  <Text style={styles.buyButtonText}>
                    {purchasingPackId === pack.id ? "Purchasing…" : `Buy ${totalCredits} Credits`}
                  </Text>
                </TouchableOpacity>
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const getStyles = (c: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: c.background },
    header: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    backButton: {
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 6,
    },
    backButtonText: { color: c.foreground, fontSize: 14 },
    title: { fontSize: 20, fontWeight: "600", flex: 1, color: c.foreground },
    tabRow: {
      flexDirection: "row",
      gap: 8,
      paddingHorizontal: 16,
      marginBottom: 12,
    },
    tabPill: {
      flex: 1,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: c.border,
      paddingVertical: 8,
      alignItems: "center",
    },
    tabPillActive: { backgroundColor: c.primary, borderColor: c.primary },
    tabLabel: { fontSize: 13, fontWeight: "600", color: c.foreground },
    tabLabelActive: { color: c.primaryForeground },
    discountBlock: { paddingHorizontal: 16, marginBottom: 12 },
    discountInput: {
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 8,
      color: c.foreground,
      backgroundColor: c.surface,
      fontSize: 14,
    },
    discountNote: { marginTop: 6, fontSize: 11, color: `${c.foreground}99` },
    successBanner: {
      marginHorizontal: 16,
      marginBottom: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: c.success,
      backgroundColor: `${c.success}1a`,
      padding: 10,
    },
    successText: { color: c.success, fontSize: 13, fontWeight: "600" },
    errorBanner: {
      marginHorizontal: 16,
      marginBottom: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: c.danger,
      backgroundColor: `${c.danger}1a`,
      padding: 10,
    },
    errorText: { color: c.danger, fontSize: 13, fontWeight: "600" },
    scrollContent: { paddingHorizontal: 16, paddingBottom: 32, gap: 12 },
    spinner: { marginTop: 24 },
    emptyText: { color: `${c.foreground}99`, textAlign: "center", marginTop: 24 },
    card: {
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: 14,
      backgroundColor: c.surface,
      padding: 14,
      marginBottom: 4,
    },
    cardPopular: { borderColor: c.primary, borderWidth: 2 },
    badge: {
      alignSelf: "flex-start",
      fontSize: 10,
      fontWeight: "700",
      textTransform: "uppercase",
      color: c.primaryForeground,
      backgroundColor: c.primary,
      borderRadius: 999,
      paddingHorizontal: 8,
      paddingVertical: 2,
      marginBottom: 6,
    },
    cardTitle: { fontSize: 17, fontWeight: "700", color: c.foreground },
    cardPrice: { fontSize: 20, fontWeight: "700", color: c.foreground, marginTop: 4 },
    cardPriceSuffix: { fontSize: 11, fontWeight: "400", color: `${c.foreground}99` },
    cardCredits: { fontSize: 12, color: c.accent, fontWeight: "600", marginTop: 6 },
    buyButton: {
      marginTop: 10,
      borderRadius: 10,
      backgroundColor: c.primary,
      paddingVertical: 10,
      alignItems: "center",
    },
    buyButtonDisabled: { opacity: 0.6 },
    buyButtonText: { color: c.primaryForeground, fontSize: 14, fontWeight: "700" },
  });
