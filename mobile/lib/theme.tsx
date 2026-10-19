/**
 * Mobile theme context — the native port of `frontend/lib/design-tokens.ts`
 * and the `:root` / `[data-theme]` blocks in `frontend/app/globals.css`.
 *
 * Two themes, matching web exactly: `cosmic-dark` ("Midnight Roast", the
 * default) and `latte-light` ("Stardust Latte"). Colors are copied verbatim
 * from web; when the palette changes, edit both files.
 *
 * Web-only token concepts are adapted for React Native:
 *   - CSS `rem` radii become unitless numbers using globals.css's `:root`
 *     values (0.375/0.75/1.25/1.75rem -> 6/12/20/28).
 *   - CSS box-shadow elevations become RN shadow props (`ELEVATION`).
 *   - Web uses Geist for every font role; Geist is not bundled with the app,
 *     so every role resolves to the platform sans (the same fallback web's
 *     `system-ui` stack uses). Screens must use `fonts` rather than naming a
 *     family, so a bundled font later is a one-line change here.
 *
 * The chosen theme is persisted in `expo-secure-store` (already a dependency)
 * and restored on launch.
 */
import * as SecureStore from "expo-secure-store";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";
import { StyleSheet, type TextStyle, type ViewStyle } from "react-native";

export type ThemeName = "cosmic-dark" | "latte-light";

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
 * Font roles. Web maps sans, serif and mono all to Geist, so all three
 * collapse to the same family here; `undefined` means the platform default.
 */
export const fonts = {
  sans: undefined,
  serif: undefined,
  mono: undefined,
} satisfies Record<string, TextStyle["fontFamily"]>;

/** @deprecated Use `fonts`. */
export const TYPOGRAPHY = fonts;

const SHARED_RADII: ThemeRadii = { sm: 6, md: 12, lg: 20, xl: 28 };

export const THEMES: Record<ThemeName, Theme> = {
  "cosmic-dark": {
    name: "cosmic-dark",
    label: "Midnight Roast",
    colorScheme: "dark",
    colors: {
      background: "#2a1c13",
      foreground: "#f5e9dc",
      surface: "#35251a",
      surfaceMuted: "#402c1f",
      border: "#4a3323",
      primary: "#d97706",
      primaryForeground: "#ffffff",
      accent: "#f59e0b",
      success: "#84cc16",
      warning: "#facc15",
      danger: "#f87171",
    },
    radii: SHARED_RADII,
  },
  "latte-light": {
    name: "latte-light",
    label: "Stardust Latte",
    colorScheme: "light",
    colors: {
      background: "#fbfaf8",
      foreground: "#4a3626",
      surface: "#ffffff",
      surfaceMuted: "#f2e9e2",
      border: "#e6d9ce",
      primary: "#c08497",
      primaryForeground: "#ffffff",
      accent: "#f6ad55",
      success: "#5fb3a5",
      warning: "#d5bba1",
      danger: "#f7a399",
    },
    radii: SHARED_RADII,
  },
};

export const THEME_NAMES = Object.keys(THEMES) as ThemeName[];

/** Same default as web (`DEFAULT_THEME_NAME`). */
export const DEFAULT_THEME_NAME: ThemeName = "cosmic-dark";

/** Narrows an arbitrary string (e.g. a persisted preference) to a known `ThemeName`. */
export function isThemeName(value: unknown): value is ThemeName {
  return typeof value === "string" && THEME_NAMES.includes(value as ThemeName);
}

/** RN equivalents of web's `--elevation-sm/md/lg` box-shadows. */
export const ELEVATION = {
  sm: { shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  md: { shadowColor: "#000", shadowOpacity: 0.16, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  lg: { shadowColor: "#000", shadowOpacity: 0.28, shadowRadius: 32, shadowOffset: { width: 0, height: 12 }, elevation: 8 },
} satisfies Record<string, ViewStyle>;

const THEME_STORAGE_KEY = "coffeewithastro.themeName";

interface ThemeContextValue {
  theme: Theme;
  themeName: ThemeName;
  setThemeName: (name: ThemeName) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: PropsWithChildren) {
  const [themeName, setThemeNameState] = useState<ThemeName>(DEFAULT_THEME_NAME);

  useEffect(() => {
    let cancelled = false;
    SecureStore.getItemAsync(THEME_STORAGE_KEY)
      .then((stored) => {
        if (!cancelled && isThemeName(stored)) setThemeNameState(stored);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const setThemeName = useCallback((name: ThemeName) => {
    setThemeNameState(name);
    SecureStore.setItemAsync(THEME_STORAGE_KEY, name).catch(() => {});
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme: THEMES[themeName], themeName, setThemeName }),
    [themeName, setThemeName],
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
 * Builds a `StyleSheet` from a theme. `StyleSheet.create` results are not
 * reactive, so call this inline in render to re-resolve on theme switch.
 */
export function makeThemedStyles<T extends Record<string, ViewStyle | TextStyle>>(
  factory: (theme: Theme) => T,
  theme: Theme,
): T {
  return StyleSheet.create(factory(theme));
}
