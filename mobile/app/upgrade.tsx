import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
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
import { Badge, Button, Card, Input, ScreenBackground, SectionHeading, withAlpha } from "@/components/ui";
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
    <ScreenBackground style={{ paddingTop: insets.top }}>
      <View style={styles.header}>
        <Button
          variant="outline"
          size="sm"
          onPress={() => router.back()}
          testID="upgrade-back"
        >
          Back
        </Button>
        <SectionHeading as="h2" title="Upgrade & Credits" style={styles.title} />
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
        <Input
          value={discountCode}
          onChangeText={setDiscountCode}
          placeholder="Promo / Discount code"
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
                <Card
                  key={plan.slug}
                  style={[styles.card, isPopular && styles.cardPopular]}
                  testID={`upgrade-plan-card-${plan.slug}`}
                >
                  {isPopular && (
                    <Badge variant="primary" style={styles.badge}>
                      {plan.cadence === "YEARLY" ? "Best Value" : "Most Popular"}
                    </Badge>
                  )}
                  <Text style={styles.cardTitle}>{plan.name}</Text>
                  <Text style={styles.cardPrice}>
                    ₹{plan.price_in_rupees.toLocaleString("en-IN")}
                    <Text style={styles.cardPriceSuffix}> {CADENCE_LABELS[plan.cadence]}</Text>
                  </Text>
                  <Text style={styles.cardCredits}>
                    ✨ {includedCredits} Astro Credits Included
                  </Text>
                  <Button
                    onPress={() => handleBuyPlan(plan.slug, plan.name)}
                    isLoading={purchasingSlug === plan.slug}
                    style={styles.buyButton}
                    textStyle={styles.buyButtonText}
                    testID={`upgrade-buy-plan-${plan.slug}`}
                  >
                    {purchasingSlug === plan.slug ? "Purchasing…" : `Get ${plan.name}`}
                  </Button>
                </Card>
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
              <Card key={pack.id} style={styles.card} testID={`upgrade-pack-card-${pack.id}`}>
                {pack.bonus > 0 && (
                  <Badge variant="primary" style={styles.badge}>
                    +{pack.bonus} Free Bonus
                  </Badge>
                )}
                <Text style={styles.cardTitle}>{pack.label || `${totalCredits} Credits`}</Text>
                <Text style={styles.cardPrice}>₹{pack.price_in_rupees.toLocaleString("en-IN")}</Text>
                <Text style={styles.cardCredits}>
                  🪙 {pack.credits} base{pack.bonus > 0 ? ` + ${pack.bonus} bonus` : ""}
                </Text>
                <Button
                  onPress={() => handleBuyPack(pack.id, pack.label || pack.id)}
                  isLoading={purchasingPackId === pack.id}
                  style={styles.buyButton}
                  textStyle={styles.buyButtonText}
                  testID={`upgrade-buy-pack-${pack.id}`}
                >
                  {purchasingPackId === pack.id ? "Purchasing…" : `Buy ${totalCredits} Credits`}
                </Button>
              </Card>
            );
          })
        )}
      </ScrollView>
    </ScreenBackground>
  );
}

const getStyles = (c: ThemeColors) =>
  StyleSheet.create({
    header: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    title: { flex: 1 },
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
    discountNote: { marginTop: 6, fontSize: 11, color: withAlpha(c.foreground, 0.6) },
    successBanner: {
      marginHorizontal: 16,
      marginBottom: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: c.success,
      backgroundColor: withAlpha(c.success, 0.1),
      padding: 10,
    },
    successText: { color: c.success, fontSize: 13, fontWeight: "600" },
    errorBanner: {
      marginHorizontal: 16,
      marginBottom: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: c.danger,
      backgroundColor: withAlpha(c.danger, 0.1),
      padding: 10,
    },
    errorText: { color: c.danger, fontSize: 13, fontWeight: "600" },
    scrollContent: { paddingHorizontal: 16, paddingBottom: 32, gap: 12 },
    spinner: { marginTop: 24 },
    emptyText: { color: withAlpha(c.foreground, 0.6), textAlign: "center", marginTop: 24 },
    card: { padding: 14, marginBottom: 4 },
    cardPopular: { borderColor: c.primary, borderWidth: 2 },
    badge: { marginBottom: 6 },
    cardTitle: { fontSize: 17, fontWeight: "700", color: c.foreground },
    cardPrice: { fontSize: 20, fontWeight: "700", color: c.foreground, marginTop: 4 },
    cardPriceSuffix: { fontSize: 11, fontWeight: "400", color: withAlpha(c.foreground, 0.6) },
    cardCredits: { fontSize: 12, color: c.accent, fontWeight: "600", marginTop: 6 },
    buyButton: { marginTop: 10, paddingVertical: 10 },
    buyButtonText: { fontSize: 14, fontWeight: "700" },
  });
