/**
 * Design system token config (plan.md Task 25, Chunk G).
 *
 * This file is the SINGLE SOURCE OF TRUTH for every color/typography/radii/
 * elevation value used by the 4-theme switcher ("cosmic-dark",
 * "roasted-mocha", "paper-blueprint", "starlight-light"). Per the task's
 * product context, the actual palette has NOT been finalized yet — the
 * values below are intentionally plain, sane placeholders (a genuinely dark
 * theme, a genuinely light theme, etc.) chosen only to prove the plumbing
 * works end-to-end. Swapping in the final "cosmic coffee-shop" palette later
 * is meant to be a pure edit of the `THEMES` object below — no other file
 * in this task (`theme-provider.tsx`, `ThemeSwitcher.tsx`, the API route)
 * should ever need to change to accommodate new color values.
 *
 * `app/globals.css` mirrors each theme's `colors` values as CSS custom
 * properties inside `[data-theme="..."]` selector blocks — see that file's
 * top-of-file comment for why the values must ALSO exist as literal CSS
 * (not just here): avoiding flash-of-wrong-theme on initial load requires
 * the browser to apply the right variables from the raw HTML+CSS alone,
 * before any client JS runs, which Tailwind v4's CSS-first config can't do
 * by importing a `.ts` file directly. When editing a color here, mirror the
 * same edit in `globals.css`'s matching `[data-theme="..."]` block.
 */

export type ThemeName =
  | "cosmic-dark"
  | "roasted-mocha"
  | "paper-blueprint"
  | "starlight-light";

/**
 * Core color roles every theme must define. Deliberately generic
 * ("surface", "accent", "danger") rather than literal hues, so the same
 * role names stay meaningful across all 4 themes regardless of their final
 * palette.
 */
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

export interface ThemeTypography {
  fontSans: string;
  fontSerif: string;
  fontMono: string;
}

export interface ThemeRadii {
  sm: string;
  md: string;
  lg: string;
  xl: string;
}

export interface ThemeElevation {
  sm: string;
  md: string;
  lg: string;
}

export interface Theme {
  name: ThemeName;
  /** Human-readable label shown in `ThemeSwitcher`. */
  label: string;
  /** Hints the browser's native UI (scrollbars, form controls) to match. */
  colorScheme: "light" | "dark";
  colors: ThemeColors;
  typography: ThemeTypography;
  radii: ThemeRadii;
  elevation: ThemeElevation;
}

const SHARED_TYPOGRAPHY: ThemeTypography = {
  fontSans: "var(--font-geist-sans), system-ui, sans-serif",
  fontSerif: "Georgia, 'Times New Roman', serif",
  fontMono: "var(--font-geist-mono), 'Courier New', monospace",
};

const SHARED_RADII: ThemeRadii = {
  sm: "0.25rem",
  md: "0.5rem",
  lg: "1rem",
  xl: "1.5rem",
};

const SHARED_ELEVATION: ThemeElevation = {
  sm: "0 1px 2px 0 rgb(0 0 0 / 0.08)",
  md: "0 4px 12px 0 rgb(0 0 0 / 0.16)",
  lg: "0 12px 32px 0 rgb(0 0 0 / 0.28)",
};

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
    typography: SHARED_TYPOGRAPHY,
    radii: SHARED_RADII,
    elevation: SHARED_ELEVATION,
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
    typography: SHARED_TYPOGRAPHY,
    radii: SHARED_RADII,
    elevation: SHARED_ELEVATION,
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
    typography: SHARED_TYPOGRAPHY,
    radii: SHARED_RADII,
    elevation: SHARED_ELEVATION,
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
    typography: SHARED_TYPOGRAPHY,
    radii: SHARED_RADII,
    elevation: SHARED_ELEVATION,
  },
};

export const THEME_NAMES = Object.keys(THEMES) as ThemeName[];

/**
 * Fallback theme used whenever no preference is known yet (a brand-new
 * unauthenticated visitor with nothing in `localStorage`, or an
 * authenticated user whose `User.themePreference` column is still `null`).
 *
 * Deliberately one of the two *light* themes, not `cosmic-dark`: this
 * value is what every existing, unreskinned page from Tasks 1-24 (kundli,
 * chart, rules, admin, pricing, dashboard) renders against today, since
 * none of them has opted into a theme yet. `starlight-light` (plain
 * white background, near-black text) is the closest match to Tailwind's
 * untouched default, so picking it here keeps this task's "does not
 * restyle any existing page" scope statement true in practice, not just
 * in intent. Task 26 (real re-skin) is free to revisit this default.
 */
export const DEFAULT_THEME_NAME: ThemeName = "starlight-light";

/** Narrows an arbitrary string (e.g. from `localStorage` or a DB column) to a known `ThemeName`. */
export function isThemeName(value: unknown): value is ThemeName {
  return typeof value === "string" && THEME_NAMES.includes(value as ThemeName);
}
