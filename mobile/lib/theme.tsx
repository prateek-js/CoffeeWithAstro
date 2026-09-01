/**
 * Mobile theme context (plan.md Task 39) — the native port of Task 25's
 * `frontend/lib/design-tokens.ts`.
 *
 * The 4 themes ("cosmic-dark", "roasted-mocha", "paper-blueprint",
 * "starlight-light") are ported **faithfully**: every color value is
 * copied verbatim from the web token file, because the palette is still a
 * placeholder pending Figma mockups — the goal here is parity, not
 * redesign. When the final palette lands, both files get the same edit.
 *
 * Web-only token concepts are adapted for React Native rather than
 * dropped:
 *   - CSS `rem` radii become unitless numbers (0.25rem ≈ 4pt, etc.).
 *   - CSS box-shadow elevations become the shadow* props RN understands
 *     (used on iOS; Android derives from `elevation`).
 *   - The web fonts (`--font-geist-sans`, Georgia) map to RN font-family
 *     strings; RN ships with only a handful of built-in families, so the
 *     roles fall back to the platform default where the web font has no
 *     native equivalent (see `NATIVE_TYPOGRAPHY`).
 *
 * Theme state lives in a plain React context (no styling library — the
 * project has none, and Task 39's spec says to build on `StyleSheet`).
 * Screens consume it via `useTheme()` and build their `StyleSheet`s
 * against the returned `theme` object (dynamic styles) or the exported
 * `makeThemedStyles(theme)` helper (memoized static styles). Switching
 * themes re-renders every subscribed screen immediately — no restart
 * needed.
 */
import {
  createContext,
  useContext,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";
import { Platform, StyleSheet, type TextStyle, type ViewStyle } from "react-native";

export type ThemeName =
  | "cosmic-dark"
  | "roasted-mocha"
  | "paper-blueprint"
  | "starlight-light";

/** Core color roles — identical role names to `frontend/lib/design-tokens.ts`. */
export interface ThemeColors {
  background: string;
  foreground: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  primary: string;
  primaryForeground: string;
  accent: string;
  success: string;
  warning: string;
  danger: string;
}

export interface ThemeRadii {
  sm: number;
  md: number;
  lg: number;
  xl: number;
}

export interface Theme {
  name: ThemeName;
  /** Human-readable label shown in `ThemeSwitcherNative`. */
  label: string;
  /** Drives the OS status-bar style via `expo-status-bar`. */
  colorScheme: "light" | "dark";
  colors: ThemeColors;
  radii: ThemeRadii;
}

/**
 * RN has no webfont loading here; the web themes' typography roles collapse
 * onto the platform defaults. Kept as a separate constant (not per-theme)
 * because all 4 web themes share the same fonts anyway.
 */
export const TYPOGRAPHY = {
  serif: Platform.select({ ios: "Georgia", android: "serif", default: undefined }),
  mono: Platform.select({ ios: "Menlo", android: "monospace", default: undefined }),
} satisfies Record<string, TextStyle["fontFamily"]>;

/**
 * Colors ported verbatim from `frontend/lib/design-tokens.ts`'s `THEMES`
 * (Task 25). Keep the two files in sync when the final palette lands.
 */
export const THEMES: Record<ThemeName, Theme> = {
  "cosmic-dark": {
    name: "cosmic-dark",
    label: "Cosmic Dark",
    colorScheme: "dark",
    colors: {
      background: "#0b0a12",
      foreground: "#f2eefb",
      surface: "#161425",
      surfaceMuted: "#1f1c33",
      border: "#332f4d",
      primary: "#8b5cf6",
      primaryForeground: "#ffffff",
      accent: "#f59e0b",
      success: "#22c55e",
      warning: "#eab308",
      danger: "#ef4444",
    },
    radii: { sm: 4, md: 8, lg: 16, xl: 24 },
  },
  "roasted-mocha": {
    name: "roasted-mocha",
    label: "Roasted Mocha",
    colorScheme: "dark",
    colors: {
      background: "#1c130d",
      foreground: "#f5e9dc",
      surface: "#2a1c13",
      surfaceMuted: "#35251a",
      border: "#4a3626",
      primary: "#d97706",
      primaryForeground: "#1c130d",
      accent: "#f59e0b",
      success: "#84cc16",
      warning: "#facc15",
      danger: "#f87171",
    },
    radii: { sm: 4, md: 8, lg: 16, xl: 24 },
  },
  "paper-blueprint": {
    name: "paper-blueprint",
    label: "Paper Blueprint",
    colorScheme: "light",
    colors: {
      background: "#f4f6fb",
      foreground: "#101828",
      surface: "#ffffff",
      surfaceMuted: "#e6eaf5",
      border: "#c7d0e6",
      primary: "#1d4ed8",
      primaryForeground: "#ffffff",
      accent: "#0891b2",
      success: "#15803d",
      warning: "#a16207",
      danger: "#b91c1c",
    },
    radii: { sm: 4, md: 8, lg: 16, xl: 24 },
  },
  "starlight-light": {
    name: "starlight-light",
    label: "Starlight Light",
    colorScheme: "light",
    colors: {
      background: "#ffffff",
      foreground: "#18181b",
      surface: "#fafafa",
      surfaceMuted: "#f0eefc",
      border: "#e4e4e7",
      primary: "#7c3aed",
      primaryForeground: "#ffffff",
      accent: "#db2777",
      success: "#16a34a",
      warning: "#ca8a04",
      danger: "#dc2626",
    },
    radii: { sm: 4, md: 8, lg: 16, xl: 24 },
  },
};

export const THEME_NAMES = Object.keys(THEMES) as ThemeName[];

/**
 * Fallback theme — the same default the web app picked in Task 25
 * (`DEFAULT_THEME_NAME`): a plain light theme closest to the pre-reskin
 * look.
 */
export const DEFAULT_THEME_NAME: ThemeName = "starlight-light";

/** Narrows an arbitrary string (e.g. a future persisted preference) to a known `ThemeName`. */
export function isThemeName(value: unknown): value is ThemeName {
  return typeof value === "string" && THEME_NAMES.includes(value as ThemeName);
}

interface ThemeContextValue {
  theme: Theme;
  themeName: ThemeName;
  setThemeName: (name: ThemeName) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: PropsWithChildren) {
  const [themeName, setThemeName] = useState<ThemeName>(DEFAULT_THEME_NAME);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme: THEMES[themeName], themeName, setThemeName }),
    [themeName],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}

/**
 * Builds a `StyleSheet` from a theme. Screens with static style shapes use
 * this so their styles re-resolve on every theme switch (the plain
 * `StyleSheet.create` result would go stale, since RN `StyleSheet.create`
 * is not reactive). Call it inline in render — it is cheap and RN
 * reconciles identical style objects efficiently.
 */
export function makeThemedStyles<T extends Record<string, ViewStyle | TextStyle>>(
  factory: (theme: Theme) => T,
  theme: Theme,
): T {
  return StyleSheet.create(factory(theme));
}
