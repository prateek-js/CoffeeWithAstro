import { useTheme, THEME_NAMES, THEMES } from "@/lib/theme";
import { Pressable, StyleSheet, Text, View } from "react-native";

/**
 * Theme switcher, native equivalent of the web app's `ThemeSwitcher`
 * (Task 25). Renders a compact pill-row of all 4 themes; tapping one
 * switches the app-wide theme instantly via `ThemeProvider` — no restart
 * (Task 39 acceptance criterion 1).
 */
export function ThemeSwitcherNative({ testID = "theme-switcher" }: { testID?: string }) {
  const { themeName, setThemeName } = useTheme();
  const { theme } = useTheme();

  return (
    <View
      style={[styles.row, { borderColor: theme.colors.border }]}
      testID={testID}
    >
      {THEME_NAMES.map((name) => {
        const active = name === themeName;
        return (
          <Pressable
            key={name}
            onPress={() => setThemeName(name)}
            style={[
              styles.pill,
              { backgroundColor: active ? THEMES[name].colors.primary : "transparent" },
            ]}
            testID={`${testID}-${name}`}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
          >
            <Text
              style={[
                styles.label,
                { color: active ? THEMES[name].colors.primaryForeground : theme.colors.foreground },
              ]}
            >
              {THEMES[name].label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    padding: 6,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  label: { fontSize: 12, fontWeight: "600" },
});
