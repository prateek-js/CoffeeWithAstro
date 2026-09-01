import { ScrollView, StyleSheet, Text, View } from "react-native";

import { THEMES, THEME_NAMES, TYPOGRAPHY, useTheme, type Theme, type ThemeColors } from "@/lib/theme";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * Design System reference screen, native equivalent (Task 40) of the web
 * Design System modal (`frontend/components/chrome/DesignSystemModal.tsx`,
 * Task 36). Renders every value in `mobile/lib/theme.tsx`'s `THEMES`
 * record LIVE — color swatches, typography samples, and radii — for all 4
 * themes at once, so a change to the token file shows up here with no edit
 * to this file (parity with the web criterion: "render the same underlying
 * token data as the web counterpart").
 *
 * Web-only token concepts are adapted, not dropped: the web modal shows
 * `theme.typography.fontSans/Serif/Mono` samples and CSS box-shadow
 * elevation samples; RN has neither webfonts nor box-shadows that port
 * meaningfully across all four themes, so this screen samples the
 * platform `TYPOGRAPHY` roles (serif/mono from `mobile/lib/theme.tsx`) and
 * omits the elevation block (RN elevation is Android-only and derives from
 * shadow properties per-platform — there is no single portable value to
 * display). Both adaptations are documented in `mobile/lib/theme.tsx`'s
 * header docstring.
 *
 * Swatches use inline `style={{ backgroundColor: value }}` because the
 * literal color value being displayed IS the content — the same rationale
 * the web modal documents for its inline styles.
 */

const COLOR_ROLES: { key: keyof ThemeColors; label: string }[] = [
  { key: "background", label: "Background" },
  { key: "foreground", label: "Foreground" },
  { key: "surface", label: "Surface" },
  { key: "surfaceMuted", label: "Surface Muted" },
  { key: "border", label: "Border" },
  { key: "primary", label: "Primary" },
  { key: "primaryForeground", label: "Primary Foreground" },
  { key: "accent", label: "Accent" },
  { key: "success", label: "Success" },
  { key: "warning", label: "Warning" },
  { key: "danger", label: "Danger" },
];

function ThemeCard({ theme }: { theme: Theme }) {
  const c = theme.colors;

  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]} testID={`design-system-theme-${theme.name}`}>
      <View style={styles.cardHeader}>
        <Text style={[styles.themeLabel, { color: c.foreground }]}>{theme.label}</Text>
        <Text style={[styles.badge, { backgroundColor: c.primary, color: c.primaryForeground }]}>
          {theme.colorScheme}
        </Text>
      </View>

      <Text style={[styles.sectionLabel, { color: c.foreground }]}>Colors</Text>
      <View style={styles.swatchGrid}>
        {COLOR_ROLES.map(({ key, label }) => (
          <View key={key} style={styles.swatchRow}>
            <View
              style={[styles.swatch, { backgroundColor: c[key], borderColor: c.border }]}
              testID={`design-system-swatch-${theme.name}-${key}`}
            />
            <View style={styles.swatchText}>
              <Text style={[styles.swatchLabel, { color: c.foreground }]}>{label}</Text>
              <Text style={[styles.swatchValue, { color: c.foreground }]}>{c[key]}</Text>
            </View>
          </View>
        ))}
      </View>

      <Text style={[styles.sectionLabel, { color: c.foreground }]}>Typography</Text>
      <Text style={[styles.typeSample, { color: c.foreground }]}>
        Default: The quick brown fox jumps over the lazy dog.
      </Text>
      {TYPOGRAPHY.serif && (
        <Text style={[styles.typeSample, { color: c.foreground, fontFamily: TYPOGRAPHY.serif }]}>
          Serif: The quick brown fox jumps over the lazy dog.
        </Text>
      )}
      {TYPOGRAPHY.mono && (
        <Text style={[styles.typeSample, { color: c.foreground, fontFamily: TYPOGRAPHY.mono }]}>
          Mono: The quick brown fox jumps over the lazy dog.
        </Text>
      )}

      <Text style={[styles.sectionLabel, { color: c.foreground }]}>Radii</Text>
      <View style={styles.radiiRow}>
        {Object.entries(theme.radii).map(([key, value]) => (
          <View key={key} style={styles.radiusItemWrapper}>
            <View
              style={[styles.radiusBox, { borderRadius: value, borderColor: c.border, backgroundColor: c.surfaceMuted }]}
              testID={`design-system-radius-${theme.name}-${key}`}
            />
            <Text style={[styles.radiusLabel, { color: c.foreground }]}>
              {key}: {value}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export default function DesignSystemScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: theme.colors.background }]}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }]}
      testID="design-system-screen"
    >
      <Text style={[styles.title, { color: theme.colors.foreground }]}>Design System</Text>
      <Text style={[styles.subtitle, { color: theme.colors.foreground }]}>
        Live values from lib/theme.tsx — every theme, at once. Colors are placeholders pending
        final Figma mockups.
      </Text>
      {THEME_NAMES.map((name) => (
        <ThemeCard key={name} theme={THEMES[name]} />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 16, gap: 16 },
  title: { fontSize: 24, fontWeight: "700" },
  subtitle: { fontSize: 13, opacity: 0.7, lineHeight: 18 },
  card: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 12,
  },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  themeLabel: { fontSize: 16, fontWeight: "700" },
  badge: {
    fontSize: 11,
    fontWeight: "600",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: "hidden",
  },
  sectionLabel: { fontSize: 11, fontWeight: "600", textTransform: "uppercase", letterSpacing: 1, opacity: 0.6 },
  swatchGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  swatchRow: { flexDirection: "row", alignItems: "center", gap: 8, width: "47%" },
  swatch: { width: 32, height: 32, borderRadius: 6, borderWidth: StyleSheet.hairlineWidth },
  swatchText: { gap: 1 },
  swatchLabel: { fontSize: 12, fontWeight: "500" },
  swatchValue: { fontSize: 10, opacity: 0.6 },
  typeSample: { fontSize: 13 },
  radiiRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", gap: 12 },
  radiusItemWrapper: { alignItems: "center" },
  radiusBox: { width: 44, height: 44, borderWidth: StyleSheet.hairlineWidth },
  radiusLabel: { fontSize: 10, opacity: 0.6, marginTop: 2 },
});
