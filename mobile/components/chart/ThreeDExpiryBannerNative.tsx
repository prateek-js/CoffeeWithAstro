import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { useTheme } from "@/lib/theme";

export interface ThreeDExpiryBannerNativeProps {
  expiresAt: string | null;
  isPremium: boolean;
  priceInRupees?: number;
  durationDays?: number;
  onRenew?: () => void;
  renewing?: boolean;
}

/** Port of web's `ThreeDExpiryBanner.tsx::calculateDaysRemaining` — keep in sync. */
export function calculateDaysRemaining(expiresAt: string | null, now: Date = new Date()): number | null {
  if (!expiresAt) return null;
  const targetDate = new Date(expiresAt);
  if (Number.isNaN(targetDate.getTime())) return null;
  const diffMs = targetDate.getTime() - now.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export function ThreeDExpiryBannerNative({
  expiresAt,
  isPremium,
  priceInRupees = 499,
  durationDays = 180,
  onRenew,
  renewing = false,
}: ThreeDExpiryBannerNativeProps) {
  const { theme } = useTheme();
  const c = theme.colors;

  // Premium users never see an expiry banner — access is perpetual.
  if (isPremium || !expiresAt) return null;

  const daysRemaining = calculateDaysRemaining(expiresAt);
  if (daysRemaining === null || daysRemaining < 0 || daysRemaining > 7) return null;

  const expiryDateFormatted = new Date(expiresAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const countdownText =
    daysRemaining === 0 ? "today" : daysRemaining === 1 ? "in 1 day" : `in ${daysRemaining} days`;

  return (
    <View
      style={[styles.banner, { backgroundColor: c.surfaceMuted, borderColor: c.warning }]}
      testID="three-d-expiry-banner"
    >
      <Text style={[styles.title, { color: c.foreground }]}>
        3D Chart Access expires {countdownText} ({expiryDateFormatted})
      </Text>
      <Text style={[styles.message, { color: c.foreground }]}>
        Renew for {durationDays} days or upgrade to Premium for unlimited access to all kundlis.
      </Text>
      <View style={styles.actions}>
        {onRenew && (
          <TouchableOpacity
            style={[styles.renewButton, { backgroundColor: c.primary }]}
            onPress={onRenew}
            disabled={renewing}
            testID="three-d-renew-button"
          >
            <Text style={[styles.renewButtonText, { color: c.primaryForeground }]}>
              {renewing ? "Initiating…" : `Renew (₹${priceInRupees})`}
            </Text>
          </TouchableOpacity>
        )}
        <Text style={[styles.upgradeLink, { color: c.accent }]} testID="three-d-upgrade-link">
          Go Premium →
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { borderRadius: 10, borderWidth: 1, padding: 12, gap: 6 },
  title: { fontSize: 13, fontWeight: "600" },
  message: { fontSize: 12, opacity: 0.7, lineHeight: 17 },
  actions: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 4 },
  renewButton: { borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6 },
  renewButtonText: { fontSize: 13, fontWeight: "600" },
  upgradeLink: { fontSize: 12, fontWeight: "600" },
});
